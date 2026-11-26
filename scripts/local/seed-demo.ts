/**
 * LOCAL DEMO SEED — creates one clearly labelled sample workspace so the product can be walked through
 * without any external provider. Safe to run more than once: it never touches existing data and it
 * stops early when the demo workspace already exists (pass --refresh-credentials to only reset demo passwords).
 *
 *   pnpm demo:seed          (= tsx --env-file=.env scripts/local/seed-demo.ts)
 *
 * What is REAL here: users, workspace, brand kit, knowledge sources (ingested by the real worker), campaigns,
 * strategy edits, approvals, media uploads to local Storage, the service desk flow, credits ledger.
 * What is SAMPLE (labelled "[DEMO]"/"sample"): the strategy plan text, the drafts, the post figures on the
 * Analytics page and the "published" history behind them. No AI model, social network, ad platform, payment
 * provider or email provider is involved; mail only ever reaches the local catcher.
 */
import { deflateSync, crc32 } from "node:zlib";

const env = process.env;
const SB = env.SUPABASE_URL!;
const ANON = env.SUPABASE_ANON_KEY!;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY!;
const API = env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const ADMIN = env.ADMIN_API_TOKEN!;
const PASSWORD = env.DEMO_PASSWORD!;
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(SB)) throw new Error(`Refusing: SUPABASE_URL (${SB}) is not local.`);
if (!ANON || !SERVICE || !ADMIN || !PASSWORD) throw new Error("Missing local env (run from the project root with --env-file=.env).");

const SLUG = "demo-northwind";
const DOMAIN = "arcatic.test";
const people = {
  owner: { email: `demo-owner@${DOMAIN}`, name: "Demo Owner (Northwind)" },
  editor: { email: `demo-editor@${DOMAIN}`, name: "Demo Editor" },
  reviewer: { email: `demo-reviewer@${DOMAIN}`, name: "Demo Reviewer" },
  manager: { email: `demo-manager@${DOMAIN}`, name: "Demo Service Manager" },
  specialist: { email: `demo-specialist@${DOMAIN}`, name: "Demo Specialist" },
} as const;
type Who = keyof typeof people;

// ------------------------------------------------------------------ plumbing
async function http(url: string, init: RequestInit) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { status: res.status, body };
}
const call = (token: string | null, method: string, path: string, body?: unknown, extra: Record<string, string> = {}) =>
  http(`${API}${path}`, { method, headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }), "idempotency-key": crypto.randomUUID(), ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
const admin = (method: string, path: string, body?: unknown) => call(null, method, path, body, { authorization: `Bearer ${ADMIN}` });
const rest = (path: string, init: RequestInit = {}) =>
  http(`${SB}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json", prefer: "return=representation", ...(init.headers as object) } });
function must<T extends { status: number; body: any }>(label: string, r: T, ok: number[] = [200, 201, 202]): T {
  if (!ok.includes(r.status)) throw new Error(`${label} failed: HTTP ${r.status} ${JSON.stringify(r.body).slice(0, 400)}`);
  console.log(`  ✓ ${label}`);
  return r;
}

async function ensureUser(who: Who) {
  const p = people[who];
  const created = await http(`${SB}/auth/v1/admin/users`, { method: "POST", headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" }, body: JSON.stringify({ email: p.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: p.name, demo: true } }) });
  let id: string | undefined = created.body?.id;
  if (!id) {
    // already exists: look it up and reset the demo password so the sign-in buttons always work
    const list = await http(`${SB}/auth/v1/admin/users?per_page=200`, { headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` } });
    id = (list.body?.users as Array<{ id: string; email: string }> | undefined)?.find((u) => u.email === p.email)?.id;
    if (!id) throw new Error(`cannot create or find ${p.email}: ${JSON.stringify(created.body)}`);
    await http(`${SB}/auth/v1/admin/users/${id}`, { method: "PUT", headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" }, body: JSON.stringify({ password: PASSWORD, email_confirm: true }) });
  }
  const s = await http(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email: p.email, password: PASSWORD }) });
  if (!s.body?.access_token) throw new Error(`sign-in for ${p.email} failed: ${JSON.stringify(s.body)}`);
  return { id: id!, token: s.body.access_token as string, ...p };
}

