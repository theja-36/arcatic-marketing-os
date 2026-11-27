import { describe, expect, it } from "vitest";
import { dueForReview, reviewReminderNotice } from "../src/index.js";

const topic = (plannedFor: string, contentStatus: string | null = "in_review") => ({ plannedFor, contentStatus });

describe("review window reminders", () => {
  // 10:00 on 30 Nov in India is 04:30 UTC; a 48-hour window starts 28 Nov 04:30 UTC
  const topics = [topic("2026-11-30"), topic("2026-11-30", null), topic("2026-11-30", "approved"), topic("2026-12-10")];

  it("starts when the window opens on the reader's clock and counts only unapproved posts", () => {
    expect(dueForReview(topics, 48, "Asia/Kolkata", new Date("2026-11-28T04:29:00Z"))).toEqual([]);
    expect(dueForReview(topics, 48, "Asia/Kolkata", new Date("2026-11-28T04:30:00Z"))).toEqual([{ plannedFor: "2026-11-30", unapproved: 2, unwritten: 1 }]);
    // the same moment is still too early for a reader in London
    expect(dueForReview(topics, 48, "Europe/London", new Date("2026-11-28T04:30:00Z"))).toEqual([]);
  });

  it("says nothing once the posting time has passed, or without a window", () => {
    expect(dueForReview(topics, 48, "Asia/Kolkata", new Date("2026-11-30T04:30:00Z"))).toEqual([]);
    expect(dueForReview(topics, 0, "Asia/Kolkata", new Date("2026-11-29T00:00:00Z"))).toEqual([]);
  });

  it("words the notice for one post and for several", () => {
    const f = { workspaceId: "w", brandId: "b", campaignId: "c", campaignName: "Monsoon", plannedFor: "2026-11-30" };
    expect(reviewReminderNotice({ ...f, unapproved: 1, unwritten: 0 }).body).toBe("1 post planned for 30 Nov isn't approved yet.");
    expect(reviewReminderNotice({ ...f, unapproved: 1, unwritten: 1 }).body).toBe("1 post planned for 30 Nov isn't approved yet. It hasn't been written yet.");
    expect(reviewReminderNotice({ ...f, unapproved: 3, unwritten: 1 }).body).toBe("3 posts planned for 30 Nov aren't approved yet. 1 of them hasn't been written yet.");
    expect(reviewReminderNotice({ ...f, unapproved: 2, unwritten: 2 })).toMatchObject({ body: "2 posts planned for 30 Nov aren't approved yet. None have been written yet.", link: "/w/w/b/b/campaigns/c", email: null });
  });
});
