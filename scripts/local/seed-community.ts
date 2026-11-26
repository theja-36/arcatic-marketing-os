/**
 * Sample Community data for the local demo workspace: hand-imported comments (clearly sample), saved replies, and an alignment of the
 * Instagram sample metrics with what the Instagram adapter really provides (no impressions or clicks).
 * Idempotent: does nothing when the demo brand already has comments.   pnpm exec tsx --env-file=.env scripts/local/seed-community.ts
 */
const e = process.env; const SB = e.SUPABASE_URL!, ANON = e.SUPABASE_ANON_KEY!, SERVICE = e.SUPABASE_SERVICE_ROLE_KEY!, API = "http://localhost:4000/v1", PW = e.DEMO_PASSWORD!;
if (!/127\.0\.0\.1|localhost/.test(SB)) throw new Error("local only");
async function main() {
  const s = await (await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email: "demo-editor@arcatic.test", password: PW }) })).json();
  const h = { authorization: `Bearer ${s.access_token}`, "content-type": "application/json" };
  const get = async (p: string) => (await fetch(`${API}${p}`, { headers: h })).json();
  const ws = (await get("/workspaces")).data.find((w: any) => w.slug === "demo-northwind").id;
  const B = (await get(`/workspaces/${ws}/brands`)).data[0].id; const bp = `/workspaces/${ws}/brands/${B}`;
  if ((await get(`${bp}/community`)).data.length) return console.log("Community sample data already present.");
  const items = (await get(`${bp}/content?status=published&limit=3`)).data as Array<{ id: string; title: string }>;
  const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const post = (n: number) => ({ postLabel: items[n]?.title ?? "[DEMO] Sample past post", contentItemId: items[n]?.id });
  const imp = await fetch(`${API}${bp}/community/import`, { method: "POST", headers: h, body: JSON.stringify({ comments: [
    { channel: "instagram", authorName: "Sample Person A", authorHandle: "@sample_a", body: "Is the Holiday Gift Box available for delivery before Christmas? [sample comment]", commentedAt: ago(3), ...post(0) },
    { channel: "instagram", authorName: "Sample Person B", authorHandle: "@sample_b", body: "Love that you name the farm on every bag. [sample comment]", commentedAt: ago(7), ...post(1) },
    { channel: "instagram", authorName: "Sample Person C", authorHandle: "@sample_c", body: "My last bag arrived stale, what can I do? [sample comment]", commentedAt: ago(20), ...post(0) },
    { channel: "facebook", authorName: "Sample Person D", body: "Do you ship outside the US? [sample comment]", commentedAt: ago(30), postLabel: "[DEMO] Sample Facebook post" },
    { channel: "instagram", authorName: "Sample Person E", authorHandle: "@sample_e", body: "Cheap beans would be better than this, no thanks. [sample comment]", commentedAt: ago(50), ...post(2) },
  ] }) });
  console.log("imported comments", imp.status, JSON.stringify(await imp.json()));
  for (const [title, body] of [["Delivery before Christmas", "Thanks for asking! Orders placed before December 16 arrive in time for Christmas."], ["Stale or damaged bag", "We're sorry about that. Please email us within 14 days and we'll send a replacement."], ["Thank you", "Thank you, that means a lot to the whole team."]]) {
    const r = await fetch(`${API}/workspaces/${ws}/saved-replies`, { method: "POST", headers: h, body: JSON.stringify({ title, body }) }); console.log("saved reply", title, r.status);
  }
  // keep the Instagram sample fixture truthful to the adapter: it gives no impressions or link clicks
  const r = await fetch(`${SB}/rest/v1/performance_metrics?workspace_id=eq.${ws}&channel=eq.instagram&source=eq.demo_fixture`, { method: "PATCH", headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" }, body: JSON.stringify({ impressions: null, clicks: null }) });
  console.log("align instagram fixture", r.status);
}
main().catch((x) => { console.error(x); process.exit(1); });
