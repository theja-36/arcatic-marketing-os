import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decryptSecret, encryptSecret } from "@arcatic/database";
import { aiKeyAad } from "@arcatic/jobs/ai-settings";
import { buildApp } from "../src/app.js";
import type { ProviderFlags } from "../src/providers.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "22222222-2222-4222-8222-222222222222";
const KEY = randomBytes(32).toString("base64");
const noAi = { ai: false } as ProviderFlags;

function setup(o: { role?: Membership["role"]; apiKey?: boolean; tables?: Record<string, unknown[]>; fetchImpl?: typeof fetch; providers?: ProviderFlags } = {}) {
  const svc = fakeDb(o.tables ?? {}, { reserve_credits: { id: "res1", status: "held" } }, { generation_jobs: [] });
  const user = fakeDb(o.tables ?? {});
  const started: unknown[] = [];
  const deps: ApiDeps = {
    corsOrigins: [], encryptionKey: KEY, appUrl: "http://localhost:3000", fetchImpl: o.fetchImpl, providers: o.providers,
    jobs: (async () => ({ generateContent: async (a: unknown) => { started.push(a); } })) as never,
    verifyJwt: async () => ({ sub: "u1" }), resolveMembership: async () => ({ role: o.role ?? "owner", brandRestricted: false }),
    resolveApiKey: async () => (o.apiKey ? { kind: "api_key", keyId: "k", workspaceId: WS, role: o.role ?? "owner", scopes: [] } : null),
    userDb: () => user.db, serviceDb: () => svc.db,
  };
  const app = buildApp(deps);
  const send = (method: string, path: string, body?: unknown) => app.request(`/v1/workspaces/${WS}${path}`, {
    method, headers: { authorization: o.apiKey ? "Bearer ak_live_x" : "Bearer t", "content-type": "application/json", "idempotency-key": randomUUID() },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { send, svc, started };
}
const connected = { workspace_ai_connections: [{ workspace_id: WS, key_ciphertext: encryptSecret("sk-or-theirs", aiKeyAad(WS), KEY), key_label: "mine", connected_at: "2026-11-27T00:00:00Z" }] };

afterEach(() => vi.unstubAllEnvs());

describe("Settings → AI", () => {
  it("says plainly when nothing is connected", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("AI_PROVIDER", "");
    const body = await (await setup({ providers: noAi }).send("GET", "/ai")).json();
    expect(body).toMatchObject({ mode: null, via: null, connection: null });
  });

  it("shows the workspace's own account and never its key", async () => {
    const res = await setup({ tables: connected, providers: noAi, role: "viewer" }).send("GET", "/ai");
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ mode: "byo", via: "your OpenRouter account", routed: true, feePercent: 0 });
    expect(text).not.toMatch(/sk-or-theirs|key_ciphertext|v1\./);
  });

  it("starts a PKCE sign-in for an owner only, never for an API key", async () => {
    const s = setup();
    const url = new URL((await (await s.send("POST", "/ai/openrouter/connect")).json()).url);
    expect(url.host).toBe("openrouter.ai");
    expect(url.searchParams.get("callback_url")).toBe(`http://localhost:3000/w/${WS}/settings/ai`);
    const saved = s.svc.ops.find((o) => o.table === "ephemeral_secrets" && o.op === "insert")!.payload as { ciphertext: string; id: string };
    const stored = JSON.parse(decryptSecret(saved.ciphertext, `ai-pkce:${WS}`, KEY));
    expect(url.searchParams.get("state")).toBe(stored.state);
    expect(url.toString()).not.toContain(stored.verifier);
    expect((await setup({ role: "editor" }).send("POST", "/ai/openrouter/connect")).status).toBe(403);
    expect((await setup({ apiKey: true }).send("POST", "/ai/openrouter/connect")).status).toBe(403);
  });

  it("exchanges the code once, checks the key, and stores it encrypted", async () => {
    const id = randomUUID();
    const state = `${id}.abcdefghijklmnop`;
    const row = { id, workspace_id: WS, purpose: "openrouter_pkce:u1", ciphertext: encryptSecret(JSON.stringify({ verifier: "ver", state }), `ai-pkce:${WS}`, KEY), expires_at: "2099-01-01T00:00:00Z" };
    const fetchImpl = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).endsWith("/auth/keys") ? { key: "sk-or-v1-new" } : { data: { label: "sk-or-v1-abc...xyz", limit: null } })));
    const s = setup({ tables: { ephemeral_secrets: [row] }, fetchImpl: fetchImpl as unknown as typeof fetch });
    const res = await s.send("POST", "/ai/openrouter/complete", { code: "code-123", state });
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("sk-or-");
    const save = s.svc.ops.find((o) => o.table === "workspace_ai_connections" && o.op === "upsert")!.payload as { key_ciphertext: string; key_label: string | null };
    expect(decryptSecret(save.key_ciphertext, aiKeyAad(WS), KEY)).toBe("sk-or-v1-new");
    expect(save.key_label).toBeNull();   // a label that quotes the key is not kept
    expect(s.svc.ops.find((o) => o.table === "ephemeral_secrets" && o.op === "delete")).toBeTruthy();
    expect(JSON.stringify(s.svc.ops.filter((o) => o.table === "audit_logs"))).not.toContain("sk-or-");

    const wrong = setup({ tables: { ephemeral_secrets: [row] }, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect((await wrong.send("POST", "/ai/openrouter/complete", { code: "code-123", state: `${id}.zzzzzzzzzzzzzzzz` })).status).toBe(422);
    expect(wrong.svc.ops.some((o) => o.table === "workspace_ai_connections" && o.op === "upsert")).toBe(false);
  });

  it("disconnects and records it", async () => {
    const s = setup({ tables: connected });
    expect((await s.send("DELETE", "/ai/openrouter")).status).toBe(200);
    expect(s.svc.ops.some((o) => o.table === "workspace_ai_connections" && o.op === "delete")).toBe(true);
    expect(s.svc.ops.find((o) => o.table === "audit_logs")!.payload).toMatchObject({ action: "ai.disconnected", actor_id: "u1" });
  });

  it("offers and saves only free models while paid calls are off", async () => {
    vi.stubEnv("AI_ALLOW_PAID", "");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: ["v/a:free", "v/b"].map((id) => ({ id, pricing: { prompt: id.endsWith(":free") ? "0" : "0.000001", completion: "0" }, supported_parameters: ["response_format"], architecture: { output_modalities: ["text"] } })) })));
    const s = setup({ tables: connected, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect((await (await s.send("GET", "/ai/models")).json()).data.map((m: { id: string }) => m.id)).toEqual(["v/a:free"]);
    expect((await s.send("PUT", "/ai/routes", { task: "drafting", model: "v/b" })).status).toBe(422);
    expect((await s.send("PUT", "/ai/routes", { task: "drafting", model: "v/a:free" })).status).toBe(200);
    expect(s.svc.ops.find((o) => o.table === "ai_model_routes" && o.op === "upsert")!.payload).toMatchObject({ workspace_id: WS, task: "drafting", model: "v/a:free", spec: { id: "v/a:free", structured: false } });
    expect((await s.send("PUT", "/ai/routes", { task: "embeddings", model: "v/a:free" })).status).toBe(422);
  });
});

