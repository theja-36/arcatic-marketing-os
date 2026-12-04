/**
 * The daily business brief: a short, honest read of the brand's day, composed from the product's own data.
 * Pure: the worker/API gather the facts (packages/jobs/src/brief.ts), this turns them into sections.
 * No model is involved, so a brief costs no credits and never states anything the data doesn't show.
 */
export const BRIEF_TZ = "Asia/Kolkata";

export interface BriefFacts {
  brandName: string;
  /** the brief's day, YYYY-MM-DD in BRIEF_TZ */
  date: string;
  /** base path of the brand in the app, e.g. /w/<ws>/b/<brand> */
  base: string;
  today: Array<{ at: string; channel: string; title: string; status: string }>;
  pendingApprovals: number;
  changesRequested: number;
  failedPublishes: Array<{ title: string; channel: string }>;
  publishedLast7: number;
  publishedPrev7: number;
  scheduledNext7: number;
  upcoming: Array<{ name: string; onDate: string; kind: string; daysAway: number }>;
  insights: Array<{ title: string; body: string }>;
  competitors: { tracked: number; analysed: number; recentlyAnalysed: string[] };
  hasConnectedChannel: boolean;
  kitScore: number | null;
}

export interface BriefItem { text: string; link?: string; tone?: "attention" | "good" | "info" }
export interface BriefSection { id: "attention" | "today" | "week" | "coming" | "learned" | "competitors"; title: string; items: BriefItem[] }
export interface Brief { headline: string; sections: BriefSection[]; stats: { scheduledToday: number; pendingApprovals: number; failed: number; publishedLast7: number; publishedPrev7: number; scheduledNext7: number } }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const CHANNEL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", x: "X", youtube: "YouTube", tiktok: "TikTok", threads: "Threads", gbp: "Google Business Profile", wordpress: "your blog", email: "email" };
const ch = (c: string) => CHANNEL[c] ?? c;
const IST = { hour: "numeric", minute: "2-digit", hour12: true, timeZone: BRIEF_TZ } as const;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", IST).replace(/\s/g, "").toLowerCase();

