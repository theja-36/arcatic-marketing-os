import { describe, expect, it } from "vitest";
import { summariseAiUsage } from "../src/routes/billing.js";
import { fakeDb } from "./fake-db.js";

describe("operator AI cost summary", () => {
  it("totals by model and workspace and counts calls without a known price separately", async () => {
    const { db } = fakeDb({ ai_usage: [
      { workspace_id: "w1", model: "claude-opus-5-5", cost_usd_micros: 56_000 },
      { workspace_id: "w1", model: "claude-opus-5-5", cost_usd_micros: 184_000 },
      { workspace_id: "w2", model: "mystery", cost_usd_micros: null },
    ] });
    const s = await summariseAiUsage(db, "2026-11-01T00:00:00Z");
    expect(s).toMatchObject({ calls: 3, truncated: false });
    expect(s.byModel).toEqual([{ key: "claude-opus-5-5", calls: 2, costUsd: 0.24, unpriced: 0 }, { key: "mystery", calls: 1, costUsd: 0, unpriced: 1 }]);
    expect(s.byWorkspace[0]).toMatchObject({ key: "w1", costUsd: 0.24 });
  });
});
