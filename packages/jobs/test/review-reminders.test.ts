import { describe, expect, it } from "vitest";
import { createServiceActivities } from "../src/service-activities.js";
import type { Notifier } from "../src/notifier.js";
import { memDb } from "./mem-db.js";

const NOW = new Date("2026-11-28T12:00:00Z");   // inside the window for a reader in India and for one in UTC
const campaign = (id: string, over: Record<string, unknown> = {}) => ({ id, workspace_id: "w1", brand_id: "b1", name: `Campaign ${id}`, status: "active", review_window_hours: 48, ...over });
const topic = (campaign_id: string, content_item_id: string | null, over: Record<string, unknown> = {}) => ({ campaign_id, planned_for: "2026-11-30", content_item_id, status: "approved", ...over });

describe("review window reminders", () => {
  it("tells only people who can approve, only about live campaigns with unapproved posts", async () => {
    const m = memDb({
      brands: [{ id: "b1", deleted_at: null }, { id: "gone", deleted_at: "2026-11-01T00:00:00Z" }],
      campaigns: [campaign("c1"), campaign("paused", { status: "paused" }), campaign("deleted", { brand_id: "gone" }), campaign("done"), campaign("nowindow", { review_window_hours: 0 })],
      campaign_topics: [topic("c1", "i1"), topic("c1", null), topic("c1", null, { status: "dropped" }), topic("paused", null), topic("deleted", null), topic("done", "i2"), topic("nowindow", null)],
      content_items: [{ id: "i1", status: "in_review" }, { id: "i2", status: "approved" }],
      workspace_members: [
        { workspace_id: "w1", user_id: "owner", role: "owner", status: "active" }, { workspace_id: "w1", user_id: "rev", role: "reviewer", status: "active" },
        { workspace_id: "w1", user_id: "writer", role: "contributor", status: "active" }, { workspace_id: "w1", user_id: "left", role: "admin", status: "removed" },
        { workspace_id: "w2", user_id: "other", role: "owner", status: "active" },
      ],
      users: [{ id: "owner", timezone: "Asia/Kolkata" }, { id: "rev", timezone: "not/a-zone" }],
    });
    const sent: Array<{ to: { userId: string }; notice: { body: string; title: string }; dedupeKey?: string }> = [];
    const notifier = { send: async (items: typeof sent) => { sent.push(...items); return items.map(() => ({})); } } as unknown as Notifier;

    const r = await createServiceActivities({ db: m.db, now: () => NOW, notifier }).reviewReminders();

    expect(r).toEqual({ reminded: 2 });
    expect(sent.map((s) => [s.to.userId, s.dedupeKey])).toEqual([["owner", "review_window:c1:2026-11-30"], ["rev", "review_window:c1:2026-11-30"]]);
    expect(sent[0]!.notice).toMatchObject({ title: "Review window started: Campaign c1", body: "2 posts planned for 30 Nov aren't approved yet. 1 of them hasn't been written yet." });
  });
});
