import { z } from "zod";
import { addDays, mondayOf } from "./dates.js";
import { allocateWeekSlots, type Slot } from "./slots.js";
import { CreateCampaignSchema, CreateTopicSchema } from "./campaign.js";

/** The step-by-step campaign builder: dates and rhythm in, posting slots out. No AI involved. */
export const MAX_WIZARD_TOPICS = 200;
const MAX_WEEKS = 53;

export type WizardSlot = Omit<Slot, "campaignId">;

/** Formats a channel can carry. The first is used when none of the chosen formats fits. */
const CHANNEL_FORMATS: Record<string, string[]> = {
  instagram: ["social_post", "carousel", "short_video", "story", "ad", "live"],
  facebook: ["social_post", "carousel", "short_video", "story", "ad", "live"],
  linkedin: ["social_post", "carousel", "short_video", "ad", "live", "blog"],
  x: ["social_post", "short_video", "ad", "live"],
  threads: ["social_post", "carousel", "short_video"],
  youtube: ["short_video", "live", "ad"],
  tiktok: ["short_video", "carousel", "live", "ad"],
  pinterest: ["social_post", "carousel", "short_video", "ad"],
  gbp: ["social_post"],
  whatsapp: ["social_post", "story"],
  email: ["email"],
  blog: ["blog"],
  website: ["blog"],
};

export function channelFormats(channel: string, chosen: string[]): string[] {
  const can = CHANNEL_FORMATS[channel] ?? ["social_post"];
  const fit = chosen.filter((t) => can.includes(t));
  return fit.length ? fit : [can[0]!];
}

export function campaignSlots(args: { startsOn: string; endsOn: string; rhythm: Array<{ channel: string; perWeek: number }>; contentTypes: string[] }): WizardSlot[] {
  const out: WizardSlot[] = [];
  const channelMix = args.rhythm.map((r) => ({ channel: r.channel, role: "", postsPerWeek: r.perWeek, contentTypes: channelFormats(r.channel, args.contentTypes) as never }));
  for (let week = mondayOf(args.startsOn), n = 0; week <= args.endsOn && n < MAX_WEEKS; week = addDays(week, 7), n++) {
    for (const { campaignId: _ignored, ...slot } of allocateWeekSlots({ weekStart: week, channelMix, campaigns: [], fallbackCampaignId: "" })) {
      if (slot.date < args.startsOn || slot.date > args.endsOn) continue;
      if (out.length >= MAX_WIZARD_TOPICS) return out;
      out.push(slot);
    }
  }
  return out;
}

export const defaultTopicTitle = (s: { channel: string; contentType: string }) =>
  `To decide: ${s.channel === s.contentType ? s.channel : `${s.channel} ${s.contentType.replace("_", " ")}`}`;

const WizardTopicSchema = CreateTopicSchema.pick({ title: true, channel: true, contentType: true, plannedFor: true }).extend({
  slotKey: z.string().regex(/^\d{4}-\d{2}-\d{2}:[a-z]{1,20}:\d{1,2}$/).optional(),
});

export const WizardCampaignSchema = z.object({
  campaign: CreateCampaignSchema,
  /** set together when the campaign comes from a strategy's brief */
  strategyId: z.uuid().optional(),
  planKey: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
  topics: z.array(WizardTopicSchema).max(MAX_WIZARD_TOPICS),
}).superRefine((v, ctx) => {
  const { startsOn, endsOn, channels } = v.campaign;
  if (!startsOn || !endsOn) ctx.addIssue({ code: "custom", path: ["campaign", "startsOn"], message: "Choose a start and an end date." });
  if (Boolean(v.strategyId) !== Boolean(v.planKey)) ctx.addIssue({ code: "custom", path: ["planKey"], message: "Give both the strategy and its campaign, or neither." });
  const keys = new Set<string>();
  v.topics.forEach((t, i) => {
    if (startsOn && endsOn && (t.plannedFor < startsOn || t.plannedFor > endsOn)) ctx.addIssue({ code: "custom", path: ["topics", i, "plannedFor"], message: "Outside the campaign dates." });
    if (!channels.includes(t.channel)) ctx.addIssue({ code: "custom", path: ["topics", i, "channel"], message: "Not one of the campaign's channels." });
    if (t.slotKey && keys.has(t.slotKey)) ctx.addIssue({ code: "custom", path: ["topics", i, "slotKey"], message: "Two topics in one slot." });
    if (t.slotKey) keys.add(t.slotKey);
  });
});
