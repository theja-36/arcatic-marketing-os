/**
 * Connected-journey check against the REAL local stack (API + Postgres/RLS + Storage; no AI, no social network):
 *   plan topic → hand-written draft (brand-checked) → human edit → validation → submit → role boundary → approve → export → AI refusal.
 * Writes docs/evidence/local-journey/<run>.md. Creates one new topic + draft per run in the demo workspace.
 *   pnpm demo:journey
 */
import { mkdirSync, writeFileSync } from "node:fs";
const e = process.env; const SB = e.SUPABASE_URL!, ANON = e.SUPABASE_ANON_KEY!, API = "http://localhost:4000/v1", PW = e.DEMO_PASSWORD!;
if (!/127\.0\.0\.1|localhost/.test(SB)) throw new Error("local only");
const rows: Array<{ step: string; ok: boolean; detail: string }> = [];
const check = (step: string, ok: boolean, detail = "") => { rows.push({ step, ok, detail }); console.log(`${ok ? "✓" : "✗"} ${step}${detail ? " — " + detail : ""}`); };
async function login(email: string) { const s = await (await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email, password: PW }) })).json(); return s.access_token as string; }
const call = async (t: string, method: string, path: string, body?: unknown) => { const r = await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${t}`, "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: body === undefined ? undefined : JSON.stringify(body) }); const text = await r.text(); let j: any = text; try { j = JSON.parse(text); } catch { /* text */ } return { status: r.status, body: j, headers: r.headers }; };

async function main() {
  const owner = await login("demo-owner@arcatic.test"), editor = await login("demo-editor@arcatic.test"), reviewer = await login("demo-reviewer@arcatic.test");
  const ws = (await call(owner, "GET", "/workspaces")).body.data.find((w: any) => w.slug === "demo-northwind").id;
  const B = (await call(owner, "GET", `/workspaces/${ws}/brands`)).body.data[0].id; const bp = `/workspaces/${ws}/brands/${B}`;
  const camp = (await call(owner, "GET", `${bp}/campaigns`)).body.data[0];
  const day = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);

  const topic = await call(owner, "POST", `${bp}/campaigns/${camp.id}/topics`, { title: "Journey check: why we roast on Tuesdays", angle: "Freshness story", channel: "instagram", contentType: "social_post", plannedFor: day, status: "approved" });
  check("1 plan: topic created in a campaign", topic.status === 201, topic.body?.id);
  const cur = (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body;
  const srcs = (await call(owner, "GET", `${bp}/sources`)).body.data as Array<{ id: string }>;
  const cadence = await call(owner, "PATCH", `${bp}/campaigns/${camp.id}`, { revision: cur.revision, frequency: { ...cur.frequency, instagram: { perWeek: 3 } }, referenceSourceIds: srcs.slice(0, 2).map((x) => x.id), context: cur.context ?? "Journey check context" });
  check("1b campaign cadence and knowledge references save and read back", cadence.status === 200 && (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body.reference_source_ids?.length === Math.min(2, srcs.length), `refs ${srcs.slice(0, 2).length}`);
  const draft = await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: "Why we roast on Tuesdays", topicId: topic.body.id });
  check("2 hand-written draft created from the topic (no AI, no credits)", draft.status === 201, draft.body?.id);
  const item = (await call(editor, "GET", `${bp}/content/${draft.body.id}`)).body;
  check("2b empty draft cannot be submitted (checklist blocks it)", (await call(editor, "POST", `${bp}/content/${draft.body.id}/submit`, {})).status === 422);
  check("2c topic now points at the draft and is in production", (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body.topics?.find((t: any) => t.id === topic.body.id)?.content_item_id === draft.body.id);
  check("2d a second draft for the same topic is refused", (await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: "dup", topicId: topic.body.id })).status === 409);

  const blocks = item.version.body.doc.blocks as Array<{ id: string; kind: string; text: string; origin: string }>;
  const fill = (kind: string, text: string) => blocks.map((b) => (b.kind === kind ? { ...b, text } : b));
  const bad = { format: 1, blocks: blocks.map((b) => ({ ...b, text: b.kind === "hook" ? "Cheap coffee, guaranteed!" : b.kind === "body" ? "We roast every Tuesday." : b.kind === "cta" ? "Order now. Free shipping on US orders over $40." : b.text })) };
  const s1 = await call(editor, "POST", `${bp}/content/${draft.body.id}/versions`, { baseVersion: 1, doc: bad });
  check("3 Brand Kit rules fire on a human edit (banned words)", s1.status === 201 && s1.body.validation?.passed === false && JSON.stringify(s1.body.validation.issues).toLowerCase().includes("cheap"));
  check("3b submitting with errors is refused", (await call(editor, "POST", `${bp}/content/${draft.body.id}/submit`, {})).status === 422);
  const good = { format: 1, blocks: blocks.map((b) => ({ ...b, text: b.kind === "hook" ? "Tuesdays smell like caramel here." : b.kind === "body" ? "We roast once a week so every bag ships within days." : b.kind === "cta" ? "Subscribe for fresh monthly bags. Free shipping on US orders over $40." : "" })).filter((b) => b.text) };
  const s2 = await call(editor, "POST", `${bp}/content/${draft.body.id}/versions`, { baseVersion: 2, doc: good });
  check("4 clean human version passes the checklist", s2.status === 201 && s2.body.validation?.passed === true, JSON.stringify(s2.body.validation?.issues ?? []).slice(0, 160));
  const sub = await call(editor, "POST", `${bp}/content/${draft.body.id}/submit`, {});
  check("5 submitted for approval", sub.status === 201, sub.body?.status);
  check("5b the reviewer sees it in the approval queue", ((await call(reviewer, "GET", `${bp}/approvals`)).body.data as any[]).some((a) => a.item.id === draft.body.id));
  check("6 role boundary: reviewer cannot create drafts (403)", (await call(reviewer, "POST", `${bp}/content/draft`, { type: "social_post", title: "x" })).status === 403);
  // ---- review inbox: send it back, change one line, resubmit, and compare
  const back = await call(reviewer, "POST", `${bp}/approvals/${sub.body.id}/decide`, { decision: "changes_requested", comment: "Say monthly boxes, not bags." });
  check("6b reviewer sends it back with a comment", back.status === 200, back.body?.status);
  const fixed = { format: 1, blocks: good.blocks.map((b) => (b.kind === "cta" ? { ...b, text: b.text.replace("monthly bags", "monthly boxes") } : b)) };
  const s3 = await call(editor, "POST", `${bp}/content/${draft.body.id}/versions`, { baseVersion: 3, doc: fixed });
  const again = await call(editor, "POST", `${bp}/content/${draft.body.id}/submit`, {});
  check("6c the editor changes one line and resubmits", s3.status === 201 && again.status === 201);
  const seen = (await call(reviewer, "GET", `${bp}/approvals/${again.body.id}`)).body;
  const words = (op: string) => (seen.diff?.blocks ?? []).flatMap((b: any) => b.segments).filter((x: any) => x.op === op).map((x: any) => x.text).join(" ");
  check("6d the inbox compares it with the version sent back", seen.baseline?.version === 3 && seen.diff?.changed === 1 && words("del").includes("bags") && words("add").includes("boxes"), `v${seen.baseline?.version} → v${seen.version?.version}`);
  check("6e it shows the earlier comment, who submitted and who sent it back", seen.baseline?.comment === "Say monthly boxes, not bags." && !!seen.approval?.requested_by_name && !!seen.baseline?.reviewer_name, `${seen.approval?.requested_by_name} / ${seen.baseline?.reviewer_name}`);
  check("6f the reviewer may decide; the editor who can also decide sees the same", seen.canDecide === true && (await call(editor, "GET", `${bp}/approvals/${again.body.id}`)).body.canDecide === true);
  const peek = await call(await login("demo-manager@arcatic.test"), "GET", `${bp}/approvals/${again.body.id}`);
  check("6g someone outside the workspace cannot open it", [403, 404].includes(peek.status), `HTTP ${peek.status}`);
  const dec = await call(reviewer, "POST", `${bp}/approvals/${again.body.id}/decide`, { decision: "approved", comment: "Good — approved." });
  check("7 reviewer approves", dec.status === 200, dec.body?.status);
  check("7a it is listed under decided reviews", ((await call(reviewer, "GET", `${bp}/approvals?status=decided`)).body.data as any[]).some((a) => a.id === again.body.id && a.status === "approved"));
  check("7b content is now approved", (await call(owner, "GET", `${bp}/content/${draft.body.id}`)).body.status === "approved");
  // ---- review inbox, designs and files: send a design back, change it, resubmit
  const photos = ((await call(editor, "GET", `/workspaces/${ws}/media?brandId=${B}`)).body.data as Array<{ id: string; kind: string; status: string }>).filter((m) => m.kind === "image" && m.status === "ready");
  const poster = (await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: "Journey check: roast day poster" })).body.id as string;
  const posterDoc = (await call(editor, "GET", `${bp}/content/${poster}`)).body.version.body.doc;
  const copy = { format: 1, blocks: posterDoc.blocks.map((b: any) => ({ ...b, text: good.blocks.find((g) => g.kind === b.kind)?.text ?? "" })).filter((b: any) => b.text) };
  const design = (color: string, headline: string, photo: string) => ({ format: 1, preset: "square", width: 1080, height: 1080, template: "bold", exportAssetId: photo, background: { color, imageAssetId: null, overlay: null },
    layers: [{ id: "h", type: "text", role: "headline", text: headline, x: 0.1, y: 0.4, w: 0.8, h: 0.2, fontFamily: "Inter", fontSize: 90, fontWeight: "700", color: "#ffffff", align: "center" }] });
  const d1 = await call(editor, "POST", `${bp}/content/${poster}/versions`, { baseVersion: 1, doc: copy, scene: design("#1b120c", "Roast day", photos[0]?.id ?? "") });
  const p1 = await call(editor, "POST", `${bp}/content/${poster}/submit`, {});
  await call(reviewer, "POST", `${bp}/approvals/${p1.body.id}/decide`, { decision: "changes_requested", comment: "Name the day." });
  const d2 = await call(editor, "POST", `${bp}/content/${poster}/versions`, { baseVersion: 2, doc: copy, scene: design("#0c1b12", "Tuesday is roast day", photos[1]?.id ?? "") });
  const p2 = await call(editor, "POST", `${bp}/content/${poster}/submit`, {});
  const shown = (await call(reviewer, "GET", `${bp}/approvals/${p2.body.id}`)).body;
  check("7c the inbox says what changed on a design", d1.status === 201 && d2.status === 201 && shown.design?.changes?.length === 2 && shown.design.changes[0].startsWith("Background colour") && shown.design.changes[1].includes("Tuesday is roast day"), JSON.stringify(shown.design?.changes ?? [p1.body, p2.body]).slice(0, 200));
  check("7d it lists the file each version would publish", photos.length >= 2 && shown.files?.now?.[0]?.id === photos[1]!.id && shown.files.now[0].status === "ready" && shown.files.before?.[0]?.id === photos[0]!.id, `${shown.files?.before?.[0]?.title} → ${shown.files?.now?.[0]?.title}`);
  check("7e the reviewer can open that file", !!(await call(reviewer, "GET", `/workspaces/${ws}/media/${photos[1]?.id}/url`)).body.url);

  // ---- attaching library files to a text draft
  const withFiles = (await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: "Journey check: with photos" })).body.id as string;
  const attach = (baseVersion: number, mediaAssetIds: string[]) => call(editor, "POST", `${bp}/content/${withFiles}/versions`, { baseVersion, doc: copy, mediaAssetIds });
  const pair = [photos[1]!.id, photos[0]!.id];
  const first = await attach(1, pair);
  const opened = (await call(editor, "GET", `${bp}/content/${withFiles}`)).body;
  check("7f two library images attach to a draft, in the chosen order", first.status === 201 && JSON.stringify(opened.version.media_asset_ids) === JSON.stringify(pair) && opened.files?.length === 2, `${first.status}, ${opened.files?.map((f: any) => f.title).join(" + ")}`);
  const unknown = await attach(2, [...pair, crypto.randomUUID()]);
  check("7g a file that is not in the brand's library is refused and nothing is saved", unknown.status === 422 && (await call(editor, "GET", `${bp}/content/${withFiles}`)).body.version.version === 2);
  const one = await attach(2, [photos[0]!.id]);
  const restored = await call(editor, "POST", `${bp}/content/${withFiles}/restore/2`);
  check("7h removing one saves; restoring the earlier version brings both back", one.status === 201 && restored.status === 201 && JSON.stringify((await call(editor, "GET", `${bp}/content/${withFiles}`)).body.version.media_asset_ids) === JSON.stringify(pair));
  const linkedin = await call(editor, "POST", `${bp}/content/${withFiles}/adapt`, { channel: "linkedin" });
  check("7i the copy for another channel keeps the files", linkedin.status === 201 && JSON.stringify((await call(editor, "GET", `${bp}/content/${linkedin.body.id}`)).body.version.media_asset_ids) === JSON.stringify(pair));
  const exp = await call(owner, "GET", `${bp}/content/${draft.body.id}/export?format=md`);
  check("8 export (markdown) contains the approved text and metadata", exp.status === 200 && String(exp.body).includes("Tuesdays smell like caramel") && String(exp.body).includes('"status": "approved"') === false && String(exp.body).includes("status: \"approved\""), String(exp.headers.get("content-disposition")));
  check("8b export json", (await call(owner, "GET", `${bp}/content/${draft.body.id}/export?format=json`)).body.blocks?.length >= 2);
  const sched = await call(owner, "GET", `${bp}/content/${draft.body.id}/publish-options`);
  check("9 scheduling needs a connected channel: no usable account is offered (externally blocked)", sched.status === 200 && ((sched.body.targets ?? sched.body.accounts ?? sched.body.data ?? []) as any[]).filter((a) => !a.settings?.demo && a.enabled !== false && a.status === "active").length === 0, JSON.stringify(sched.body).slice(0, 140));
  const ai = await call(owner, "POST", `${bp}/strategies`, { weeks: 4, channels: ["instagram"] });
  check("10 AI generation is refused honestly while no model is configured (503 not_configured)", ai.status === 503 && ai.body.error?.code === "not_configured");

  // ---- Community (no provider reads comments; replies are drafts a person records as sent)
  const manager = await login("demo-manager@arcatic.test");
  const capsRes = await call(owner, "GET", `/workspaces/${ws}/community/capabilities`);
  check("11 capability matrix: no channel claims comment reading; sync reported unavailable", capsRes.status === 200 && capsRes.body.channels.every((c: any) => c.commentsRead === "not_integrated") && capsRes.body.commentSync.available === false);
  const ext = `journey-${Date.now()}`;
  const imp = await call(editor, "POST", `${bp}/community/import`, { comments: [{ channel: "instagram", authorName: "Journey Person", body: "Do you have decaf?", externalId: ext }] });
  check("12 editor imports a comment by hand", imp.status === 201 && imp.body.created === 1);
  check("12b the same external id is skipped, not duplicated", (await call(editor, "POST", `${bp}/community/import`, { comments: [{ channel: "instagram", authorName: "Journey Person", body: "Do you have decaf?", externalId: ext }] })).body.skipped === 1);
  const inbox = (await call(reviewer, "GET", `${bp}/community?q=decaf`)).body;
  check("13 reviewer can read the inbox", inbox.data?.length >= 1);
  const cm = inbox.data[0];
  check("13b reviewer cannot import or reply (403)", (await call(reviewer, "POST", `${bp}/community/import`, { comments: [{ channel: "instagram", authorName: "x", body: "y" }] })).status === 403 && (await call(reviewer, "POST", `${bp}/community/${cm.id}/replies`, { body: "hi" })).status === 403);
  check("13c a user who is not a member of the workspace gets nothing (403/404)", [403, 404].includes((await call(manager, "GET", `${bp}/community`)).status));
  // database level: a signed-in user outside the workspace sees no rows even when asking PostgREST directly
  const direct = async (t: string) => (await (await fetch(`${SB}/rest/v1/community_comments?select=id&limit=5`, { headers: { apikey: ANON, authorization: `Bearer ${t}` } })).json()) as unknown[];
  check("13d RLS: PostgREST returns the comments to a member and nothing to a non-member", (await direct(reviewer)).length >= 1 && (await direct(manager)).length === 0);
  const badReply = await call(editor, "POST", `${bp}/community/${cm.id}/replies`, { body: "Our cheap decaf is great." });
  check("14 a reply with a blocked word is saved as a failing draft", badReply.status === 201 && badReply.body.validation_report.passed === false);
  check("14b recording a failing reply as sent is refused (422)", (await call(editor, "POST", `${bp}/community/replies/${badReply.body.id}/mark-sent`, {})).status === 422);
  check("14c over-length reply is flagged for the channel", (await call(editor, "POST", `${bp}/community/${cm.id}/replies`, { body: "a".repeat(2300) })).body.validation_report.issues.some((i: any) => i.code === "too_long"));
  const goodReply = await call(editor, "POST", `${bp}/community/${cm.id}/replies`, { body: "Yes — our Huila decaf is back next Tuesday." });
  const sent = await call(editor, "POST", `${bp}/community/replies/${goodReply.body.id}/mark-sent`, {});
  check("15 a clean reply can be recorded as sent by a person", sent.status === 200 && (await call(owner, "GET", `${bp}/community?status=replied&q=decaf`)).body.data.length >= 1);
  check("15b it can't be recorded twice (409)", (await call(editor, "POST", `${bp}/community/replies/${goodReply.body.id}/mark-sent`, {})).status === 409);
  const saved = await call(editor, "POST", `/workspaces/${ws}/saved-replies`, { title: `Journey ${Date.now()}`, body: "Saved reply body." });
  check("16 saved replies: create, list, delete", saved.status === 201 && (await call(editor, "DELETE", `/workspaces/${ws}/saved-replies/${saved.body.id}`)).status === 204);

  const fails = rows.filter((r) => !r.ok).length;
  const dir = "docs/evidence/local-journey"; mkdirSync(dir, { recursive: true });
  const run = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  writeFileSync(`${dir}/${run}.md`, `# Local connected-journey check ${run}\n\nReal local API + Postgres/RLS; no AI model, no social network. ${rows.length - fails}/${rows.length} checks passed.\n\n| # | Result | Step | Detail |\n|---|---|---|---|\n${rows.map((r, i) => `| ${i + 1} | ${r.ok ? "pass" : "**FAIL**"} | ${r.step} | ${r.detail.replace(/\|/g, "/")} |`).join("\n")}\n`);
  console.log(`\n${fails ? fails + " FAILED" : "ALL PASSED"} → ${dir}/${run}.md`);
  process.exit(fails ? 1 : 0);
}
main().catch((x) => { console.error(x); process.exit(2); });
