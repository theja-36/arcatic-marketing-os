/**
 * UI test backend. Runs the REAL API routes over an in-memory database, with a stand-in sign-in, so
 * screens can be checked without Supabase, Temporal or any provider. Nothing here is real data and
 * it is no evidence that a feature works against a database; it checks what screens do.
 *
 *   npx tsx scripts/ui/fixture-stack.ts            listens on 127.0.0.1:4599
 *   POST /__mode?m=ok|error|slow                   how /v1 answers (for error and loading states)
 *   POST /__kit                                    give the brand an approved Brand Kit (journeys that write drafts need one)
 *   POST /__visuals                                a draft resubmitted with a changed design and file (the visual review journey)
 *   POST /__posts                                  give the brand one scheduled and one failed post (the queue journey)
 *   POST /__files                                  three library files for the brand and one for another (the attachment journeys)
 */
import { createServer } from "node:http";
import { crc32, deflateSync } from "node:zlib";
import { buildApp } from "../../apps/api/src/app.js";
import { compileBrandContext, emptyKit } from "../../packages/core/src/index.js";
import { DEFAULT_LIMITS } from "../../apps/api/src/middleware/rate-limit.js";
import type { ApiDeps } from "../../apps/api/src/types.js";
import { memDb } from "../../packages/jobs/test/mem-db.js";
import { IDS, seed } from "./fixtures.js";

const PORT = Number(process.env.FIXTURE_PORT ?? 4599);
const WEB = process.env.FIXTURE_WEB_ORIGIN ?? "http://127.0.0.1:4600";

/** The two approval functions, with the status changes the database makes (not its checks or locks). */
const approvals = {
  submit_for_approval: (a: Record<string, unknown>) => {
    const item = store.tables.content_items!.find((i) => i.id === a.p_item)!;
    const row = { id: crypto.randomUUID(), workspace_id: item.workspace_id, brand_id: item.brand_id, content_item_id: item.id, content_version_id: a.p_version, requested_by: a.p_actor, reviewer_id: null, status: "pending", comment: null, due_at: a.p_due, decided_at: null, created_at: new Date().toISOString() };
    (store.tables.approvals ??= []).push(row);
    item.status = "in_review";
    return row;
  },
  decide_approval: (a: Record<string, unknown>) => {
    const row = store.tables.approvals!.find((r) => r.id === a.p_approval)!;
    Object.assign(row, { status: a.p_decision, comment: a.p_comment, reviewer_id: a.p_actor, decided_at: new Date().toISOString() });
    store.tables.content_items!.find((i) => i.id === row.content_item_id)!.status = a.p_decision === "approved" ? "approved" : a.p_decision === "rejected" ? "draft" : "changes_requested";
    return row;
  },
};
const store: ReturnType<typeof memDb> = memDb(seed(), { post_performance: () => [], entitlement_usage: () => ({}), ...approvals });
/** The in-memory builder lacks a few filters the routes use; they are accepted and ignored. */
const lenient = (builder: any): any => new Proxy(builder, {
  get(target, prop) {
    if (prop === "then") return target.then.bind(target);
    const own = target[prop];
    if (typeof own === "function") return (...a: unknown[]) => { const out = own(...a); return out === target ? lenient(target) : out; };
    return () => lenient(target);
  },
});
/** Files with real bytes are served and uploaded by this server; the rest only need an address. */
const blobs = new Map<string, Uint8Array>();
const blobTypes = new Map<string, string>();
const BLOB = `http://127.0.0.1:${PORT}/__blob/`;
const bucket = {
  ...store.db.storage.from("media"),
  createSignedUrl: async (p: string) => ({ data: { signedUrl: blobs.has(p) ? BLOB + p : `https://storage.test/${p}?token=t` }, error: null }),
  createSignedUploadUrl: async (p: string) => ({ data: { signedUrl: `${BLOB}${p}`, token: "t" }, error: null }),
};
/** A fully transparent PNG, built here so no image file is kept in the repository. */
function transparentPng(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const edge = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
    return Buffer.concat([edge(data.length), body, edge(crc32(body))]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6], 8);   // 8-bit RGBA
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.alloc(height * (width * 4 + 1)))), chunk("IEND", Buffer.alloc(0))]);
}
const db: any = { ...store.db, from: (t: string) => lenient(store.db.from(t)), storage: { from: () => bucket }, auth: { admin: { deleteUser: async () => ({ error: null }) } } };

