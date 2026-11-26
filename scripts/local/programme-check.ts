/**
 * Second check against the REAL local stack, for what the production programme added: channel copies, per-brand access,
 * audit log, campaign reference images, export, deletion (nothing is removed) and publishing in dry run.
 * Publishing talks to a stand-in for Postiz started here on 127.0.0.1:4099; it records every request so the check
 * can show that nothing was sent. The API and worker must run with POSTIZ_URL=http://127.0.0.1:4099 and PUBLISH_MODE unset.
 * Run after demo:seed, with the API on :4000 and the worker running:  pnpm demo:programme
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const e = process.env; const SB = e.SUPABASE_URL!, ANON = e.SUPABASE_ANON_KEY!, SERVICE = e.SUPABASE_SERVICE_ROLE_KEY!, API = "http://localhost:4000/v1", PW = e.DEMO_PASSWORD!;
if (!/127\.0\.0\.1|localhost/.test(SB)) throw new Error("local only");
const rows: Array<{ step: string; ok: boolean; detail: string }> = [];
const check = (step: string, ok: boolean, detail = "") => { rows.push({ step, ok, detail }); console.log(`${ok ? "✓" : "✗"} ${step}${detail ? " — " + detail : ""}`); };
const token = async (email: string, password = PW) => ((await (await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email, password }) })).json()) as { access_token?: string }).access_token ?? "";
const call = async (t: string, method: string, path: string, body?: unknown) => {
  const r = await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${t}`, "content-type": "application/json", "idempotency-key": crypto.randomUUID() }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let j: any = text; try { j = JSON.parse(text); } catch { /* text */ }
  return { status: r.status, body: j };
};
/** PostgREST directly: as a signed-in person (row-level security), or with the server key to set the scene. */
const rest = async (path: string, t: string = SERVICE, init: RequestInit = {}) => {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { apikey: t === SERVICE ? SERVICE : ANON, authorization: `Bearer ${t}`, "content-type": "application/json", prefer: "return=representation" } });
  const text = await r.text(); return { status: r.status, body: (text ? JSON.parse(text) : null) as any };
};
const authAdmin = (path: string, init: RequestInit) => fetch(`${SB}/auth/v1/admin/${path}`, { ...init, headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" } });

const seen: string[] = [];
const stub = createServer((req, res) => {
  const path = (req.url ?? "").replace(/^\/public\/v1/, "").split("?")[0]!;
  seen.push(`${req.method} ${path}`);
  res.setHeader("content-type", "application/json");
  if (req.method === "GET" && path === "/is-connected") return res.end(JSON.stringify({ connected: true }));
  if (req.method === "GET" && path === "/integrations") return res.end(JSON.stringify([{ id: "stub-linkedin-1", name: "[STUB] LinkedIn page", identifier: "linkedin", disabled: false }]));
  res.statusCode = 404; res.end("{}");
});

async function approvedLinkedinCopy(owner: string, editor: string, reviewer: string, bp: string) {
  const draft = (await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: `Programme check ${Date.now()}`, channel: "instagram" })).body;
  const item = (await call(editor, "GET", `${bp}/content/${draft.id}`)).body;
  const blocks = (item.version.body.doc.blocks as Array<{ id: string; kind: string; text: string; origin: string }>)
    .map((b) => ({ ...b, text: b.kind === "hook" ? "Tuesdays smell like caramel here." : b.kind === "body" ? "We roast once a week so every bag ships within days." : b.kind === "cta" ? "Subscribe for fresh monthly bags. Free shipping on US orders over $40." : "" })).filter((b) => b.text);
  await call(editor, "POST", `${bp}/content/${draft.id}/versions`, { baseVersion: 1, doc: { format: 1, blocks } });

  const copy = await call(editor, "POST", `${bp}/content/${draft.id}/adapt`, { channel: "linkedin" });
  const copied = (await call(editor, "GET", `${bp}/content/${copy.body.id}`)).body;
  check("1 channel copy: a linked LinkedIn draft with the same text, its own status", copy.status === 201 && copied.channel === "linkedin" && copied.status === "draft" && copied.source_item_id === draft.id && JSON.stringify(copied.version.body.doc).includes("caramel"), JSON.stringify(copy.body).slice(0, 120));
  check("1b the original lists the copy", ((await call(owner, "GET", `${bp}/content/${draft.id}`)).body.translations as Array<{ id: string }>).some((x) => x.id === copy.body.id));
  check("1c a second copy for the same channel is refused (409), the same channel too (422)", (await call(editor, "POST", `${bp}/content/${draft.id}/adapt`, { channel: "linkedin" })).status === 409 && (await call(editor, "POST", `${bp}/content/${draft.id}/adapt`, { channel: "instagram" })).status === 422);
  check("1d a reviewer cannot copy (403)", (await call(reviewer, "POST", `${bp}/content/${draft.id}/adapt`, { channel: "facebook" })).status === 403);
  const sub = await call(editor, "POST", `${bp}/content/${copy.body.id}/submit`, {});
  await call(reviewer, "POST", `${bp}/approvals/${sub.body.id}/decide`, { decision: "approved", comment: "ok" });
  return copy.body.id as string;
}