/** A small solid-colour PNG with a stripe, enough for a visibly sample image (no external service). */
function png(w: number, h: number, base: [number, number, number], stripe: [number, number, number]): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const band = Math.abs(x - y) % 64 < 10 || (y > h * 0.78 && y < h * 0.86);
      const c = band ? stripe : base;
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const doc = (blocks: Array<[string, string]>, origin = "human") => ({ format: 1, blocks: blocks.map(([kind, text], i) => ({ id: `b${i + 1}`, kind, text, origin })) });

// ------------------------------------------------------------------ run
async function main() {
  console.log("Local demo seed → " + SB);
  const u = {} as Record<Who, Awaited<ReturnType<typeof ensureUser>>>;
  for (const k of Object.keys(people) as Who[]) u[k] = await ensureUser(k);
  console.log("  ✓ demo sign-ins ready (5 users)");

  if (process.argv.includes("--refresh-credentials")) return console.log("Only credentials refreshed.");
  if (process.argv.includes("--reset-demo")) {
    // removes ONLY the organisation that owns the demo workspace (cascades to its brand, content, media rows, ...)
    const org = await rest(`workspaces?slug=eq.${SLUG}&select=organization_id`);
    for (const o of org.body ?? []) must("remove previous demo organisation", await rest(`organizations?id=eq.${o.organization_id}`, { method: "DELETE" }), [200, 204]);
    await rest(`service_staff?user_id=in.(${u.manager.id},${u.specialist.id})`, { method: "DELETE" });
  }
  const existing = await rest(`workspaces?slug=eq.${SLUG}&select=id`);
  if (existing.body?.length) return console.log(`Demo workspace already exists (${existing.body[0].id}); nothing changed.`);

  // ---- workspace, members, credits
  const org = must("create demo workspace", await call(u.owner.token, "POST", "/v1/organizations", { organizationName: "[DEMO] Northwind Coffee Co.", workspaceName: "[DEMO] Northwind Coffee (sample data)", workspaceSlug: SLUG }));
  const ws: string = org.body.workspaceId;
  await rest(`workspaces?id=eq.${ws}`, { method: "PATCH", body: JSON.stringify({ settings: { demo: true, demoNote: "Sample workspace for local evaluation. Nothing in it is real customer data." } }) });
  for (const [who, role] of [["editor", "editor"], ["reviewer", "reviewer"]] as const) must(`member ${who}`, await rest("workspace_members", { method: "POST", body: JSON.stringify({ workspace_id: ws, user_id: u[who].id, role }) }));
  must("1,000 local sample credits", await admin("POST", `/admin/workspaces/${ws}/credits/adjust`, { amount: 1000, reference: "local-demo", reason: "Local demo sample credits (not money)" }));

  // ---- brand + onboarding (real flow: answers seed the kit) + Brand Kit voice
  const brand = must("create brand", await call(u.owner.token, "POST", `/v1/workspaces/${ws}/brands`, { name: "Northwind Coffee Roasters [DEMO]", websiteUrl: "https://northwind-coffee.example.test", languages: ["en"] }));
  const B: string = brand.body.id;
  const base = `/v1/workspaces/${ws}/brands/${B}`;
  must("complete onboarding", await call(u.owner.token, "PUT", `${base}/onboarding`, {
    step: "review", complete: true,
    answers: {
      businessName: "Northwind Coffee Roasters [DEMO]", businessType: "Specialty coffee roaster", industry: "Food & beverage", location: "Portland, Oregon (sample)",
      description: "Small-batch coffee, roasted weekly and shipped fresh.", website: "https://northwind-coffee.example.test",
      goals: ["sales", "retention", "awareness"], tone: ["warm", "friendly", "calm"], bannedWords: ["cheap", "guaranteed"],
      languages: { primary: "en", supported: ["en"] }, channels: ["instagram", "facebook", "email", "blog"], maturity: "occasional",
      audience: { description: "Home brewers who care where their coffee comes from and want it fresh.", geography: "United States" },
      offers: [{ name: "Holiday Gift Box", kind: "bundle", price: "$48" }, { name: "Monthly Cold Brew Subscription", kind: "subscription", price: "$32/mo" }],
      competitors: [{ name: "Big Roast Co. (sample)" }],
    },
  }));
  const kit = must("read kit", await call(u.owner.token, "GET", `${base}/kit`));
  const ops = must("voice and visual identity", await call(u.owner.token, "POST", `${base}/kit/ops`, {
    baseVersion: kit.body.version,
    ops: [
      { op: "set", path: "mission", value: "Make an honest, delicious cup of coffee easy to find at home." },
      { op: "set", path: "positioning", value: "Freshly roasted single-origin coffee from named farms, shipped within days of roasting." },
      { op: "set", path: "differentiators", value: ["Roasted to order every Tuesday", "Every bag names the farm and the farmer", "Compostable packaging"] },
      { op: "set", path: "proofPoints", value: ["Roasted within 5 days of shipping", "Direct trade with 6 farms (sample claim)"] },
      { op: "set", path: "voice.personality", value: ["Warm", "Curious", "Down to earth"] },
      { op: "set", path: "voice.do", value: ["Name the farm and the roast date", "Use plain, sensory words", "Invite, don't push"] },
      { op: "set", path: "voice.dont", value: ["Use hype or exclamation spam", "Make health claims"] },
      { op: "set", path: "vocabulary.preferred", value: ["small-batch", "freshly roasted", "single-origin"] },
      { op: "set", path: "visual.colors", value: [{ hex: "#3b2a20", role: "primary" }, { hex: "#c8a27a", role: "secondary" }, { hex: "#f6efe7", role: "background" }, { hex: "#d9572b", role: "accent" }] },
      { op: "set", path: "visual.fonts", value: [{ family: "Fraunces", role: "heading" }, { family: "Inter", role: "body" }] },
      { op: "set", path: "visual.imageryStyle", value: "Natural window light, hands and steam, warm browns; no stock-photo smiles." },
      { op: "set", path: "compliance.disclaimers", value: ["Free shipping on US orders over $40."] },
      { op: "set_meta", claimsPolicy: "strict" },
    ],
  }));
  must("approve Brand Kit", await call(u.owner.token, "POST", `${base}/kit/versions/${ops.body.version}/approve`));

  // ---- media library (real uploads to local Storage)
  const col = must("media collection", await call(u.owner.token, "POST", `/v1/workspaces/${ws}/media/collections`, { name: "Sample images (generated placeholders)", brandId: B }));
  const images: Array<[string, [number, number, number], [number, number, number], string]> = [
    ["SAMPLE gift box flat-lay", [59, 42, 32], [200, 162, 122], "Placeholder for a gift-box photo."],
    ["SAMPLE pour-over close-up", [200, 162, 122], [59, 42, 32], "Placeholder for a pour-over photo."],
    ["SAMPLE roastery morning", [217, 87, 43], [246, 239, 231], "Placeholder for a roastery photo."],
    ["SAMPLE cold brew bottle", [246, 239, 231], [59, 42, 32], "Placeholder for a cold brew bottle photo."],
  ];
  const assetIds: string[] = [];
  for (const [i, [title, a, b, alt]] of images.entries()) {
    const buf = png(640, 640, a, b);
    const up = must(`upload ${title}`, await call(u.owner.token, "POST", `/v1/workspaces/${ws}/media/upload-url`, { filename: `sample-${i + 1}.png`, mimeType: "image/png", bytes: buf.length, brandId: B }));
    const put = await fetch(up.body.uploadUrl, { method: "PUT", headers: { "content-type": "image/png" }, body: buf });
    if (!put.ok) throw new Error(`storage upload failed ${put.status}`);
    must(`finalize ${title}`, await call(u.owner.token, "POST", `/v1/workspaces/${ws}/media/finalize`, { assetId: up.body.assetId }));
    await call(u.owner.token, "PATCH", `/v1/workspaces/${ws}/media/${up.body.assetId}`, { title, altText: alt, tags: ["sample", "demo"] });
    assetIds.push(up.body.assetId);
  }
  await call(u.owner.token, "POST", `/v1/workspaces/${ws}/media/move`, { ids: assetIds, collectionId: col.body.id }).then((r) => console.log(`  ${r.status < 300 ? "✓" : "·"} move images into collection (${r.status})`));

  // ---- knowledge (real: handled by the worker; embeddings are not configured so search is keyword-only)
  const sources: Array<[string, string, string[]]> = [
    ["About Northwind (sample)", "Northwind Coffee Roasters is a small roastery. We roast every Tuesday in 12 kg batches and ship on Wednesday so beans reach homes within five days of roasting. Each bag names the farm, the farmer, the altitude and the roast date. Our packaging is compostable. We started in 2019 as a weekend market stall.", ["about", "sample"]],
    ["Brewing guide (sample)", "Pour-over: 20 g coffee to 320 g water at 94°C. Bloom 30 seconds with 50 g water, then pour in slow circles to 320 g by 2:30. Cold brew: 1:8 coffee to water, steep 16 hours in the fridge, filter twice. Grind coarser for cold brew.", ["guide", "sample"]],
    ["Shipping and returns policy (sample)", "Free shipping on US orders over $40. Orders placed before Tuesday noon are roasted that week. If a bag arrives stale or damaged, email us within 14 days and we will send a replacement. We do not ship internationally yet.", ["policy", "sample"]],
    ["Holiday gift box FAQ (sample)", "The Holiday Gift Box has three 250 g bags, a ceramic dripper and a handwritten card, $48. Last order day for Christmas delivery is December 16. Gift messages can be added at checkout. The box is available while stock lasts.", ["faq", "sample"]],
  ];
  for (const [title, body, tags] of sources) must(`knowledge: ${title}`, await call(u.owner.token, "POST", `${base}/sources`, { type: "text", title, body, tags }));

  // ---- strategy (SAMPLE plan text, no model) → activate (real) → campaigns
  const today = new Date();
  const mon = addDays(today, ((8 - today.getUTCDay()) % 7) || 7); // next Monday
  const w0 = iso(mon), w1 = iso(addDays(mon, 7)), w2 = iso(addDays(mon, 14)), w3 = iso(addDays(mon, 21));
  const end = iso(addDays(mon, 27));
  const plan = {
    version: 1, summary: "[DEMO] Sample 4-week plan written by hand for the walkthrough, not produced by an AI model. Lead with the Holiday Gift Box, then convert gift buyers into cold-brew subscribers.",
    positioning: "Freshly roasted, farm-named coffee that arrives in days, not weeks.",
    goals: [{ id: "g1", goal: "Sell Holiday Gift Boxes", metric: "Gift box orders", target: "150 boxes", timeframe: "4 weeks" }, { id: "g2", goal: "Grow subscriptions", metric: "New subscribers", target: "60", timeframe: "4 weeks" }],
    audiences: [{ id: "a1", name: "Gift buyers", insight: "They want something thoughtful that arrives on time.", message: "A box that tastes like someone paid attention." }, { id: "a2", name: "Home brewers", insight: "They want fresher beans than the supermarket offers.", message: "Roasted Tuesday, at your door by Monday." }],
    pillars: [{ id: "p1", name: "Origin stories", description: "Farms and farmers behind each bag.", share: 40, exampleTopics: ["Meet the farm", "Why altitude matters"] }, { id: "p2", name: "Brew better", description: "Practical brewing guidance.", share: 30, exampleTopics: ["Bloom explained"] }, { id: "p3", name: "Gifting", description: "Gift boxes and deadlines.", share: 30, exampleTopics: ["Last order dates"] }],
    channelMix: [{ channel: "instagram", role: "Visual storytelling", postsPerWeek: 3, contentTypes: ["social_post", "carousel"] }, { channel: "email", role: "Gift deadlines and subscriptions", postsPerWeek: 1, contentTypes: ["email"] }, { channel: "blog", role: "Brewing guides", postsPerWeek: 1, contentTypes: ["blog"] }],
    offers: [{ id: "o1", offer: "Holiday Gift Box", cta: "Order by Dec 16", timing: "Weeks 1–3" }, { id: "o2", offer: "Cold Brew Subscription", cta: "Start your subscription", timing: "Weeks 3–4" }],
    campaigns: [
      { key: "holiday-gift-box", name: "Holiday Gift Box Launch [DEMO]", theme: "Give something fresh", goal: "Sell 150 gift boxes", startsOn: w0, endsOn: iso(addDays(mon, 20)), audience: "Gift buyers", keyMessage: "A gift box roasted the week it ships.", offer: "Holiday Gift Box $48", cta: "Order by Dec 16", channels: ["instagram", "email"], contentTypes: ["social_post", "carousel", "email"], pillar: "Gifting", kpis: ["Orders", "Email click rate"] },
      { key: "cold-brew-subscription", name: "Cold Brew Subscription Push [DEMO]", theme: "Cold brew, delivered", goal: "60 new subscribers", startsOn: w2, endsOn: end, audience: "Home brewers", keyMessage: "Smooth cold brew concentrate every month.", offer: "Subscription $32/mo", cta: "Start your subscription", channels: ["instagram", "blog"], contentTypes: ["social_post", "blog"], pillar: "Brew better", kpis: ["New subscribers"] },
    ],
    weeks: [
      { weekStart: w0, theme: "Launch week", focus: "Introduce the gift box and the story behind it.", pillars: ["Gifting", "Origin stories"], campaigns: ["holiday-gift-box"] },
      { weekStart: w1, theme: "Social proof", focus: "Show the unboxing and customer notes.", pillars: ["Gifting"], campaigns: ["holiday-gift-box"] },
      { weekStart: w2, theme: "Deadline push", focus: "Last order date reminders; introduce subscriptions.", pillars: ["Gifting", "Brew better"], campaigns: ["holiday-gift-box", "cold-brew-subscription"] },
      { weekStart: w3, theme: "Subscriptions", focus: "Convert gift buyers into subscribers.", pillars: ["Brew better"], campaigns: ["cold-brew-subscription"] },
    ],
    metrics: [{ metric: "Gift box orders", target: "150", howMeasured: "Shop dashboard (not connected in this demo)" }],
    assumptions: ["Sample plan: figures are illustrative.", "Shipping cut-off is Dec 16."], moments: [{ name: "Last Christmas order day", date: iso(addDays(mon, 27)) }],
  };
  const strat = must("strategy (sample plan)", await rest("strategies", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, title: "[DEMO] 4-week holiday plan (sample, hand-written)", status: "draft", starts_on: w0, ends_on: end, plan, model: "demo-fixture", inputs: { demo: true, note: "Hand-written sample; not generated by AI" }, created_by: u.owner.id }) }));
  const act = must("activate strategy → creates campaigns", await call(u.owner.token, "POST", `${base}/strategies/${strat.body[0].id}/activate`));
  console.log(`    campaigns created: ${act.body.campaigns.created}`);
  const camps = (await call(u.owner.token, "GET", `${base}/campaigns`)).body.data as Array<{ id: string; plan_key: string }>;
  const gift = camps.find((c) => c.plan_key === "holiday-gift-box")!;
  const cold = camps.find((c) => c.plan_key === "cold-brew-subscription")!;
  // campaigns stay 'planned': starting one launches a generation runner, which needs an AI provider (not configured here)

  // ---- topics (calendar entries) – plain planning rows
  const topics: Array<[string, string, string, string, string, string, number]> = [
    // title, angle, channel, type, campaign, cta, dayOffset
    ["Meet the farm behind the Holiday Box", "Name the farmer and the altitude.", "instagram", "social_post", "gift", "Order by Dec 16", 1],
    ["What's inside the Holiday Gift Box", "Carousel: bags, dripper, card.", "instagram", "carousel", "gift", "Order by Dec 16", 3],
    ["Gift deadline email #1", "Friendly reminder with last-order date.", "email", "email", "gift", "Order now", 5],
    ["Unboxing moment", "Hands, ribbon, steam.", "instagram", "social_post", "gift", "Gift something fresh", 8],
    ["Last chance for Christmas delivery", "Deadline push.", "email", "email", "gift", "Order by Dec 16", 17],
    ["Cold brew at home: a 16-hour guide", "Long-form guide, links to the subscription.", "blog", "blog", "cold", "Start your subscription", 15],
    ["Why we roast on Tuesdays", "Story post for subscribers.", "instagram", "social_post", "cold", "Subscribe", 20],
  ];
  const topicIds: string[] = [];
  for (const [title, angle, channel, contentType, cmp, cta, off] of topics) {
    const r = must(`topic: ${title}`, await call(u.owner.token, "POST", `${base}/campaigns/${cmp === "gift" ? gift.id : cold.id}/topics`, { title, angle, channel, contentType, plannedFor: iso(addDays(mon, off)), cta, status: off < 9 ? "approved" : "idea" }));
    topicIds.push(r.body.id);
  }

  // ---- drafts (SAMPLE copy; origin human because no model wrote them) + review flow (real)
  const item = async (title: string, type: string, channel: string, status: string, campaign: string, d: ReturnType<typeof doc>) => {
    const it = (await rest("content_items", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, campaign_id: campaign, type, channel, title: `[DEMO] ${title}`, status, created_by: u.editor.id, metadata: { demo: true, note: "Sample draft written by hand — not AI generated." } }) })).body[0];
    const ver = (await rest("content_versions", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, content_item_id: it.id, version: 1, origin: "human", body: { format: 1, doc: d }, plain_text: d.blocks.map((b) => b.text).join("\n\n"), created_by: u.editor.id }) })).body[0];
    await rest(`content_items?id=eq.${it.id}`, { method: "PATCH", body: JSON.stringify({ current_version_id: ver.id }) });
    // re-save through the real API so the deterministic validator produces its checklist report (needed to submit)
    const saved = status === "published" ? { status: 201 } : await call(u.editor.token, "POST", `${base}/content/${it.id}/versions`, { baseVersion: 1, doc: d });
    if (saved.status !== 201) console.log(`    note: validator pass for "${title}" returned ${saved.status}`);
    return it.id as string;
  };
  const d1 = await item("Meet the farm behind the Holiday Box", "social_post", "instagram", "draft", gift.id, doc([["hook", "Every bag in the Holiday Box has a name on it."], ["body", "Meet Marta, who grows the washed Huila lot high in the Colombian Andes. We roast it on Tuesday, you taste it on Monday."], ["cta", "Order by Dec 16 — link in bio. Free shipping on US orders over $40."], ["hashtags", "#smallbatchcoffee #holidaygifts"]]));
  const d2 = await item("What's inside the Holiday Gift Box", "carousel", "instagram", "draft", gift.id, doc([["slide_headline", "Three bags. One dripper. One handwritten card."], ["slide_body", "Generous bags of our favourite lots."], ["slide_headline", "Wrapped and ready to gift"], ["cta", "Order by Dec 16. Free shipping on US orders over $40."]]));
  const d3 = await item("Gift deadline email #1", "email", "email", "draft", gift.id, doc([["subject", "Last order day for Christmas delivery: Dec 16"], ["preheader", "Roasted Tuesday, at your door by Monday."], ["paragraph", "Hi there — a quick note so nobody misses the Holiday Gift Box. Orders placed before December 16 arrive in time."], ["cta", "Order the Holiday Gift Box"], ["paragraph", "Free shipping on US orders over $40."]]));
  const d4 = await item("Cold brew at home: a 16-hour guide", "blog", "blog", "draft", cold.id, doc([["title", "Cold brew at home: a 16-hour guide"], ["paragraph", "Most cold brew is mostly water. Ours starts with a coarse grind and sixteen patient hours."], ["paragraph", "Use one part coffee to eight parts water and filter twice."], ["paragraph", "Free shipping on US orders over $40."]]));
  const d5 = await item("Why we roast on Tuesdays", "social_post", "instagram", "draft", cold.id, doc([["hook", "Tuesdays smell like caramel here."], ["body", "We roast once a week so every bag ships within days."], ["cta", "Subscribe for fresh monthly bags. Free shipping on US orders over $40."]]));
  void d5;
  // deliberately breaks the Brand Kit rules (banned words) so the validator is visible in the walkthrough
  await item("Sample draft that FAILS validation", "social_post", "facebook", "draft", gift.id, doc([["hook", "Cheap coffee, guaranteed to wake you up!"], ["body", "This sample deliberately uses banned words from the Brand Kit."]]));
  // link topics to drafts
  for (const [idx, id] of [[0, d1], [1, d2], [2, d3], [5, d4]] as const) await rest(`campaign_topics?id=eq.${topicIds[idx]}`, { method: "PATCH", body: JSON.stringify({ content_item_id: id, status: "in_production" }) });

  const brandPath = base;
  must("editor submits draft 1 for approval", await call(u.editor.token, "POST", `${brandPath}/content/${d1}/submit`, {}));
  must("editor submits draft 2 for approval", await call(u.editor.token, "POST", `${brandPath}/content/${d2}/submit`, {}));
  must("editor submits draft 3 for approval", await call(u.editor.token, "POST", `${brandPath}/content/${d3}/submit`, {}));
  const approvals = (await call(u.reviewer.token, "GET", `${brandPath}/approvals`)).body.data as Array<{ id: string; item: { id: string } }>;
  const ap = (id: string) => approvals.find((a) => a.item.id === id)!.id;
  must("reviewer approves draft 1", await call(u.reviewer.token, "POST", `${brandPath}/approvals/${ap(d1)}/decide`, { decision: "approved", comment: "Great story — approved." }));
  must("reviewer requests changes on draft 3", await call(u.reviewer.token, "POST", `${brandPath}/approvals/${ap(d3)}/decide`, { decision: "changes_requested", comment: "Please put the deadline in the first sentence." }));
  // draft 2 stays pending → shows in the review queue

  // ---- "published" history + connected account: SAMPLE ONLY, never a real channel
  const acct = (await rest("connected_accounts", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, provider: "instagram", channel: "instagram", transport: "postiz", external_id: "demo-sample-account", display_name: "[DEMO] Sample Instagram history (not a real account)", status: "disconnected", enabled: false, settings: { demo: true }, connected_by: u.owner.id }) })).body[0];
  const history: Array<[string, number, number, number, number]> = [[-27, 4200, 310, 41, 18], [-24, 3100, 220, 28, 9], [-20, 5600, 480, 66, 31], [-16, 2900, 190, 19, 6], [-12, 6100, 540, 72, 40], [-8, 3800, 260, 33, 12], [-5, 4700, 390, 51, 22], [-2, 5200, 430, 58, 27]];
  for (const [i, [off, impressions, engagements, clicks, saves]] of history.entries()) {
    const publishedAt = addDays(today, off).toISOString();
    const it = await item(`Sample past post ${i + 1}`, "social_post", "instagram", "published", gift.id, doc([["hook", `Sample published post #${i + 1} (history is a demo fixture)`], ["body", "This is placeholder history so Analytics has something to chart."]]));
    const sch = (await rest("schedules", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, content_item_id: it, connected_account_id: acct.id, publish_at: publishedAt, status: "published", published_at: publishedAt, enabled: true, created_by: u.owner.id, external_post_id: `demo-${i + 1}` }) })).body[0];
    await rest("performance_metrics", { method: "POST", body: JSON.stringify({ workspace_id: ws, brand_id: B, content_item_id: it, schedule_id: sch.id, connected_account_id: acct.id, campaign_id: gift.id, channel: "instagram", metric_date: iso(addDays(today, off + 1)), metric_key: `demo:post:${i + 1}`, kind: "post", source: "demo_fixture", impressions, reach: Math.round(impressions * 0.8), engagements, likes: Math.round(engagements * 0.8), comments: Math.round(engagements * 0.08), shares: Math.round(engagements * 0.06), saves, clicks, extra: { demo: true } }) });
  }
  console.log("  ✓ 8 sample 'published' posts with sample metrics (labelled demo_fixture; no real account)");
  await rest("insights", { method: "POST", body: JSON.stringify([
    { workspace_id: ws, brand_id: B, kind: "recommendation", title: "[Sample insight] Posts that name the farm get more saves", body: "Illustrative recommendation seeded for the demo. It was not produced from real analytics.", evidence: { demo: true }, status: "new", confidence: 0.6, fingerprint: "demo-1" },
  ]) });

  // ---- service desk (real flow; staff via admin API)
  must("manager on staff", await admin("PUT", "/admin/service-staff", { email: people.manager.email, role: "manager", displayName: "Mira (demo manager)", skills: ["writing", "strategy"] }));
  must("specialist on staff", await admin("PUT", "/admin/service-staff", { email: people.specialist.email, role: "specialist", displayName: "Sam (demo specialist)", skills: ["writing"] }));
  const S = (p: string) => `${base}/services${p}`;
  const reqA = must("service request A (finished flow)", await call(u.owner.token, "POST", S(""), { offeringKey: "polish_draft", title: "[DEMO] Polish: cold brew guide", intake: { focus: "Tighten the intro, keep it warm" }, sourceContentItemId: d4 }));
  const A: string = reqA.body.id;
  must("submit A", await call(u.owner.token, "POST", S(`/${A}/submit`)));
  must("manager assigns A", await call(u.manager.token, "POST", `/v1/desk/requests/${A}/assign`, { userId: u.specialist.id }));
  must("specialist starts A", await call(u.specialist.token, "POST", `/v1/desk/requests/${A}/start`));
  must("specialist drafts A", await call(u.specialist.token, "PUT", `/v1/desk/requests/${A}/deliverable`, { doc: doc([["title", "Cold brew at home: a 16-hour guide"], ["paragraph", "Sixteen patient hours and a coarse grind is all it takes to make cold brew that tastes like coffee, not water."], ["paragraph", "Use 1 part coffee to 8 parts water, steep in the fridge, and filter twice."]]), note: "Tightened the intro and kept the warm tone. (Demo specialist work.)" }));
  must("specialist hands in A", await call(u.specialist.token, "POST", `/v1/desk/requests/${A}/submit`));
  must("manager QA approves A → delivered", await call(u.manager.token, "POST", `/v1/desk/requests/${A}/qa`, { decision: "approve" }));
  const reqB = must("service request B (waiting in queue)", await call(u.owner.token, "POST", S(""), { offeringKey: "caption_pack", title: "[DEMO] Caption pack for the gift box carousel", intake: { theme: "Holiday Gift Box carousel", channels: "Instagram", notes: "Five caption options, warm tone, no hype." } }));
  must("submit B", await call(u.owner.token, "POST", S(`/${reqB.body.id}/submit`)));
  const reqC = must("service request C (in progress)", await call(u.owner.token, "POST", S(""), { offeringKey: "expert_article", title: "[DEMO] Expert article: how coffee gets its flavour", intake: { topic: "How coffee gets its flavour", keyword: "coffee flavour", audience: "Home brewers", points: "Origin, roast, grind, water. Link to the subscription." } }));
  must("submit C", await call(u.owner.token, "POST", S(`/${reqC.body.id}/submit`)));
  must("manager assigns C", await call(u.manager.token, "POST", `/v1/desk/requests/${reqC.body.id}/assign`, { userId: u.specialist.id }));
  must("specialist starts C", await call(u.specialist.token, "POST", `/v1/desk/requests/${reqC.body.id}/start`));

  console.log(`\nDEMO READY\n  workspace  ${ws}\n  brand      ${B}\n  open       http://localhost:3000/w/${ws}`);
}
main().catch((e) => { console.error("\nSEED FAILED:", e instanceof Error ? e.message : e); process.exit(1); });