const deps: ApiDeps = {
  corsOrigins: [WEB],
  verifyJwt: async () => ({ sub: IDS.user }),
  resolveApiKey: async () => null,
  resolveMembership: async (ws) => (ws === IDS.workspace ? { role: "owner", brandRestricted: false } : null),
  userDb: () => db, serviceDb: () => db,
  jobs: (async () => ({
    publishSchedule: async () => {},
    // stands in for the worker's FFmpeg check: a moment later the video counts as processed
    probeMedia: async ({ assetId }: { assetId: string }) => { setTimeout(() => void store.db.from("media_assets").update({ status: "ready", duration_ms: 1200, metadata: { hasAudio: false } }).eq("id", assetId).then(() => {}), 1500); },
  })) as never,
  appUrl: WEB,
  rateLimits: Object.fromEntries(Object.keys(DEFAULT_LIMITS).map((k) => [k, 1_000_000])) as never,
} as ApiDeps;
const app = buildApp(deps);

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = { id: IDS.user, aud: "authenticated", role: "authenticated", email: "fixture@example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-11-01T00:00:00Z" };
function session() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: IDS.user, exp, role: "authenticated" })}.fixture`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "fixture-refresh", user };
}

let mode: "ok" | "error" | "slow" = "ok";
const problems: Array<{ method: string; path: string; status: number }> = [];

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const cors = { "access-control-allow-origin": req.headers.origin ?? WEB, "access-control-allow-credentials": "true", "access-control-allow-headers": String(req.headers["access-control-request-headers"] ?? "*"), "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" };
  const json = (status: number, body: unknown) => { res.writeHead(status, { ...cors, "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return void res.end(); }

  if (url.pathname === "/__mode") { mode = (url.searchParams.get("m") as typeof mode) ?? "ok"; return json(200, { mode }); }
  if (url.pathname === "/__kit") {
    const context = await compileBrandContext(emptyKit(IDS.brand, "Fixture Bakery", ["en"]));
    await store.db.from("brand_contexts").insert({ kit_version_id: "fixture-kit", workspace_id: IDS.workspace, context });
    await store.db.from("brands").update({ active_kit_version_id: "fixture-kit" }).eq("id", IDS.brand);
    return json(200, { ok: true });
  }
  if (url.pathname === "/__visuals") {
    const mine = { workspace_id: IDS.workspace, brand_id: IDS.brand };
    const design = (color: string, headline: string) => ({ format: 1, preset: "square", width: 1080, height: 1080, template: "bold", exportAssetId: null, background: { color, imageAssetId: null, overlay: null },
      layers: [{ id: "h", type: "text", role: "headline", text: headline, x: 0.1, y: 0.4, w: 0.8, h: 0.2, fontFamily: "Arial", fontSize: 90, fontWeight: "700", color: "#ffffff", align: "center" }] });
    const version = (id: string, n: number, color: string, headline: string, media: string) => ({ id, ...mine, content_item_id: "visual-item", version: n, body: { format: 1, scene: design(color, headline) }, media_asset_ids: [media], validation_report: { passed: true, issues: [] } });
    await store.db.from("media_assets").insert([
      { id: "old-photo", ...mine, kind: "image", status: "ready", title: "Old loaf photo", alt_text: "A loaf" },
      { id: "new-photo", ...mine, kind: "image", status: "ready", title: "New loaf photo", alt_text: null },
    ]);
    await store.db.from("content_versions").insert([version("visual-v1", 1, "#102030", "Open Sunday", "old-photo"), version("visual-v2", 2, "#203010", "Open every Sunday", "new-photo")]);
    await store.db.from("content_items").insert({ id: "visual-item", ...mine, type: "social_post", channel: "instagram", language: "en", title: "Sunday poster", status: "in_review", current_version_id: "visual-v2" });
    const request = { ...mine, content_item_id: "visual-item", requested_by: IDS.user, due_at: null };
    await store.db.from("approvals").insert([
      { id: "visual-first", ...request, content_version_id: "visual-v1", status: "changes_requested", comment: "Use the new photo", reviewer_id: IDS.user, decided_at: "2026-11-20T10:00:00Z", created_at: "2026-11-20T09:00:00Z" },
      { id: "visual-second", ...request, content_version_id: "visual-v2", status: "pending", comment: null, reviewer_id: null, decided_at: null, created_at: new Date().toISOString() },
    ]);
    return json(200, { ok: true });
  }
  if (url.pathname === "/__files") {
    const file = (n: number, title: string, mime: string, alt: string | null, brand = IDS.brand) =>
      ({ id: `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`, workspace_id: IDS.workspace, brand_id: brand, kind: "image", status: "ready", title, alt_text: alt, mime_type: mime, width: 1080, height: 1350, storage_path: `fixture/${n}`, tags: [] });
    await store.db.from("media_assets").insert([file(1, "Shop front", "image/jpeg", "The shop front"), file(2, "Loaf close-up", "image/png", null), file(3, "Other brand photo", "image/jpeg", null, "another-brand"), file(4, "Menu board", "image/png", "Today's menu")]);
    blobs.set("fixture/4", transparentPng(40, 50));
    return json(200, { ok: true });
  }
  if (url.pathname === "/__posts") {
    const mine = { workspace_id: IDS.workspace, brand_id: IDS.brand };
    await store.db.from("content_items").insert({ id: "queued-item", ...mine, title: "Queued post", status: "approved" });
    await store.db.from("connected_accounts").insert({ id: "queued-account", ...mine, display_name: "Fixture Page", channel: "facebook", status: "active", enabled: true, min_role: "editor", settings: {} });
    const post = { ...mine, content_item_id: "queued-item", connected_account_id: "queued-account", enabled: true, revision: 0, attempts: 0, external_url: null };
    await store.db.from("schedules").insert([
      { ...post, id: "queued-next", status: "scheduled", publish_at: new Date(Date.now() + 2 * 86_400_000).toISOString(), last_error: null },
      { ...post, id: "queued-failed", status: "failed", publish_at: new Date(Date.now() - 86_400_000).toISOString(), last_error: { message: "The page refused the post." } },
    ]);
    return json(200, { ok: true });
  }
  if (url.pathname === "/__slots") {
    const mine = { workspace_id: IDS.workspace, brand_id: IDS.brand };
    await store.db.from("connected_accounts").insert({ id: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001", ...mine, display_name: "Fixture Slots", channel: "facebook", transport: "postiz", provider: "postiz:facebook", external_id: "slots", status: "active", enabled: true, min_role: "editor", settings: {}, posting_times: null });
    await store.db.from("content_versions").insert({ id: "cccccccc-cccc-4ccc-8ccc-000000000002", ...mine, content_item_id: "cccccccc-cccc-4ccc-8ccc-000000000001", version: 1, origin: "human", body: { format: 1, doc: { format: 1, blocks: [{ id: "b1", kind: "body", text: "Fresh bread from eight.", origin: "human" }] } }, media_asset_ids: [] });
    await store.db.from("content_items").insert({ id: "cccccccc-cccc-4ccc-8ccc-000000000001", ...mine, type: "social_post", channel: "facebook", language: "en", title: "Slot post", status: "draft", current_version_id: "cccccccc-cccc-4ccc-8ccc-000000000002" });
    return json(200, { ok: true });
  }
  if (url.pathname.startsWith("/__blob/") && req.method === "GET") {
    const bytes = blobs.get(decodeURIComponent(url.pathname.slice("/__blob/".length)));
    if (!bytes) return json(404, { error: "no such file" });
    // like Storage, answer a request for part of the file with that part: video players ask for one
    const part = /^bytes=(\d+)-(\d*)$/.exec(String(req.headers.range ?? ""));
    const from = part ? Number(part[1]) : 0, to = part?.[2] ? Math.min(Number(part[2]), bytes.length - 1) : bytes.length - 1;
    const head = { ...cors, "content-type": blobTypes.get(decodeURIComponent(url.pathname.slice("/__blob/".length))) ?? "application/octet-stream", "accept-ranges": "bytes", "content-length": String(to - from + 1) };
    res.writeHead(part ? 206 : 200, part ? { ...head, "content-range": `bytes ${from}-${to}/${bytes.length}` } : head);
    return void res.end(Buffer.from(bytes.subarray(from, to + 1)));
  }
  // where supabase-js sends a signed upload: a multipart form holding the file
  if (url.pathname.startsWith("/storage/v1/object/upload/sign/media/")) {
    const parts: Buffer[] = [];
    for await (const c of req) parts.push(c as Buffer);
    const form = await new Response(Buffer.concat(parts), { headers: { "content-type": String(req.headers["content-type"]) } }).formData();
    const sent = [...form.values()].find((v) => typeof v !== "string") as Blob;
    const key = decodeURIComponent(url.pathname.slice("/storage/v1/object/upload/sign/media/".length));
    blobs.set(key, new Uint8Array(await sent.arrayBuffer()));
    if (sent.type) blobTypes.set(key, sent.type);
    return json(200, { Key: `media/${key}` });
  }
  if (url.pathname === "/__problems") return json(200, problems.splice(0));
  if (url.pathname === "/auth/v1/token") return json(200, session());
  if (url.pathname === "/auth/v1/user") return req.headers.authorization?.endsWith(".fixture") ? json(200, user) : json(401, { message: "no session" });
  if (url.pathname === "/auth/v1/otp") return json(200, {});
  if (url.pathname === "/auth/v1/logout") { res.writeHead(204, cors); return void res.end(); }
  if (!url.pathname.startsWith("/v1/")) return json(404, { error: "not part of the fixture" });

  if (mode === "error") return json(500, { error: { code: "internal", message: "Fixture: the server is failing on purpose." } });
  if (mode === "slow") return void setTimeout(() => json(200, { data: [] }), 60_000).unref();

  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const out = await app.request(url.pathname + url.search, { method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined });
  if (out.status >= 400) problems.push({ method: req.method ?? "GET", path: url.pathname, status: out.status });
  const headers = { ...Object.fromEntries(out.headers), ...cors };
  res.writeHead(out.status, headers);
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`fixture stack on http://127.0.0.1:${PORT} for ${WEB}`));
