/**
 * Who needs telling that a campaign's review window has started, and what to say.
 * A post counts as going out at 10:00 on its planned day on the reader's own clock, the same
 * assumption the campaign screen makes.
 */
import { zonedTime } from "../publishing/slots.js";
import type { NoticeContent } from "../services/notices.js";
import { reviewDueAt } from "./scheduling.js";

const APPROVED = new Set(["approved", "scheduled", "published"]);

/** `contentStatus` is null when nothing has been written for the topic yet. */
export interface ReminderTopic { plannedFor: string; contentStatus: string | null }
export interface DueDate { plannedFor: string; unapproved: number; unwritten: number }

/** Planned days whose review window has started, whose posting time is still ahead and that have unapproved posts. */
export function dueForReview(topics: ReminderTopic[], windowHours: number, timeZone: string, now: Date): DueDate[] {
  if (windowHours <= 0) return [];
  const days = new Map<string, DueDate>();
  for (const t of topics) {
    if (t.contentStatus && APPROVED.has(t.contentStatus)) continue;
    const wall = Date.parse(`${t.plannedFor}T10:00:00Z`);
    if (Number.isNaN(wall)) continue;
    const goesOut = new Date(zonedTime(wall, timeZone));
    if (goesOut <= now || reviewDueAt(goesOut, windowHours) > now) continue;
    const d = days.get(t.plannedFor) ?? { plannedFor: t.plannedFor, unapproved: 0, unwritten: 0 };
    d.unapproved += 1;
    if (!t.contentStatus) d.unwritten += 1;
    days.set(t.plannedFor, d);
  }
  return [...days.values()].sort((a, b) => a.plannedFor.localeCompare(b.plannedFor));
}

export interface ReviewReminderFacts extends DueDate { workspaceId: string; brandId: string; campaignId: string; campaignName: string }

export function reviewReminderNotice(f: ReviewReminderFacts): NoticeContent {
  const day = new Date(`${f.plannedFor}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const one = f.unapproved === 1;
  const who = f.unwritten < f.unapproved ? `${f.unwritten} of them ${f.unwritten === 1 ? "hasn't" : "haven't"}` : one ? "It hasn't" : "None have";
  const unwritten = f.unwritten ? ` ${who} been written yet.` : "";
  return {
    kind: "campaign.review_window",
    title: `Review window started: ${f.campaignName}`.slice(0, 200),
    body: `${f.unapproved} post${one ? "" : "s"} planned for ${day} ${one ? "isn't" : "aren't"} approved yet.${unwritten}`,
    link: `/w/${f.workspaceId}/b/${f.brandId}/campaigns/${f.campaignId}`,
    pushLink: `/m/${f.workspaceId}?tab=inbox`,
    email: null,   // in-app and push only
  };
}
