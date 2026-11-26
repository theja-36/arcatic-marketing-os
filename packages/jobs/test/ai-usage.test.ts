import { describe, expect, it } from "vitest";
import { combineTracers, usageTracer } from "../src/ai-usage.js";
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
