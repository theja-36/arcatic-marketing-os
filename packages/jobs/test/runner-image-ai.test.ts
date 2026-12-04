import { compileBrandContext, emptyKit } from "@arcatic/core";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { spendHolds } from "./spend-hold-fake.js";

const activity = vi.hoisted(() => ({ attempt: 1 }));
vi.mock("@temporalio/activity", () => ({
  ApplicationFailure: { create: (f: { type: string; message: string; nonRetryable: boolean }) => Object.assign(new Error(f.message), f) },
  Context: { current: () => ({ info: { attempt: activity.attempt }, heartbeat: () => undefined, cancelled: new Promise(() => undefined), cancellationSignal: new AbortController().signal }) },
}));
const { createImageActivities, imageAssetId } = await import("../src/image-activity.js");
const { createStrategyActivities } = await import("../src/strategy-activities.js");
const { createAiGateway } = await import("../src/ai-gateway.js");
const { memDb } = await import("./mem-db.js");

const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));

// ---------------------------------------------------------------- images
describe("image generation retries", () => {
  const input = { jobId: "00000000-0000-4000-8000-000000000001", workspaceId: "w1", brandId: "b1", contentType: "image" as const, prompt: "idli on a leaf", preset: "instagram-square", count: 2, modelKey: "m", chargeCredits: 1 };
  async function setup(provider: "other" | "comfyui") {
    const ctx = await compileBrandContext(emptyKit("b1", "Annapurna"));
    return memDb({
      brands: [{ id: "b1", workspace_id: "w1", active_kit_version_id: "kv1" }],
      brand_contexts: [{ kit_version_id: "kv1", workspace_id: "w1", context: ctx }],
      ai_models: [{ key: "m", provider, kind: "image", checkpoint: "ckpt", enabled: true, commercial_use: true, license: "terms", default_params: {} }],
    });
  }

  it("never asks a billed image service twice: a retry keeps what the first attempt stored", async () => {
    const { db, tables, storage } = await setup("other");
    const generate = vi.fn(async () => [PNG, PNG]);
    let uploads = 0;
    const upload = db.storage.from;
    db.storage.from = () => ({ ...upload(), upload: async (p: string, b: Uint8Array) => (++uploads === 2 ? { data: null, error: { message: "disk full" } } : (storage.set(p, b), { data: { path: p }, error: null })) });
    const acts = createImageActivities({ db, comfy: null, imageApi: { generate } as never });
    activity.attempt = 1;
    await expect(acts.generateImage(input)).rejects.toMatchObject({ nonRetryable: false });
    activity.attempt = 2;
    const r = await acts.generateImage(input);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(r.assetIds).toEqual([imageAssetId(input.jobId, 0)]);
    expect(tables.media_assets).toHaveLength(1);
    expect(tables.content_versions).toHaveLength(1);
  });

  it("stops instead of asking again when the first attempt asked and stored nothing", async () => {
    const { db, tables } = await setup("other");
    tables.job_events = [{ id: 1, job_id: input.jobId, workspace_id: "w1", type: "log", message: "Asked the image service" }];
    const generate = vi.fn(async () => [PNG]);
    activity.attempt = 2;
    await expect(createImageActivities({ db, comfy: null, imageApi: { generate } as never }).generateImage(input)).rejects.toMatchObject({ nonRetryable: true });
    expect(generate).not.toHaveBeenCalled();
    activity.attempt = 1;
  });

  it("a retry asks the service when the first attempt failed before asking", async () => {
    const { db, tables } = await setup("other");
    tables.job_events = [];
    const generate = vi.fn(async () => [PNG]);
    activity.attempt = 2;
    const r = await createImageActivities({ db, comfy: null, imageApi: { generate } as never }).generateImage(input);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(r.assetIds).toEqual([imageAssetId(input.jobId, 0)]);
    expect(tables.job_events!.filter((e) => e.message === "Asked the image service")).toHaveLength(1);
    activity.attempt = 1;
  });

  it("a ComfyUI retry reuses the job's assets instead of adding a second set", async () => {
    const { db, tables, storage } = await setup("comfyui");
    const images = [0, 1].map((i) => ({ filename: `f${i}.png`, subfolder: "", type: "output" }));
    const comfy = { job: async () => ({ status: "completed", outputs: { "9": { images } } }), view: async () => ({ bytes: PNG, contentType: "image/png" }) };
    let uploads = 0;
    const upload = db.storage.from;
    db.storage.from = () => ({ ...upload(), upload: async (p: string, b: Uint8Array) => (++uploads === 2 ? { data: null, error: { message: "disk full" } } : (storage.set(p, b), { data: { path: p }, error: null })) });
    const acts = createImageActivities({ db, comfy: comfy as never });
    await expect(acts.generateImage(input)).rejects.toMatchObject({ nonRetryable: false });
    const r = await acts.generateImage(input);
    expect(r.assetIds).toEqual([imageAssetId(input.jobId, 0), imageAssetId(input.jobId, 1)]);
    expect(tables.media_assets!.map((a) => a.id)).toEqual(r.assetIds);
  });
});

