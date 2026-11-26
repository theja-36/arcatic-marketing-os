/**
 * Local demo verification (no browser): signs in as the seeded demo users, then
 *  1. requests every web page of the walkthrough with a real session cookie (200, no Next error overlay), and
 *  2. calls the API endpoints those pages load (no 5xx; expected "not configured" refusals are reported separately).
 *   pnpm demo:verify
 */
const env = process.env;
const SB = env.SUPABASE_URL!, ANON = env.SUPABASE_ANON_KEY!, API = env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000", WEB = env.APP_URL ?? "http://localhost:3000";
const PW = env.DEMO_PASSWORD!;
if (!/127\.0\.0\.1|localhost/.test(SB)) throw new Error("local only");

async function login(email: string) {
  const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email, password: PW }) });
  const s = await r.json();
  if (!s.access_token) throw new Error(`login ${email}: ${JSON.stringify(s)}`);
  const host = new URL(SB).hostname.split(".")[0];   // supabase-js cookie name: sb-<first label of host>-auth-token
  const cookie = `sb-${host}-auth-token=base64-${Buffer.from(JSON.stringify(s)).toString("base64url")}`;
  return { token: s.access_token as string, cookie };
}
const api = async (t: string, path: string) => { const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${t}` } }); let b: any = null; try { b = await r.json(); } catch { /* */ } return { status: r.status, body: b }; };

async function main() {
const owner = await login("demo-owner@arcatic.test");
const manager = await login("demo-manager@arcatic.test");
const ws = (await api(owner.token, "/v1/workspaces")).body.data.find((w: { slug: string }) => w.slug === "demo-northwind").id as string;
const W = `/v1/workspaces/${ws}`;
const B = (await api(owner.token, `${W}/brands`)).body.data[0].id as string;
const Bp = `${W}/brands/${B}`;
const first = async (p: string) => (await api(owner.token, p)).body?.data?.[0]?.id as string | undefined;
const ids = {
  strategy: await first(`${Bp}/strategies`), campaign: await first(`${Bp}/campaigns`), content: await first(`${Bp}/content`),
  service: await first(`${Bp}/services`), project: await first(`${Bp}/projects`), video: await first(`${Bp}/videos`),
};
const deskReq = (await api(manager.token, "/v1/desk/requests?scope=queue")).body?.data?.[0]?.id as string | undefined;
console.log("ids", Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, v ? "ok" : "none"])));

const bw = `/w/${ws}/b/${B}`;
const pages: Array<[string, string, "owner" | "manager"]> = [
  ["Dashboard", `/w/${ws}`, "owner"], ["Brands", `/w/${ws}/brands`, "owner"], ["Media", `/w/${ws}/media`, "owner"], ["Activity", `/w/${ws}/jobs`, "owner"],
  ["Channels", `/w/${ws}/settings/channels`, "owner"], ["Integrations", `/w/${ws}/settings/integrations`, "owner"], ["Ad accounts", `/w/${ws}/settings/ads`, "owner"],
  ["Team", `/w/${ws}/settings/members`, "owner"], ["API keys", `/w/${ws}/settings/api-keys`, "owner"], ["Billing", `/w/${ws}/settings/billing`, "owner"],
  ["Onboarding", `${bw}/onboarding`, "owner"], ["Brand Kit", `${bw}/kit`, "owner"], ["Knowledge", `${bw}/knowledge`, "owner"], ["Strategy", `${bw}/strategy`, "owner"],
  ["Campaigns", `${bw}/campaigns`, "owner"], ["Planner", `${bw}/planner`, "owner"], ["Create", `${bw}/create`, "owner"], ["Create (classic)", `${bw}/create/classic`, "owner"],
  ["Content", `${bw}/content`, "owner"], ["Review", `${bw}/review`, "owner"], ["Calendar", `${bw}/calendar`, "owner"], ["Analytics", `${bw}/analytics`, "owner"],
  ["Insights", `${bw}/insights`, "owner"], ["Community", `${bw}/community`, "owner"], ["Repurpose", `${bw}/repurpose`, "owner"], ["SEO", `${bw}/seo`, "owner"], ["Ads", `${bw}/ads`, "owner"],
  ["Projects", `${bw}/projects`, "owner"], ["Videos", `${bw}/videos`, "owner"], ["Services", `${bw}/services`, "owner"],
  ["Mobile hub", `/m/${ws}`, "owner"], ["Mobile root", `/m`, "owner"], ["Service desk", `/desk`, "manager"],
  ...(ids.campaign ? [["Campaign detail", `${bw}/campaigns/${ids.campaign}`, "owner"] as [string, string, "owner"]] : []),
  ...(ids.content ? [["Content editor", `${bw}/content/${ids.content}`, "owner"] as [string, string, "owner"]] : []),
  ...(ids.service ? [["Service request", `${bw}/services/${ids.service}`, "owner"] as [string, string, "owner"]] : []),
  ...(deskReq ? [["Desk request", `/desk/${deskReq}`, "manager"] as [string, string, "manager"]] : []),
];
let bad = 0;
console.log("\nPAGES");
for (const [name, path, who] of pages) {
  const r = await fetch(`${WEB}${path}`, { headers: { cookie: (who === "owner" ? owner : manager).cookie }, redirect: "manual" });
  const html = await r.text();
  const err = /Application error|Internal Server Error|__next_error__|Unhandled Runtime Error/.test(html);
  const ok = r.status === 200 && !err;
  if (!ok) bad++;
  console.log(`${ok ? "✓" : "✗"} ${r.status} ${name.padEnd(18)} ${path.replace(ws, "<ws>").replace(B, "<brand>")}${r.status >= 300 && r.status < 400 ? " → " + r.headers.get("location") : ""}${err ? "  (error page)" : ""}`);
}

const reads = [
  `${W}`, `${W}/providers`, `${W}/credits`, `${W}/jobs?limit=5`, `${W}/brands`, `${W}/members`, `${W}/billing`, `${W}/api-keys`,
  `${W}/media`, `${W}/media/collections`, `${W}/publishing/connections`, `${W}/connected-accounts`, `${W}/analytics/connections`, `${W}/ads/accounts`, `${W}/services/offerings`,
  `${Bp}`, `${Bp}/kit`, `${Bp}/onboarding`, `${Bp}/sources`, `${Bp}/strategies`, `${Bp}/campaigns`, `${Bp}/plan`, `${Bp}/content`, `${Bp}/approvals`,
  `${Bp}/schedules`, `${Bp}/calendar?from=2026-11-01T00:00:00Z&to=2026-12-31T00:00:00Z`, `${Bp}/analytics/overview?period=30d`, `${Bp}/analytics/breakdown?period=30d&by=channel`,
  `${Bp}/insights`, `${Bp}/learning`, `${Bp}/community`, `${W}/saved-replies`, `${W}/community/capabilities`, `${Bp}/services`, `${Bp}/projects`, `${Bp}/videos`,
  "/v1/me/notifications", "/v1/me/push-key", "/v1/desk/me",
];
console.log("\nAPI READS (customer owner)");
for (const p of reads) {
  const r = await api(owner.token, p);
  const note = r.status >= 400 ? ` ${JSON.stringify(r.body?.error ?? r.body).slice(0, 140)}` : "";
  if (r.status >= 500) bad++;
  console.log(`${r.status >= 500 ? "✗" : r.status >= 400 ? "·" : "✓"} ${r.status} ${p.replace(ws, "<ws>").replace(B, "<brand>").slice(0, 80)}${note}`);
}
for (const p of ["/v1/desk/requests?scope=queue", "/v1/desk/requests?scope=mine", "/v1/desk/me"]) {
  const r = await api(manager.token, p);
  if (r.status >= 500) bad++;
  console.log(`${r.status >= 500 ? "✗" : "✓"} ${r.status} (manager) ${p}`);
}
console.log(`\n${bad ? `${bad} PROBLEM(S)` : "ALL OK"}`);
process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