async function main() {
  await new Promise<void>((ok, no) => stub.once("error", no).listen(4099, "127.0.0.1", () => ok()));
  const owner = await token("demo-owner@arcatic.test"), editor = await token("demo-editor@arcatic.test"), reviewer = await token("demo-reviewer@arcatic.test");
  const workspace = (await call(owner, "GET", "/workspaces")).body.data.find((w: any) => w.slug === "demo-northwind");
  const ws = workspace.id as string, w = `/workspaces/${ws}`;
  const B = (await call(owner, "GET", `${w}/brands`)).body.data[0].id as string; const bp = `${w}/brands/${B}`;

  const approved = await approvedLinkedinCopy(owner, editor, reviewer, bp);

  // ---- per-brand access (the second brand is set up with the server key: the demo plan may allow only one)
  const second = (await rest("brands", SERVICE, { method: "POST", body: JSON.stringify({ workspace_id: ws, name: `[CHECK] Second brand ${Date.now()}` }) })).body[0].id as string;
  const members = (await call(owner, "GET", `${w}/members`)).body.data as Array<{ user_id: string; role: string; brand_ids: string[] | null }>;
  const ed = members.find((m) => m.role === "editor")!, me = members.find((m) => m.role === "owner")!;
  check("2 members list reports full access as no brand list", ed.brand_ids === null);
  const before = (await call(editor, "GET", `${w}/brands`)).body.data.length;
  const limit = await call(owner, "PUT", `${w}/members/${ed.user_id}/brands`, { brandIds: [B] });
  check("2b owner limits the editor to one brand", limit.status === 200, JSON.stringify(limit.body).slice(0, 120));
  const after = (await call(editor, "GET", `${w}/brands`)).body.data as Array<{ id: string }>;
  check("2c the editor no longer sees the other brand", before >= 2 && after.length === 1 && after[0]!.id === B, `${before} → ${after.length}`);
  check("2d the other brand's content is refused by the API", [403, 404].includes((await call(editor, "GET", `${w}/brands/${second}/content`)).status));
  check("2e and by the database itself", (await rest(`brands?select=id&id=eq.${second}`, editor)).body.length === 0 && (await rest(`brands?select=id&id=eq.${second}`, owner)).body.length === 1);
  check("2f nobody changes their own access, an owner's access, or names a brand from elsewhere", (await call(owner, "PUT", `${w}/members/${me.user_id}/brands`, { brandIds: [B] })).status === 422 && (await call(owner, "PUT", `${w}/members/${ed.user_id}/brands`, { brandIds: [crypto.randomUUID()] })).status === 422);
  check("2g the editor cannot lift their own limit (403)", (await call(editor, "PUT", `${w}/members/${ed.user_id}/brands`, { brandIds: null })).status === 403);
  check("2h the list shows the limit", ((await call(owner, "GET", `${w}/members`)).body.data as typeof members).find((m) => m.user_id === ed.user_id)!.brand_ids?.[0] === B);
  await call(owner, "PUT", `${w}/members/${ed.user_id}/brands`, { brandIds: null });
  check("2i full access restores both brands", (await call(editor, "GET", `${w}/brands`)).body.data.length === before);
  await rest(`brands?id=eq.${second}`, SERVICE, { method: "DELETE" });

  // ---- campaign reference images
  const camp = (await call(owner, "GET", `${bp}/campaigns`)).body.data[0];
  const media = (await call(owner, "GET", `${w}/media?brandId=${B}&kind=image`)).body.data as Array<{ id: string }> | undefined;
  const cur = (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body;
  const refs = (media ?? []).slice(0, 2).map((m) => m.id);
  const set = await call(owner, "PATCH", `${bp}/campaigns/${camp.id}`, { revision: cur.revision, referenceMediaIds: refs });
  check("3 campaign reference images save and read back", refs.length > 0 && set.status === 200 && (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body.reference_media_ids.length === refs.length, `${refs.length} image(s), HTTP ${set.status}`);
  const now = (await call(owner, "GET", `${bp}/campaigns/${camp.id}`)).body;
  check("3b an image that isn't this brand's is refused (422)", (await call(owner, "PATCH", `${bp}/campaigns/${camp.id}`, { revision: now.revision, referenceMediaIds: [crypto.randomUUID()] })).status === 422);

  // ---- publishing in dry run
  const options = (await call(owner, "GET", `${w}/publishing/connections`)).body;
  check("4 the app reports dry run and each channel's media rule", options.mode === "dry_run" && options.channels.every((c: any) => typeof c.media === "string" && c.media.length > 0 && (c.maxChars === null || c.maxChars > 0)), `mode ${options.mode}`);
  check("4b an editor cannot connect a publishing service (403)", (await call(editor, "PUT", `${w}/publishing/connections/postiz`, { apiKey: "stub-key-not-real-000" })).status === 403);
  const conn = await call(owner, "PUT", `${w}/publishing/connections/postiz`, { apiKey: "stub-key-not-real-000" });
  check("4c the stand-in service connects and its channel appears", conn.status === 200 && conn.body.sync.added + conn.body.sync.updated === 1, JSON.stringify(conn.body).slice(0, 160));
  const stored = await rest(`integration_secrets?select=id&workspace_id=eq.${ws}`, owner);
  check("4d stored credentials are unreadable to a signed-in owner", stored.status >= 400, `HTTP ${stored.status}`);
  const account = ((await call(owner, "GET", `${w}/connected-accounts`)).body.data as Array<{ id: string; channel: string }>).find((a) => a.channel === "linkedin")!;
  const sched = await call(owner, "POST", `${bp}/content/${approved}/publish`, { publishAt: "now", targets: [{ accountId: account.id }] });
  check("4e approved content is scheduled", sched.status === 201, JSON.stringify(sched.body).slice(0, 160));
  let status = "";
  for (let i = 0; i < 60 && !["dry_run", "failed", "published", "blocked", "missed"].includes(status); i++) {
    await new Promise((r) => setTimeout(r, 1000));
    status = ((await call(owner, "GET", `${bp}/schedules`)).body.data as Array<{ id: string; status: string }>).find((s) => s.id === sched.body.scheduleIds?.[0])?.status ?? "";
  }
  check("4f the real worker ends it as a dry run, not as published", status === "dry_run", `status ${status}`);
  const attempts = (await call(owner, "GET", `${bp}/schedules/${sched.body.scheduleIds?.[0]}/attempts`)).body.data as Array<{ status: string; external_post_id: string | null }>;
  check("4g the attempt is recorded with no outside post id", attempts.length === 1 && attempts[0]!.status === "dry_run" && !attempts[0]!.external_post_id, JSON.stringify(attempts).slice(0, 160));
  check("4h the stand-in received no post and no upload", seen.every((s) => s.startsWith("GET ")), [...new Set(seen)].join(", "));
  check("4i content is not marked published", (await call(owner, "GET", `${bp}/content/${approved}`)).body.status === "approved");
  // ---- the publishing queue, read and acted on through row-level security
  const queue = async (list: string, as = editor) => (await call(as, "GET", `${bp}/queue?list=${list}`)).body.data as Array<{ id: string; title: string | null; account: string | null; channel: string | null; status: string; enabled: boolean; publish_at: string }>;
  const done = (await queue("history")).find((p) => p.id === sched.body.scheduleIds?.[0]);
  check("4k the queue lists the dry run as done, with its title and account", done?.status === "dry_run" && !!done.title && done.account === "[STUB] LinkedIn page" && done.channel === "linkedin", JSON.stringify(done).slice(0, 160));
  const seenByReviewer = (await queue("history", reviewer)).find((p) => p.id === sched.body.scheduleIds?.[0]);
  check("4k2 a reviewer sees the post but not the channel account (their role cannot read channels)", !!seenByReviewer?.title && seenByReviewer.account === null && seenByReviewer.channel === null);
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  const later = await call(owner, "POST", `${bp}/content/${approved}/publish`, { publishAt: inDays(3), targets: [{ accountId: account.id }] });
  const nextId = later.body.scheduleIds?.[0] as string;
  const waiting = async () => (await queue("upcoming")).find((p) => p.id === nextId);
  check("4l a future post is listed as upcoming", later.status === 201 && (await waiting())?.status === "scheduled", JSON.stringify(later.body).slice(0, 160));
  check("4m a reviewer cannot change a scheduled post (403)", (await call(reviewer, "PATCH", `${bp}/schedules/${nextId}`, { enabled: false })).status === 403 && (await call(reviewer, "POST", `${bp}/schedules/${nextId}/cancel`)).status === 403);
  const newTime = inDays(5);
  const moved = await call(editor, "PATCH", `${bp}/schedules/${nextId}`, { publishAt: newTime });
  check("4n an editor reschedules it", moved.status === 200 && Date.parse((await waiting())?.publish_at ?? "") === Date.parse(newTime), JSON.stringify(moved.body).slice(0, 160));
  const off = await call(editor, "PATCH", `${bp}/schedules/${nextId}`, { enabled: false });
  check("4o and turns it off", off.status === 200 && (await waiting())?.enabled === false);
  const dropped = await call(editor, "POST", `${bp}/schedules/${nextId}/cancel`);
  check("4p cancelling moves it from upcoming to done", dropped.status === 200 && !(await waiting()) && (await queue("history")).some((p) => p.id === nextId && p.status === "cancelled"));
  // ---- posting times and "Add to queue"
  const times = { timezone: "Asia/Kolkata", times: [{ time: "09:00", days: [0, 1, 2, 3, 4, 5, 6] }] };
  const setTimes = (as: string, body: unknown) => call(as, "PUT", `${w}/connected-accounts/${account.id}/posting-times`, body);
  check("4q an editor cannot set posting times (403) and a made-up time zone is refused (422)", (await setTimes(editor, times)).status === 403 && (await setTimes(owner, { ...times, timezone: "Mars/Olympus" })).status === 422);
  const saved = await setTimes(owner, times);
  check("4r the owner saves them", saved.status === 200 && saved.body.posting_times?.times[0].time === "09:00", JSON.stringify(saved.body).slice(0, 160));
  /** A fresh LinkedIn draft; scheduling does not need approval first. */
  const draft = async () => {
    const d = (await call(editor, "POST", `${bp}/content/draft`, { type: "social_post", title: `[CHECK] Queue ${crypto.randomUUID().slice(0, 8)}`, channel: "linkedin" })).body;
    const blocks = ((await call(editor, "GET", `${bp}/content/${d.id}`)).body.version.body.doc.blocks as Array<{ kind: string }>).filter((b) => b.kind === "body").map((b) => ({ ...b, text: "We roast once a week." }));
    await call(editor, "POST", `${bp}/content/${d.id}/versions`, { baseVersion: 1, doc: { format: 1, blocks } });
    return d.id as string;
  };
  const enqueue = (id: string, as = editor) => call(as, "POST", `${bp}/content/${id}/publish`, { publishAt: "queue", targets: [{ accountId: account.id }] });
  const [one, two, three, four] = [await draft(), await draft(), await draft(), await draft()];
  const offered = (await call(editor, "GET", `${bp}/content/${one}/publish-options`)).body.accounts.find((a: { id: string }) => a.id === account.id)?.next_slot as string;
  check("4s the next free time is shown, at 09:00 in the account's zone", !!offered && offered.endsWith("T03:30:00.000Z") && Date.parse(offered) > Date.now(), offered);
  check("4t a reviewer cannot add to the queue (403)", (await enqueue(one, reviewer)).status === 403);
  const first = await enqueue(one);
  check("4u the first post takes that time", first.status === 201 && first.body.times[0].publishAt === offered, JSON.stringify(first.body).slice(0, 160));
  const following = await enqueue(two);
  check("4v the next post takes the day after", following.status === 201 && Date.parse(following.body.times[0].publishAt) === Date.parse(offered) + 86_400_000, JSON.stringify(following.body.times));
  const clash = await rest(`schedules?id=eq.${following.body.scheduleIds?.[0]}`, SERVICE, { method: "PATCH", body: JSON.stringify({ publish_at: offered }) });
  check("4w the database itself refuses two queued posts at one time", clash.status === 409 && String(clash.body?.message).includes("schedules_one_queued_per_slot"), `HTTP ${clash.status}`);
  const together = await Promise.all([enqueue(three), enqueue(four)]);
  const got = together.map((r) => r.body.times?.[0]?.publishAt as string);
  check("4x two posts added at the same moment get different times", together.every((r) => r.status === 201) && new Set([...got, offered, following.body.times[0].publishAt]).size === 4, `${together.map((r) => r.status)} ${got}`);
  const row = async () => (await rest(`schedules?select=queued,status,timezone,publish_at&id=eq.${first.body.scheduleIds?.[0]}`)).body[0];
  const asQueued = await row();
  await call(editor, "PATCH", `${bp}/schedules/${first.body.scheduleIds?.[0]}`, { publishAt: inDays(40) });
  const asMoved = await row();
  check("4y a queued post moved by hand stops counting as queued", asQueued.queued === true && asQueued.status === "scheduled" && asQueued.timezone === "Asia/Kolkata" && asMoved.queued === false, JSON.stringify([asQueued, asMoved]).slice(0, 160));
  await call(owner, "POST", `${w}/connected-accounts/sync`);
  check("4z syncing accounts keeps the posting times", ((await call(owner, "GET", `${w}/connected-accounts`)).body.data as Array<{ id: string; posting_times: unknown }>).find((a) => a.id === account.id)?.posting_times != null);
  for (const r of [first, following, ...together]) await call(editor, "POST", `${bp}/schedules/${r.body.scheduleIds?.[0]}/cancel`);
  await setTimes(owner, { ...times, times: [] });
  check("4z2 clearing the times turns the queue off", (await enqueue(one)).status === 422);

  check("4j disconnecting works", (await call(owner, "DELETE", `${w}/publishing/connections/postiz`)).status < 300);

  // ---- audit log and export
  const log = await call(owner, "GET", `${w}/audit-logs?limit=5`);
  const next = log.body.next_cursor ? await call(owner, "GET", `${w}/audit-logs?limit=5&cursor=${log.body.next_cursor}`) : null;
  check("5 the audit log lists entries and pages", log.status === 200 && log.body.data.length === 5 && !!next && next.body.data[0].id < log.body.data[4].id);
  check("5b an editor cannot read it (403)", (await call(editor, "GET", `${w}/audit-logs`)).status === 403);
  const exp = await call(owner, "GET", `${w}/export`);
  const dump = JSON.stringify(exp.body);
  check("6 workspace export returns the data without secrets", exp.status === 200 && dump.includes("Programme check") && !/secret_hash|token_hash|ciphertext|stub-key-not-real/.test(dump), `${Math.round(dump.length / 1024)} KB`);
  check("6b the export is written to the audit log", ((await call(owner, "GET", `${w}/audit-logs?limit=3`)).body.data as Array<{ action: string }>).some((a) => a.action === "export"));
  check("6c an editor cannot export the workspace (403)", (await call(editor, "GET", `${w}/export`)).status === 403);
  const mine = await call(editor, "GET", "/me/export");
  check("6d a person can export their own account data", mine.status === 200 && mine.body.kind === "account" && JSON.stringify(mine.body).includes("demo-editor@arcatic.test") && !JSON.stringify(mine.body).includes("demo-owner@arcatic.test"));

  // ---- workspace deletion: scheduled, then cancelled
  const state = await call(owner, "GET", `${w}/deletion`);
  check("7 deletion is reported as dry run", state.status === 200 && state.body.mode === "dry_run" && state.body.request === null);
  check("7b a wrong name is refused (422), an admin-less role too (403)", (await call(owner, "POST", `${w}/deletion`, { confirmName: "nope" })).status === 422 && (await call(editor, "POST", `${w}/deletion`, { confirmName: workspace.name })).status === 403);
  const asked = await call(owner, "POST", `${w}/deletion`, { confirmName: workspace.name });
  check("7c the owner schedules it with a grace period", asked.status === 201 && Date.parse(asked.body.request.purge_after) > Date.now() + 6 * 86_400_000, JSON.stringify(asked.body).slice(0, 140));
  check("7d asking twice is refused (409)", (await call(owner, "POST", `${w}/deletion`, { confirmName: workspace.name })).status === 409);
  check("7e it can be cancelled, and the data is still there", (await call(owner, "DELETE", `${w}/deletion`)).status === 204 && (await call(owner, "GET", `${w}/brands`)).body.data.length >= 1);

  // ---- account deletion, with a throwaway person
  const email = `check-delete-${Date.now()}@arcatic.test`, password = crypto.randomUUID();
  await authAdmin("users", { method: "POST", body: JSON.stringify({ email, password, email_confirm: true }) });
  const temp = await token(email, password);
  check("8 account deletion needs the email typed (422)", (await call(temp, "DELETE", "/me", { confirmEmail: "someone@else.test" })).status === 422);
  check("8b a sole owner is told to hand over first (409)", (await call(owner, "DELETE", "/me", { confirmEmail: "demo-owner@arcatic.test" })).status === 409);
  check("8c the account is deleted and can no longer sign in", (await call(temp, "DELETE", "/me", { confirmEmail: email })).status === 204 && (await token(email, password)) === "");

  const fails = rows.filter((r) => !r.ok).length;
  const dir = "docs/evidence/local-programme"; mkdirSync(dir, { recursive: true });
  const run = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  writeFileSync(`${dir}/${run}.md`, `# Local programme check ${run}\n\nReal local API, worker, Temporal test server and Postgres/RLS. No AI model and no social network: publishing used a stand-in for Postiz on this machine, in dry run. ${rows.length - fails}/${rows.length} checks passed.\n\n| # | Result | Step | Detail |\n|---|---|---|---|\n${rows.map((r, i) => `| ${i + 1} | ${r.ok ? "pass" : "**FAIL**"} | ${r.step} | ${r.detail.replace(/\|/g, "/").replace(/\n/g, " ")} |`).join("\n")}\n`);
  console.log(`\n${fails ? fails + " FAILED" : "ALL PASSED"} → ${dir}/${run}.md`);
  stub.close();
  process.exit(fails ? 1 : 0);
}
main().catch((x) => { console.error(x); process.exit(2); });
