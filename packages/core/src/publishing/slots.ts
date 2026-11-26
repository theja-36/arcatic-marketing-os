import { z } from "zod";

/**
 * Posting times: the weekly times an account normally posts at, in its own time zone.
 * "Add to queue" gives a post the earliest of those times that nothing else has taken.
 */

export const isTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const PostingTimesSchema = z.object({
  timezone: z.string().min(1).max(64).refine(isTimeZone, "Unknown time zone."),
  times: z.array(z.object({
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30."),
    /** 0 = Sunday … 6 = Saturday. */
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
  })).max(24),
});
export type PostingTimes = z.infer<typeof PostingTimesSchema>;

/** What's stored on an account. Anything missing, malformed or empty means "no posting times". */
export function readPostingTimes(value: unknown): PostingTimes | null {
  const p = PostingTimesSchema.safeParse(value);
  return p.success && p.data.times.length ? p.data : null;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
/** What a clock in `zone` shows at the instant `ms`, written as if it were UTC. */
function wallClock(ms: number, zone: string): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    formatters.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(ms))) if (part.type !== "literal") p[part.type] = Number(part.value);
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
}
const offsetAt = (ms: number, zone: string) => wallClock(ms, zone) - Math.floor(ms / 1000) * 1000;

/**
 * The instant at which a clock in `zone` shows `wall` (given as if it were UTC).
 * When the clocks go back the time happens twice: the first one is used.
 * When they go forward it never happens: the post moves later by the skipped amount.
 */
export function zonedTime(wall: number, zone: string): number {
  const before = offsetAt(wall - 86_400_000, zone);
  const after = offsetAt(wall + 86_400_000, zone);
  const real = [wall - before, wall - after].filter((t) => wallClock(t, zone) === wall);
  return real.length ? Math.min(...real) : wall - before;
}

const minute = (ms: number) => Math.floor(ms / 60_000);

/**
 * The next `count` posting times after `after` that aren't in `taken` (compared to the minute),
 * earliest first. Looks at most `horizonDays` ahead, so it can return fewer than asked.
 */
export function nextFreeSlots(posting: PostingTimes, opts: { after: Date; taken?: Iterable<Date | string>; count?: number; horizonDays?: number }): Date[] {
  const { after, count = 1, horizonDays = 399 } = opts;
  const taken = new Set([...(opts.taken ?? [])].map((t) => minute(new Date(t).getTime())));
  const zone = posting.timezone;
  const today = new Date(wallClock(after.getTime(), zone));
  const found: Date[] = [];
  for (let d = 0; d <= horizonDays && found.length < count; d++) {
    const date = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + d);
    const weekday = new Date(date).getUTCDay();
    const instants = posting.times
      .filter((t) => t.days.includes(weekday))
      .map((t) => zonedTime(date + (Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3))) * 60_000, zone))
      .sort((a, b) => a - b);
    for (const at of instants) {
      if (found.length >= count) break;
      if (at <= after.getTime() || taken.has(minute(at))) continue;
      taken.add(minute(at));
      found.push(new Date(at));
    }
  }
  return found;
}
