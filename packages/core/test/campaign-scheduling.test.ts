import { describe, expect, it } from "vitest";
import { generationLeadDays, planCampaignSchedule, postTime, reviewDueAt, type SchedulingAccount, type SchedulingItem, type SchedulingTopic } from "../src/index.js";

const now = postTime("2026-12-01", "08:00");
const topic = (id: string, over: Partial<SchedulingTopic> = {}): SchedulingTopic => ({ id, title: id, channel: "linkedin", planned_for: "2026-12-10", status: "approved", content_item_id: `c-${id}`, ...over });
const item = (id: string, status = "approved", type = "social_post"): SchedulingItem => ({ id: `c-${id}`, type, status });
const account = (id: string, channel = "linkedin", over: Partial<SchedulingAccount> = {}): SchedulingAccount => ({ id, channel, enabled: true, status: "active", ...over });
const plan = (topics: SchedulingTopic[], items: SchedulingItem[], over: Partial<Parameters<typeof planCampaignSchedule>[0]> = {}) =>
  planCampaignSchedule({ topics, items, accounts: [account("a1")], schedules: [], time: "10:00", reviewWindowHours: 24, now, ...over });
const why = (rows: ReturnType<typeof plan>) => Object.fromEntries(rows.map((r) => [r.topicId, r.skipped ?? "send"]));

describe("scheduling a campaign", () => {
  it("schedules approved drafts on their day at the chosen time, in date order", () => {
    const rows = plan([topic("later", { planned_for: "2026-12-12" }), topic("sooner")], [item("later"), item("sooner")]);
    expect(rows.map((r) => r.topicId)).toEqual(["sooner", "later"]);
    expect(rows[0]!.send).toEqual({ contentId: "c-sooner", accountId: "a1", publishAt: postTime("2026-12-10", "10:00").toISOString(), approveBy: null });
  });

  it("says why each other post is left out, and ignores dropped topics", () => {
    const rows = plan(
      [topic("nodraft", { content_item_id: null }), topic("draft"), topic("live"), topic("queued"), topic("past", { planned_for: "2026-11-30" }),
        topic("nodate", { planned_for: null }), topic("elsewhere", { channel: "instagram" }), topic("wrongkind", { channel: "linkedin" }), topic("gone", { status: "dropped" })],
      [item("draft", "draft"), item("live", "published"), item("queued"), item("past"), item("nodate"), item("elsewhere"), item("wrongkind", "approved", "blog"), item("gone")],
      { schedules: [{ content_item_id: "c-queued", status: "scheduled" }] },
    );
    expect(why(rows)).toEqual({
      nodraft: "No draft yet.", draft: "Send it for approval first.", live: "Already published.", queued: "Already scheduled.", past: "Its date and time have passed.",
      nodate: "No date.", elsewhere: "No account connected for instagram.", wrongkind: "linkedin can't publish this kind of content.",
    });
  });

  it("lets a cancelled or failed schedule be done again", () => {
    expect(why(plan([topic("a")], [item("a")], { schedules: [{ content_item_id: "c-a", status: "cancelled" }, { content_item_id: "c-a", status: "failed" }] }))).toEqual({ a: "send" });
  });

  it("schedules a draft still in review only while its review window is open", () => {
    const rows = plan([topic("open"), topic("closed", { planned_for: "2026-12-02" })], [item("open", "in_review"), item("closed", "in_review")], { reviewWindowHours: 48 });
    const by = Object.fromEntries(rows.map((r) => [r.topicId, r]));
    expect(by.open!.send!.approveBy).toBe(reviewDueAt(postTime("2026-12-10", "10:00"), 48).toISOString());
    expect(by.closed!.skipped).toMatch(/48-hour review window has started/);
  });

  it("uses the picked account, skipping ones that are off or need reconnecting", () => {
    const accounts = [account("off", "linkedin", { enabled: false }), account("stale", "linkedin", { status: "needs_reauth" }), account("a1"), account("a2")];
    expect(plan([topic("a")], [item("a")], { accounts })[0]!.send!.accountId).toBe("a1");
    expect(plan([topic("a")], [item("a")], { accounts, chosen: { linkedin: "a2" } })[0]!.send!.accountId).toBe("a2");
    expect(plan([topic("a")], [item("a")], { accounts, chosen: { linkedin: "off" } })[0]!.send!.accountId).toBe("a1");
  });

  it("sends a blog topic to WordPress", () => {
    expect(why(plan([topic("b", { channel: "blog" })], [item("b", "approved", "blog")], { accounts: [account("wp", "wordpress")] }))).toEqual({ b: "send" });
  });

  it("never lets drafting start later than the review window needs", () => {
    expect([generationLeadDays(3, 24), generationLeadDays(1, 72), generationLeadDays(0, 25), generationLeadDays(0, 0)]).toEqual([3, 3, 2, 0]);
  });
});
