import { describe, expect, it } from "vitest";
import { MAX_WIZARD_TOPICS, WizardCampaignSchema, allocateWeekSlots, campaignSlots, defaultTopicTitle } from "../src/index.js";

const rhythm = [{ channel: "instagram", perWeek: 2 }, { channel: "linkedin", perWeek: 1 }];

describe("campaign builder slots", () => {
  it("lays posts out week by week, only between the campaign's dates", () => {
    // Wed 2 Dec to Tue 15 Dec 2026
    const slots = campaignSlots({ startsOn: "2026-12-02", endsOn: "2026-12-15", rhythm, contentTypes: ["social_post", "story"] });
    expect(slots.every((s) => s.date >= "2026-12-02" && s.date <= "2026-12-15")).toBe(true);
    expect(slots.map((s) => `${s.date} ${s.channel} ${s.contentType}`)).toEqual([
      "2026-12-03 instagram story", "2026-12-08 instagram social_post", "2026-12-08 linkedin social_post",
      "2026-12-10 instagram story", "2026-12-15 instagram social_post", "2026-12-15 linkedin social_post",
    ]);
  });

  it("uses the same slot keys as the weekly planner, so it won't book a slot twice", () => {
    const mine = campaignSlots({ startsOn: "2026-12-07", endsOn: "2026-12-13", rhythm, contentTypes: ["social_post"] });
    const planner = allocateWeekSlots({
      weekStart: "2026-12-07", channelMix: rhythm.map((r) => ({ channel: r.channel, role: "", postsPerWeek: r.perWeek, contentTypes: ["social_post"] })),
      campaigns: [], fallbackCampaignId: "x", existingSlotKeys: new Set(mine.map((s) => s.slotKey)),
    });
    expect(planner).toEqual([]);
  });

  it("stops at the topic limit", () => {
    expect(campaignSlots({ startsOn: "2026-01-05", endsOn: "2027-01-03", rhythm: [{ channel: "x", perWeek: 14 }], contentTypes: ["social_post"] })).toHaveLength(MAX_WIZARD_TOPICS);
  });

  it("gives each channel only formats it can carry", () => {
    const slots = campaignSlots({ startsOn: "2026-12-07", endsOn: "2026-12-13", rhythm: [{ channel: "instagram", perWeek: 3 }, { channel: "email", perWeek: 1 }, { channel: "youtube", perWeek: 1 }], contentTypes: ["social_post", "email"] });
    const used = (c: string) => [...new Set(slots.filter((s) => s.channel === c).map((s) => s.contentType))];
    expect(used("instagram")).toEqual(["social_post"]);
    expect(used("email")).toEqual(["email"]);
    expect(used("youtube")).toEqual(["short_video"]); // none of the chosen formats is a video
  });

  it("names an unwritten topic honestly", () => {
    expect(defaultTopicTitle({ channel: "instagram", contentType: "social_post" })).toBe("To decide: instagram social post");
    expect(defaultTopicTitle({ channel: "email", contentType: "email" })).toBe("To decide: email");
  });

  it("requires dates, and topics inside them on the campaign's channels", () => {
    const campaign = { name: "Launch", startsOn: "2026-12-07", endsOn: "2026-12-20", channels: ["instagram"], contentTypes: ["social_post"] };
    const topic = { title: "A", channel: "instagram", contentType: "social_post", plannedFor: "2026-12-08", slotKey: "2026-12-08:instagram:0" };
    expect(WizardCampaignSchema.safeParse({ campaign, topics: [topic] }).success).toBe(true);
    expect(WizardCampaignSchema.safeParse({ campaign: { ...campaign, endsOn: undefined }, topics: [] }).success).toBe(false);
    expect(WizardCampaignSchema.safeParse({ campaign, topics: [{ ...topic, plannedFor: "2027-01-01" }] }).success).toBe(false);
    expect(WizardCampaignSchema.safeParse({ campaign, topics: [{ ...topic, channel: "email" }] }).success).toBe(false);
    expect(WizardCampaignSchema.safeParse({ campaign, topics: [topic, topic] }).success).toBe(false);
    expect(WizardCampaignSchema.safeParse({ campaign, planKey: "spring", topics: [] }).success).toBe(false);
  });
});
