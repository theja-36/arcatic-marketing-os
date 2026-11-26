import { describe, expect, it } from "vitest";
import { queueHealth } from "../src/queue-health.js";
import { fakeDb } from "./fake-db.js";

describe("queue health", () => {
  it("is healthy when nothing is waiting or failed", async () => {
    const { db } = fakeDb();
    expect(await queueHealth(db)).toMatchObject({ healthy: true, alerts: [], stuck: [], failed: [], publishFailed: [], overdueDeletions: [] });
  });
  it("lists failures with codes only, and says what to look at", async () => {
    const { db } = fakeDb({
      publishing_jobs: [{ id: "p1", workspace_id: "w1", provider: "linkedin", status: "failed", updated_at: "x", attempts: 3, error: { code: "auth_expired", message: "secret detail about the post" } }],
      deletion_requests: [{ id: "d1", workspace_id: "w2", purge_after: "x", last_error: "A paid plan is still active; cancel it first." }],
    });
    const h = await queueHealth(db);
    expect(h.healthy).toBe(false);
    expect(h.alerts).toHaveLength(2);
    expect(h.publishFailed[0]).toMatchObject({ errorCode: "auth_expired", attempts: 3 });
    expect(JSON.stringify(h)).not.toContain("secret detail");
  });
});