export function composeBrief(f: BriefFacts): Brief {
  const sections: BriefSection[] = [];

  // ---- needs you
  const attention: BriefItem[] = [];
  if (f.failedPublishes.length) {
    const first = f.failedPublishes[0]!;
    attention.push({ tone: "attention", link: `${f.base}/calendar`, text: `${plural(f.failedPublishes.length, "post")} didn't go out, starting with "${first.title}" on ${ch(first.channel)}. Open the calendar to retry or fix it.` });
  }
  if (f.pendingApprovals) attention.push({ tone: "attention", link: `${f.base}/review`, text: `${plural(f.pendingApprovals, "post")} waiting for your approval.` });
  if (f.changesRequested) attention.push({ tone: "info", link: `${f.base}/content`, text: `${plural(f.changesRequested, "post")} sent back with requested changes.` });
  if (!f.hasConnectedChannel) attention.push({ tone: "info", link: `${f.base}/settings/channels`, text: "No channel is connected yet, so nothing can be published. Connect one in Settings." });
  if (f.kitScore !== null && f.kitScore < 60) attention.push({ tone: "info", link: `${f.base}/kit`, text: `Your Brand Kit is ${f.kitScore}% complete. Drafts are sharper when it is fuller.` });
  if (attention.length) sections.push({ id: "attention", title: "Needs you", items: attention });

  // ---- today
  const todayItems: BriefItem[] = f.today.length
    ? f.today.map((t) => ({ text: `${time(t.at)}  ${t.title || "Untitled post"} on ${ch(t.channel)}${t.status === "published" ? " (published)" : t.status === "failed" ? " (failed)" : ""}`, link: `${f.base}/calendar`, tone: t.status === "published" ? "good" as const : undefined }))
    : [{ text: "Nothing is scheduled for today.", link: `${f.base}/planner`, tone: "info" }];
  sections.push({ id: "today", title: "Today", items: todayItems });

  // ---- the week
  const week: BriefItem[] = [];
  week.push({ text: `${plural(f.scheduledNext7, "post")} scheduled for the next 7 days.`, link: `${f.base}/calendar`, tone: f.scheduledNext7 === 0 ? "attention" : undefined });
  if (f.publishedLast7 || f.publishedPrev7) {
    const d = f.publishedLast7 - f.publishedPrev7;
    week.push({ text: `${plural(f.publishedLast7, "post")} published in the last 7 days, ${d === 0 ? "the same as" : `${Math.abs(d)} ${d > 0 ? "more" : "fewer"} than`} the 7 days before.`, link: `${f.base}/analytics`, tone: d > 0 ? "good" : undefined });
  }
  sections.push({ id: "week", title: "This week", items: week });

  // ---- coming up
  if (f.upcoming.length) {
    sections.push({ id: "coming", title: "Coming up", items: f.upcoming.slice(0, 4).map((e) => ({
      text: `${e.name}: ${e.daysAway === 0 ? "today" : e.daysAway === 1 ? "tomorrow" : `in ${e.daysAway} days`}`, link: `${f.base}/planner`, tone: e.daysAway <= 7 ? "info" as const : undefined,
    })) });
  }

  // ---- what the data says
  if (f.insights.length) {
    sections.push({ id: "learned", title: "What the numbers say", items: f.insights.slice(0, 3).map((i) => ({ text: `${i.title}. ${i.body}`.replace(/\.\.$/, "."), link: `${f.base}/insights` })) });
  }

  // ---- competitors
  if (f.competitors.tracked) {
    const items: BriefItem[] = [];
    const notRead = f.competitors.tracked - f.competitors.analysed;
    if (f.competitors.recentlyAnalysed.length) items.push({ text: `Read this week: ${f.competitors.recentlyAnalysed.slice(0, 3).join(", ")}.`, link: `${f.base}/seo` });
    if (notRead > 0) items.push({ text: `${plural(notRead, "competitor")} not read yet. Analysing one shows the topics they cover that you don't.`, link: `${f.base}/seo`, tone: "info" });
    if (items.length) sections.push({ id: "competitors", title: "Competitors", items });
  }

  const headline = pickHeadline(f);
  return {
    headline, sections,
    stats: { scheduledToday: f.today.length, pendingApprovals: f.pendingApprovals, failed: f.failedPublishes.length, publishedLast7: f.publishedLast7, publishedPrev7: f.publishedPrev7, scheduledNext7: f.scheduledNext7 },
  };
}

/** The one line that matters most today, by a fixed order of priority. */
export function pickHeadline(f: BriefFacts): string {
  if (f.failedPublishes.length) return `${plural(f.failedPublishes.length, "post")} didn't go out. Fix that first.`;
  if (f.pendingApprovals) return `${plural(f.pendingApprovals, "post")} ${f.pendingApprovals === 1 ? "is" : "are"} waiting for your approval.`;
  const soon = f.upcoming.find((e) => e.daysAway <= 7);
  if (soon && f.scheduledNext7 === 0) return `${soon.name} is ${soon.daysAway === 0 ? "today" : soon.daysAway === 1 ? "tomorrow" : `in ${soon.daysAway} days`} and nothing is scheduled yet.`;
  if (f.scheduledNext7 === 0 && f.hasConnectedChannel) return "Nothing is scheduled for the next 7 days.";
  if (f.today.length) return `${plural(f.today.length, "post")} going out today.`;
  return "A quiet day. Nothing needs you.";
}

/** UTC instants for the start and end of a calendar day in a time zone (handles zones with no DST well; fine for IST). */
export function zonedDayBounds(date: string, tz = BRIEF_TZ): { start: Date; end: Date } {
  const offset = (at: Date) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!) - at.getTime();
  };
  const guess = new Date(`${date}T00:00:00Z`);
  const start = new Date(guess.getTime() - offset(guess));
  return { start, end: new Date(start.getTime() + 86_400_000) };
}
/** Today's date in a time zone as YYYY-MM-DD. */
export const zonedDate = (at: Date, tz = BRIEF_TZ) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