// ---------------------------------------------------------------- campaign runner
describe("campaign runner", () => {
  const RUN = { workspaceId: "w1", brandId: "b1", campaignId: "c1" };
  const camp = { id: "c1", workspace_id: "w1", status: "active", starts_on: null, ends_on: null, generation_schedule: { mode: "scheduled", leadDays: 0, maxPerDay: 1 }, review_window_hours: 0, goal: null, brief: {}, reference_source_ids: [], reference_media_ids: [] };
  const topic = { id: "t1", campaign_id: "c1", title: "Dosa day", angle: null, channel: "instagram", content_type: "social_post", cta: null, notes: null, status: "approved", planned_for: "2026-12-10", generation_count: 0, generation_job_id: null, content_item_id: null };
  const acts = (db: unknown, at: string) => createStrategyActivities({ db: db as never, llm: {} as never, embedder: null, now: () => new Date(at) });

  it("counts the day and the daily budget in IST, not UTC", async () => {
    // 02:00 IST on the 10th; a draft made at 15:30 IST on the 9th belongs to yesterday
    const { db } = memDb({ campaigns: [camp], campaign_topics: [topic], generation_jobs: [{ id: "j0", workspace_id: "w1", created_at: "2026-12-09T10:00:00.000Z" }] });
    expect((await acts(db, "2026-12-09T20:30:00Z").runnerTick(RUN)).due).toEqual(["t1"]);
    // one made at 00:30 IST on the 10th uses today's budget
    const { db: db2 } = memDb({ campaigns: [camp], campaign_topics: [topic], generation_jobs: [{ id: "j1", workspace_id: "w1", created_at: "2026-12-09T19:00:00.000Z" }] });
    expect((await acts(db2, "2026-12-09T20:30:00Z").runnerTick(RUN)).due).toEqual([]);
  });

  it("doesn't reserve credits for a workspace whose plan can't spend", async () => {
    const reserve = vi.fn(() => ({ id: "res1" }));
    const ended = { workspace_id: "w1", plan_key: "trial", status: "trialing", current_period_start: "2026-11-01T00:00:00Z", current_period_end: "2026-12-01T00:00:00Z", cancel_at_period_end: false, pending_plan_key: null, past_due_since: null };
    const { db, tables } = memDb({ campaigns: [camp], campaign_topics: [topic], brands: [{ id: "b1", languages: ["en"] }], subscriptions: [ended] }, { reserve_credits: reserve });
    expect(await acts(db, "2026-12-04T06:00:00Z").reserveTopicGeneration(RUN, "t1")).toBeNull();
    expect(reserve).not.toHaveBeenCalled();
    expect(tables.campaign_topics![0]).toMatchObject({ status: "blocked", status_note: expect.stringMatching(/trial has ended.*resume the campaign/) });
    expect(tables.generation_jobs ?? []).toHaveLength(0);

    const { db: ok } = memDb({ campaigns: [camp], campaign_topics: [{ ...topic }], brands: [{ id: "b1", languages: ["en"] }], subscriptions: [{ ...ended, status: "active", current_period_end: "2099-01-01T00:00:00Z" }] }, { reserve_credits: reserve });
    expect(await acts(ok, "2026-12-04T06:00:00Z").reserveTopicGeneration(RUN, "t1")).not.toBeNull();
    expect(reserve).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------- spending limits
describe("AI gateway spending limits under concurrency", () => {
  const JOB = "11111111-1111-4111-8111-111111111111";
  const req = { model: "openrouter:by-task", effort: "low" as const, system: "s", user: "u", schema: z.object({ title: z.string() }), maxTokens: 10_000, metadata: { workspaceId: "w1", jobId: JOB, template: "social.post@1" } };
  function setup(env: Record<string, string>) {
    const route = { workspace_id: null, task: "drafting", model: "v/paid", spec: { id: "v/paid", structured: true, reasoning: false, priceIn: 1, priceOut: 2 } };
    const q = (table: string) => {
      const b: any = {
        select: () => b, gte: () => b, limit: () => b, eq: () => b, is: () => b, maybeSingle: () => b,
        then: (done: (r: unknown) => void) => done(table === "ai_model_routes" ? { data: [route], error: null } : table === "workspace_ai_connections" ? { data: null, error: null } : { data: [], error: null }),
      };
      return b;
    };
    const spend = spendHolds();
    const db = { from: q, rpc: async (fn: string, a: Record<string, unknown>) => spend.rpc(fn, a) ?? { data: fn === "ai_claim_request" ? { ok: true } : 0, error: null } } as never;
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const fetchImpl = vi.fn(async () => {
      await gate;
      return new Response(JSON.stringify({ model: "m", choices: [{ message: { content: '{"title":"ok"}' }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }));
    });
    const llm = createAiGateway({
      db, env: { AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "sk-or-platform", AI_ALLOW_PAID: "true", ...env }, fallback: {} as never,
      hooks: { waiting: async () => undefined, sleep: async () => undefined, keepAlive: () => ({ stop: () => undefined }) }, fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    return { llm, fetchImpl, open };
  }

  it("counts calls still waiting for their reply against the run limit", async () => {
    // each call may cost about $0.024 (12,000 tokens out at 2 micro-dollars); the run may spend $0.03
    const s = setup({ AI_RUN_SPEND_LIMIT_USD: "0.03" });
    const first = s.llm.generateStructured(req);
    await expect(s.llm.generateStructured(req)).rejects.toThrow(/one run/);
    s.open();
    await first;
    // once the first has answered (and its cost is recorded) the hold is gone
    await expect(s.llm.generateStructured(req)).resolves.toMatchObject({ output: { title: "ok" } });
    expect(s.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("counts calls still waiting for their reply against the daily limit", async () => {
    const s = setup({ AI_DAILY_SPEND_LIMIT_USD: "0.03" });
    const other = { ...req, metadata: { workspaceId: "w1", template: "social.post@1" } };
    const first = s.llm.generateStructured(other);
    await expect(s.llm.generateStructured(other)).rejects.toThrow(/Today's AI spending limit/);
    s.open();
    await first;
    expect(s.fetchImpl).toHaveBeenCalledTimes(1);
  });
});