describe("paid work and the workspace's own AI account", () => {
  const generate = { brandId: BRAND, templateKey: "social.post@1", input: { topic: "x", channel: "linkedin" } };

  it("holds credits on Arcatic's AI and notes the request", async () => {
    const s = setup();
    expect((await s.send("POST", "/generations", generate)).status).toBe(202);
    expect(s.svc.ops.some((o) => o.table === "reserve_credits")).toBe(true);
    expect(s.svc.ops.find((o) => o.table === "audit_logs")!.payload).toMatchObject({ action: "ai.requested", after: { kind: "generate.social_post", mode: "managed" } });
  });

  it("holds nothing when the workspace pays its model service itself, even with no AI on the server", async () => {
    vi.stubEnv("AI_BYO_PLATFORM_FEE_PERCENT", "");
    const s = setup({ tables: connected, providers: noAi });
    const res = await s.send("POST", "/generations", generate);
    expect(res.status).toBe(202);
    expect((await res.json()).credits).toBeNull();
    expect(s.svc.ops.some((o) => o.table === "reserve_credits")).toBe(false);
    expect(s.started[0]).toMatchObject({ chargeCredits: 0, reservationId: undefined });
  });

  it("is refused with no AI at all", async () => {
    const res = await setup({ providers: noAi }).send("POST", "/generations", generate);
    expect(res.status).toBe(503);
  });
});
