import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { spendHolds } from "./spend-hold-fake.js";
import { z } from "zod";
import { encryptSecret } from "@arcatic/database";
import { createAiGateway, type GatewayHooks } from "../src/ai-gateway.js";
import { aiCreditCost, aiKeyAad, aiLimitsFromEnv, pickRoute, type RouteRow } from "../src/ai-settings.js";

const KEY = randomBytes(32).toString("base64");
const WS = "w1";
const JOB = "11111111-1111-4111-8111-111111111111";
const spec = (id: string) => ({ id, structured: true, reasoning: false, priceIn: id.endsWith(":free") ? 0 : 1, priceOut: id.endsWith(":free") ? 0 : 2 });
const route = (model: string, task = "drafting", workspace_id: string | null = null): RouteRow => ({ workspace_id, task: task as never, model, spec: spec(model) });
const req = { model: "openrouter:by-task", effort: "low" as const, system: "s", user: "u", schema: z.object({ title: z.string() }), maxTokens: 90_000, metadata: { workspaceId: WS, jobId: JOB, template: "social.post@1" } };
const reply = () => new Response(JSON.stringify({ model: "m", choices: [{ message: { content: '{"title":"ok"}' }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }));

interface Setup {
  env?: Record<string, string>;
  routes?: RouteRow[];
  connection?: unknown;
  claims?: unknown[];
  responses?: Array<() => Response>;
  spend?: number;
}
function setup(s: Setup = {}) {
  const claims = [...(s.claims ?? [])];
  const claimed: Array<Record<string, unknown>> = [];
  const waits: number[] = [];
  const messages: string[] = [];
  const query = (table: string) => {
    const filters: Record<string, unknown> = {};
    let isNull = false, single = false;
    const q: any = {
      select: () => q, gte: () => q, limit: () => q,
      eq: (k: string, v: unknown) => ((filters[k] = v), q),
      is: () => ((isNull = true), q),
      maybeSingle: () => ((single = true), q),
      then: (done: (r: unknown) => void) => {
        if (table === "workspace_ai_connections") return done(s.connection && "error" in (s.connection as object) ? { data: null, ...(s.connection as object) } : { data: s.connection ?? null, error: null });
        if (table === "ai_model_routes") return done({ data: (s.routes ?? [route("v/free:free")]).filter((r) => (isNull ? r.workspace_id === null : r.workspace_id === filters.workspace_id)), error: null });
        return done({ data: single ? null : [{ cost_usd_micros: s.spend ?? 0 }], error: null });
      },
    };
    return q;
  };
  const spend = spendHolds(() => s.spend ?? 0);
  const db = {
    from: query,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === "ai_claim_request") { claimed.push(args); return { data: claims.length ? claims.shift() : { ok: true }, error: null }; }
      const held = spend.rpc(fn, args);
      if (held) return held;
      return { data: s.spend ?? 0, error: null };
    },
  } as never;
  const responses = [...(s.responses ?? [reply])];
  const fetchImpl = vi.fn(async () => (responses.length > 1 ? responses.shift()! : responses[0]!)());
  const hooks: GatewayHooks = { waiting: async (_j, m) => { messages.push(m); }, sleep: async (ms) => { waits.push(ms); }, keepAlive: () => ({ stop: () => undefined }) };
  const fallback = { generateStructured: vi.fn(async () => ({ from: "fallback" }) as never) };
  const llm = createAiGateway({ db, env: { AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "sk-or-platform", ...s.env }, fallback, encryptionKey: KEY, hooks, fetchImpl: fetchImpl as unknown as typeof fetch });
  const call = (i = 0) => { const [, init] = fetchImpl.mock.calls[i] as unknown as [string, RequestInit]; return { auth: (init.headers as Record<string, string>).authorization, body: JSON.parse(init.body as string) }; };
  return { llm, fetchImpl, fallback, claimed, waits, messages, call };
}

