import { describe, expect, it } from "vitest";
import { composeBrief, pickHeadline, zonedDate, zonedDayBounds, type BriefFacts } from "../src/index.js";

const facts = (over: Partial<BriefFacts> = {}): BriefFacts => ({
  brandName: "Cafe", date: "2026-12-04", base: "/w/w1/b/b1", today: [], pendingApprovals: 0, changesRequested: 0, failedPublishes: [],
  publishedLast7: 0, publishedPrev7: 0, scheduledNext7: 3, upcoming: [], insights: [], competitors: { tracked: 0, analysed: 0, recentlyAnalysed: [] },
  hasConnectedChannel: true, kitScore: 90, ...over,
});

describe("daily brief", () => {
  it("puts failures before approvals before anything else in the headline", () => {
    expect(pickHeadline(facts({ failedPublishes: [{ title: "Diwali offer", channel: "instagram" }], pendingApprovals: 2 }))).toBe("1 post didn't go out. Fix that first.");
    expect(pickHeadline(facts({ pendingApprovals: 2 }))).toBe("2 posts are waiting for your approval.");
    expect(pickHeadline(facts({ pendingApprovals: 1 }))).toBe("1 post is waiting for your approval.");
    expect(pickHeadline(facts({ scheduledNext7: 0, upcoming: [{ name: "Diwali", onDate: "2026-12-06", kind: "festival", daysAway: 2 }] }))).toBe("Diwali is in 2 days and nothing is scheduled yet.");
    expect(pickHeadline(facts({ scheduledNext7: 0 }))).toBe("Nothing is scheduled for the next 7 days.");
    expect(pickHeadline(facts({ today: [{ at: "2026-12-04T04:30:00Z", channel: "instagram", title: "Reel", status: "scheduled" }] }))).toBe("1 post going out today.");
    expect(pickHeadline(facts())).toBe("A quiet day. Nothing needs you.");
  });
  it("only states what the data shows", () => {
    const b = composeBrief(facts());
    expect(b.sections.map((s) => s.id)).toEqual(["today", "week"]);   // nothing to flag, no events, no insights, no competitors
    expect(b.sections[0]!.items[0]!.text).toBe("Nothing is scheduled for today.");
    expect(JSON.stringify(b)).not.toMatch(/reach|engagement rate|impressions/i);
  });
  it("lists today's posts in India time, flags problems and links to where to fix them", () => {
    const b = composeBrief(facts({
      today: [{ at: "2026-12-04T04:30:00Z", channel: "instagram", title: "Filter coffee reel", status: "scheduled" }],
      failedPublishes: [{ title: "Offer post", channel: "facebook" }], pendingApprovals: 2, changesRequested: 1, hasConnectedChannel: false, kitScore: 40,
      publishedLast7: 5, publishedPrev7: 3, upcoming: [{ name: "Sankranti", onDate: "2027-01-14", kind: "festival", daysAway: 3 }],
      insights: [{ title: "Reels get twice the saves", body: "Post more of them." }],
      competitors: { tracked: 3, analysed: 1, recentlyAnalysed: ["Cafe Nine"] },
    }));
    const by = Object.fromEntries(b.sections.map((s) => [s.id, s]));
    expect(by.today!.items[0]!.text).toBe("10:00am  Filter coffee reel on Instagram");
    expect(by.attention!.items.map((i) => i.link)).toEqual(["/w/w1/b/b1/calendar", "/w/w1/b/b1/review", "/w/w1/b/b1/content", "/w/w1/b/b1/settings/channels", "/w/w1/b/b1/kit"]);
    expect(by.week!.items[1]!.text).toBe("5 posts published in the last 7 days, 2 more than the 7 days before.");
    expect(by.coming!.items[0]!.text).toBe("Sankranti: in 3 days");
    expect(by.learned!.items[0]!.text).toBe("Reels get twice the saves. Post more of them.");
    expect(by.competitors!.items.map((i) => i.text)).toEqual(["Read this week: Cafe Nine.", "2 competitors not read yet. Analysing one shows the topics they cover that you don't."]);
    expect(b.stats).toMatchObject({ scheduledToday: 1, pendingApprovals: 2, failed: 1 });
  });
  it("finds a day's bounds in India time", () => {
    const { start, end } = zonedDayBounds("2026-12-04", "Asia/Kolkata");
    expect(start.toISOString()).toBe("2026-12-03T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(zonedDate(new Date("2026-12-03T19:00:00Z"), "Asia/Kolkata")).toBe("2026-12-04");
  });
});
