import { describe, expect, it } from "vitest";
import { combineTracers, usageTracer, spendLimitsFromEnv, withSpendLimit } from "../src/ai-usage.js";
import { memDb } from "./mem-db.js";

const event = {
  name: "social_post", template: "social_post", workspaceId: "w1", jobId: "11111111-1111-4111-8111-111111111111", model: "claude-opus-5-5",
  input: { system: "secret brand facts", user: "write a post" }, usage: { inputTokens: 4000, outputTokens: 2000, cacheReadTokens: 0, cacheWriteTokens: 0 },
  startedAt: new Date(), endedAt: new Date(),
};

describe("AI usage record", () => {
  it("stores tokens and estimated cost, never the prompt", async () => {
    const m = memDb({ ai_usage: [] });
    await usageTracer(m.db).record(event);
    await usageTracer(m.db).record({ ...event, jobId: "not-a-uuid", error: "refusal:x" });
    expect(m.tables.ai_usage![0]).toMatchObject({ workspace_id: "w1", job_id: event.jobId, cost_usd_micros: 56_000, error: null });
    expect(m.tables.ai_usage![1]).toMatchObject({ job_id: null, error: "refusal:x" });
    expect(JSON.stringify(m.tables.ai_usage)).not.toContain("secret brand facts");
  });
  it("records nothing without usage, and one broken tracer doesn't stop another", async () => {
    const m = memDb({ ai_usage: [] });
    await usageTracer(m.db).record({ ...event, usage: undefined });
    expect(m.tables.ai_usage).toHaveLength(0);
    await combineTracers({ record: () => { throw new Error("down"); } }, null, usageTracer(m.db)).record(event);
    expect(m.tables.ai_usage).toHaveLength(1);
  });
});

describe("monthly AI spending limit", () => {
  const req = { model: "claude-opus-5-5", metadata: { workspaceId: "w1", template: "t" } } as never;
  const setup = (spend: (workspace: unknown) => unknown, limits: Parameters<typeof withSpendLimit>[2]) => {
    const asked: Array<Record<string, unknown>> = [];
    let calls = 0;
    const db = { rpc: async (_fn: string, args: Record<string, unknown>) => (asked.push(args), { data: spend(args.p_workspace), error: null }) } as never;
    const llm = withSpendLimit({ generateStructured: async () => (calls++, {} as never) }, db, limits, () => new Date("2026-11-26T10:00:00Z"));
    return { llm, asked, calls: () => calls };
  };

  it("lets calls through under the limits, counting from the start of the month", async () => {
    const s = setup(() => 4_999_999, { totalUsd: 5, workspaceUsd: 5 });
    await s.llm.generateStructured(req);
    expect(s.calls()).toBe(1);
    expect(s.asked).toEqual([{ p_since: "2026-11-01T00:00:00.000Z", p_workspace: null }, { p_since: "2026-11-01T00:00:00.000Z", p_workspace: "w1" }]);
  });
  it("sends nothing once a limit is reached, and does not ask to be retried", async () => {
    const total = setup(() => 5_000_000, { totalUsd: 5 });
    await expect(total.llm.generateStructured(req)).rejects.toMatchObject({ retryable: false, message: expect.stringMatching(/installation/) });
    const one = setup((w) => (w ? 2_000_000 : 0), { totalUsd: 50, workspaceUsd: 1 });
    await expect(one.llm.generateStructured(req)).rejects.toThrow(/this workspace/);
    const paused = setup(() => 0, { totalUsd: 0 });
    await expect(paused.llm.generateStructured(req)).rejects.toThrow(/limit/);
    expect(total.calls() + one.calls() + paused.calls()).toBe(0);
  });
  it("fails closed when spending can't be read or the model has no price", async () => {
    const unreadable = setup(() => null, { totalUsd: 5 });
    await expect(unreadable.llm.generateStructured(req)).rejects.toMatchObject({ retryable: true });
    const unknown = setup(() => 0, { totalUsd: 5 });
    await expect(unknown.llm.generateStructured({ ...(req as object), model: "mystery" } as never)).rejects.toThrow(/no price/);
    expect(unreadable.calls() + unknown.calls()).toBe(0);
  });
  it("is off when no limit is set, and rejects a bad value", async () => {
    const off = setup(() => 999_000_000, spendLimitsFromEnv({} as NodeJS.ProcessEnv));
    await off.llm.generateStructured(req);
    expect(off.calls()).toBe(1);
    expect(() => spendLimitsFromEnv({ AI_MONTHLY_SPEND_LIMIT_USD: "ten" } as unknown as NodeJS.ProcessEnv)).toThrow(/US dollars/);
  });
});