describe("AI gateway", () => {
  it("picks the task's model, caps the answer length and counts the request before sending", async () => {
    const s = setup();
    await s.llm.generateStructured(req);
    expect(s.call().body).toMatchObject({ model: "v/free:free", max_tokens: 12_000 });
    expect(s.call().auth).toBe("Bearer sk-or-platform");
    expect(s.claimed).toEqual([{ p_bucket: "managed", p_per_minute: 20, p_per_day: 50, p_job: JOB, p_per_job: 8 }]);
  });

  it("sends the route's reasoning effort in place of the task's, and records it", async () => {
    const reasoning = { ...route("v/thinker:free"), spec: { ...spec("v/thinker:free"), reasoning: true, effort: "low" as const } };
    const s = setup({ routes: [reasoning] });
    const res = await s.llm.generateStructured({ ...req, effort: "high" });
    expect(s.call().body.reasoning).toEqual({ effort: "low" });
    expect(res.served).toMatchObject({ effort: "low" });
  });

  it("asks a free model once more when its answer is cut off, then stops", async () => {
    const long = () => new Response(JSON.stringify({ model: "m", choices: [{ message: { content: "{" }, finish_reason: "length" }], usage: { prompt_tokens: 1, completion_tokens: 12_000, cost: 0 } }));
    const once = setup({ responses: [long, reply] });
    await once.llm.generateStructured(req);
    expect(once.fetchImpl).toHaveBeenCalledTimes(2);
    expect(once.claimed).toHaveLength(2);
    const always = setup({ responses: [long] });
    await expect(always.llm.generateStructured(req)).rejects.toThrow(/cut off/);
    expect(always.fetchImpl).toHaveBeenCalledTimes(2);
    const paid = setup({ env: { AI_ALLOW_PAID: "true" }, routes: [route("v/paid")], responses: [long, reply] });
    await expect(paid.llm.generateStructured(req)).rejects.toThrow(/cut off/);
    expect(paid.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("passes other services straight through", async () => {
    const s = setup({ env: { AI_PROVIDER: "anthropic" } });
    await s.llm.generateStructured(req);
    expect(s.fallback.generateStructured).toHaveBeenCalled();
    expect(s.fetchImpl).not.toHaveBeenCalled();
  });

  it("uses the workspace's own key when it is connected, even where the server has none", async () => {
    const connection = { key_ciphertext: encryptSecret("sk-or-theirs", aiKeyAad(WS), KEY) };
    const s = setup({ env: { AI_PROVIDER: "anthropic" }, connection, routes: [route("v/free:free"), route("v/own:free", "drafting", WS)] });
    await s.llm.generateStructured(req);
    expect(s.call()).toMatchObject({ auth: "Bearer sk-or-theirs", body: { model: "v/own:free" } });
    expect(s.claimed[0]).toMatchObject({ p_bucket: `ws:${WS}` });
  });

  it("never falls back to the server's account when a connection can't be read", async () => {
    const s = setup({ connection: { error: { message: "down", code: "08006" } } });
    await expect(s.llm.generateStructured(req)).rejects.toThrow(/couldn't be read/);
    const bad = setup({ connection: { key_ciphertext: "v1.x.y.z" } });
    await expect(bad.llm.generateStructured(req)).rejects.toMatchObject({ code: "not_configured" });
    expect(s.fetchImpl).not.toHaveBeenCalled();
    expect(bad.fetchImpl).not.toHaveBeenCalled();
  });

  it("sends nothing without a chosen model, when too long, or for a paid model while paid calls are off", async () => {
    const none = setup({ routes: [] });
    await expect(none.llm.generateStructured(req)).rejects.toThrow(/No model is chosen for “Drafting”/);
    const long = setup({ env: { AI_MAX_INPUT_TOKENS: "10" } });
    await expect(long.llm.generateStructured({ ...req, user: "అ".repeat(100) })).rejects.toMatchObject({ code: "validation_failed" });
    const paid = setup({ routes: [route("v/paid")] });
    await expect(paid.llm.generateStructured(req)).rejects.toThrow(/switched off/);
    expect(none.claimed.length + long.claimed.length + paid.claimed.length).toBe(0);
  });

  it("says when the chosen model can't read the picture, without sending it", async () => {
    const s = setup({ routes: [{ ...route("v/free:free"), spec: { ...spec("v/free:free"), vision: false } }] });
    await expect(s.llm.generateStructured({ ...req, images: [{ mediaType: "image/png", data: "AAAA" }] })).rejects.toThrow(/can't read pictures/);
    expect(s.fetchImpl).not.toHaveBeenCalled();
    await expect(s.llm.generateStructured(req)).resolves.toMatchObject({ output: { title: "ok" } });
  });

  it("holds a paid call to the run and daily spending limits", async () => {
    const run = setup({ routes: [route("v/paid")], env: { AI_ALLOW_PAID: "true", AI_RUN_SPEND_LIMIT_USD: "0.001" } });
    await expect(run.llm.generateStructured(req)).rejects.toThrow(/one run/);
    const day = setup({ routes: [route("v/paid")], env: { AI_ALLOW_PAID: "true" }, spend: 499_999 });
    await expect(day.llm.generateStructured({ ...req, metadata: { workspaceId: WS, template: "t" } })).rejects.toThrow(/Today's AI spending limit/);
    expect(run.fetchImpl).not.toHaveBeenCalled();
    expect(day.fetchImpl).not.toHaveBeenCalled();
  });

  it("queues for the per-minute limit and says why", async () => {
    const s = setup({ claims: [{ ok: false, reason: "minute", wait_ms: 4000 }] });
    await s.llm.generateStructured(req);
    expect(s.waits).toEqual([4000]);
    expect(s.messages[0]).toBe("Waiting for the limit of 20 requests a minute (about 4 s)");
  });

  it("stops at the daily and per-run limits without retrying", async () => {
    const day = setup({ claims: [{ ok: false, reason: "day" }] });
    await expect(day.llm.generateStructured(req)).rejects.toMatchObject({ code: "rate_limited", retryable: false, message: expect.stringMatching(/00:00 UTC/) });
    const job = setup({ claims: [{ ok: false, reason: "job" }] });
    await expect(job.llm.generateStructured(req)).rejects.toThrow(/limit of 8 model requests/);
    expect(day.fetchImpl).not.toHaveBeenCalled();
  });

  it("backs off after a 429, counting each attempt, then gives up plainly", async () => {
    const busy = () => new Response("{}", { status: 429, headers: { "retry-after": "2" } });
    const once = setup({ responses: [busy, reply] });
    await once.llm.generateStructured(req);
    expect(once.waits).toEqual([2000]);
    expect(once.claimed).toHaveLength(2);
    const always = setup({ responses: [() => new Response("{}", { status: 429 })] });
    await expect(always.llm.generateStructured(req)).rejects.toMatchObject({ code: "rate_limited", retryable: false, message: expect.stringMatching(/Try again/) });
    expect(always.waits).toEqual([5000, 10_000, 20_000]);
    const long = setup({ responses: [() => new Response("{}", { status: 429, headers: { "retry-after": "3600" } })] });
    await expect(long.llm.generateStructured(req)).rejects.toThrow(/60 minute/);
    expect(long.waits).toEqual([]);
  });
});

describe("AI settings", () => {
  it("is free-only and private-providers-only unless told otherwise", () => {
    expect(aiLimitsFromEnv({})).toMatchObject({ allowPaid: false, dataCollection: "deny", perMinute: 20, perDay: 50 });
    expect(() => aiLimitsFromEnv({ AI_DAILY_REQUEST_LIMIT: "-1" })).toThrow(/AI_DAILY_REQUEST_LIMIT/);
  });

  it("lets a workspace override only with free models on Arcatic's account", () => {
    const rows = [route("a/installation:free"), route("a/paid", "drafting", WS)];
    expect(pickRoute(rows, WS, "drafting", "managed", {})!.spec.id).toBe("a/installation:free");
    expect(pickRoute(rows, WS, "drafting", "byo", {})!.spec.id).toBe("a/paid");
    expect(pickRoute([], WS, "drafting", "managed", { OPENROUTER_MODEL: "e/m:free" })).toMatchObject({ source: "environment", spec: { priceIn: 0 } });
    expect(pickRoute([], WS, "drafting", "managed", {})).toBeNull();
  });

  it("charges only the platform fee on the workspace's own account", async () => {
    const db = (row: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }) as never;
    const cost = { estimate: 8, max: 12 };
    expect((await aiCreditCost(db(null), WS, cost, {})).cost).toEqual(cost);
    expect((await aiCreditCost(db({ key_ciphertext: "x" }), WS, cost, {})).cost).toEqual({ estimate: 0, max: 0 });
    expect((await aiCreditCost(db({ key_ciphertext: "x" }), WS, cost, { AI_BYO_PLATFORM_FEE_PERCENT: "25" })).cost).toEqual({ estimate: 2, max: 3 });
  });
});
