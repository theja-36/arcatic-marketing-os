/**
 * Putting a campaign's drafts into the publishing queue, and the review window that goes with
 * it. Pure, so the screen can show exactly what will happen before anything is scheduled.
 */
import { channelsForContentType } from "../publishing/channels.js";

const HOUR = 3_600_000;

/** When a post has to be approved by: the campaign's review window before it goes out. */
export const reviewDueAt = (publishAt: Date, windowHours: number) => new Date(publishAt.getTime() - windowHours * HOUR);

/** The moment a topic goes out: its planned day at the given time, in the reader's own time zone. */
export const postTime = (plannedFor: string, time: string) => new Date(`${plannedFor}T${time}:00`);

/** Drafting has to start early enough to leave the review window before the post's day. */
export const generationLeadDays = (leadDays: number, reviewWindowHours: number) => Math.max(leadDays, Math.ceil(reviewWindowHours / 24));

/** A topic says "blog" or "website"; the account that carries it is a WordPress one. */
export const accountChannelFor = (topicChannel: string) => (topicChannel === "blog" || topicChannel === "website" ? "wordpress" : topicChannel);

/** Schedules that no longer hold a place, so the post can be scheduled again. */
const RELEASED = new Set(["cancelled", "failed", "missed"]);

export interface SchedulingTopic { id: string; title: string; channel: string | null; planned_for: string | null; status: string; content_item_id: string | null }
export interface SchedulingItem { id: string; type: string; status: string }
export interface SchedulingAccount { id: string; channel: string; enabled: boolean; status: string }

export interface SchedulingRow {
  topicId: string;
  title: string;
  channel: string;
  plannedFor: string | null;
  /** set when the post will be scheduled */
  send?: { contentId: string; accountId: string; publishAt: string; approveBy: string | null };
  /** set when it won't, in words for the screen */
  skipped?: string;
}

/**
 * One row per topic still in the campaign. Approved drafts are scheduled; drafts waiting for
 * review are scheduled only while the review window is still open; nothing else is touched.
 */
export function planCampaignSchedule(args: {
  topics: SchedulingTopic[];
  items: SchedulingItem[];
  accounts: SchedulingAccount[];
  schedules: Array<{ content_item_id: string; status: string }>;
  /** account picked per topic channel; otherwise the first usable one */
  chosen?: Record<string, string>;
  /** "HH:mm" */
  time: string;
  reviewWindowHours: number;
  now: Date;
}): SchedulingRow[] {
  const items = new Map(args.items.map((i) => [i.id, i]));
  const held = new Set(args.schedules.filter((s) => !RELEASED.has(s.status)).map((s) => s.content_item_id));
  const used = new Set<string>();
  return args.topics
    .filter((t) => t.status !== "dropped")
    .sort((a, b) => (a.planned_for ?? "9999").localeCompare(b.planned_for ?? "9999"))
    .map((t) => {
      const channel = t.channel ?? "";
      const row = { topicId: t.id, title: t.title, channel, plannedFor: t.planned_for };
      const skip = (skipped: string): SchedulingRow => ({ ...row, skipped });
      const item = t.content_item_id ? items.get(t.content_item_id) : undefined;
      if (!item) return skip("No draft yet.");
      if (item.status === "published") return skip("Already published.");
      if (item.status === "scheduled" || held.has(item.id)) return skip("Already scheduled.");
      if (used.has(item.id)) return skip("The same draft is already in this list.");
      if (item.status !== "approved" && item.status !== "in_review") return skip("Send it for approval first.");
      if (!t.planned_for) return skip("No date.");
      const at = postTime(t.planned_for, args.time);
      if (Number.isNaN(at.getTime())) return skip("Pick a time.");
      if (at <= args.now) return skip("Its date and time have passed.");
      const wanted = accountChannelFor(channel);
      const usable = args.accounts.filter((a) => a.channel === wanted && a.enabled && a.status === "active");
      const account = usable.find((a) => a.id === args.chosen?.[channel]) ?? usable[0];
      if (!account) return skip(`No account connected for ${channel || "this channel"}.`);
      if (!(channelsForContentType(item.type) as string[]).includes(account.channel)) return skip(`${account.channel} can't publish this kind of content.`);
      const due = reviewDueAt(at, args.reviewWindowHours);
      const waiting = item.status === "in_review";
      if (waiting && due <= args.now) return skip(`Not approved, and its ${args.reviewWindowHours}-hour review window has started. Approve it, then schedule.`);
      used.add(item.id);
      return { ...row, send: { contentId: item.id, accountId: account.id, publishAt: at.toISOString(), approveBy: waiting ? due.toISOString() : null } };
    });
}
