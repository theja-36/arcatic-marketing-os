"use client";
import { addDays, mondayOf } from "@arcatic/core";
import { cn } from "@arcatic/ui";
import { MugguTrack } from "@/components/art/Muggu";
import { channelDot, channelLabel } from "@/lib/channels";

export interface TopicLite { id: string; status: string; channel: string | null; planned_for: string | null; content_item_id: string | null }
export interface ItemLite { id: string; status: string; topic_id: string | null; channel: string | null }

/** The stages a planned topic moves through. Derived only from real topic and content statuses. */
export const STAGES = [
  { key: "planned", label: "Planned", color: "var(--border-strong)" },
  { key: "drafting", label: "Drafting", color: "var(--warning)" },
  { key: "review", label: "In review", color: "var(--info)" },
  { key: "approved", label: "Approved", color: "var(--success)" },
  { key: "scheduled", label: "Scheduled", color: "var(--accent)" },
  { key: "published", label: "Published", color: "var(--text)" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];

export function stageOf(t: TopicLite, items: Map<string, ItemLite>): StageKey | "dropped" | "attention" {
  if (t.status === "dropped") return "dropped";
  if (t.status === "failed" || t.status === "blocked") return "attention";
  const it = t.content_item_id ? items.get(t.content_item_id) : undefined;
  if (!it) return t.content_item_id ? "drafting" : "planned";
  if (it.status === "published") return "published";
  if (it.status === "scheduled" || it.status === "publishing") return "scheduled";
  if (it.status === "approved") return "approved";
  if (it.status === "in_review") return "review";
  return "drafting";
}

/** The campaign's topics along the muggu line: a count under every stage, the line drawn up to the furthest one reached. */
export function Pipeline({ counts, total }: { counts: Record<string, number>; total: number }) {
  const reached = total ? STAGES.reduce((n, s, i) => ((counts[s.key] ?? 0) > 0 ? i + 1 : n), 0) : 0;
  return (
    <div role="img" aria-label={STAGES.map((s) => `${s.label}: ${counts[s.key] ?? 0}`).join(", ")}>
      <MugguTrack stages={STAGES.map((s) => ({ label: s.label, count: counts[s.key] ?? 0 }))} done={reached} />
    </div>
  );
}

const MAX_WEEKS = 53;
const CELL = {
  met: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]",
  short: "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]",
  empty: "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]",
  none: "bg-[var(--surface-2)] text-[var(--text-muted)]",
} as const;

/** Channels × weeks: planned topics against the weekly target in the campaign's cadence. */
export function CadenceGrid({ channels, frequency, topics, startsOn, endsOn }: { channels: string[]; frequency: Record<string, { perWeek: number }>; topics: TopicLite[]; startsOn: string | null; endsOn: string | null }) {
  const first = startsOn ?? topics.map((t) => t.planned_for).filter(Boolean).sort()[0];
  const last = endsOn ?? topics.map((t) => t.planned_for).filter(Boolean).sort().at(-1);
  if (!first || !last || !channels.length) return <p className="text-sm text-[var(--text-muted)]">Set a start date, end date and at least one channel to see the weekly cadence.</p>;
  const weeks: string[] = [];
  let next = mondayOf(first);
  for (; next <= last && weeks.length < MAX_WEEKS; next = addDays(next, 7)) weeks.push(next);
  const cut = next <= last; // never drop weeks without saying so
  const count = (ch: string, w: string) => topics.filter((t) => t.status !== "dropped" && t.channel === ch && t.planned_for && t.planned_for >= w && t.planned_for < addDays(w, 7)).length;
  return (
    <div>
      <div className="relative -mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[420px] border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-[1] bg-[var(--surface)] px-2 pb-1 text-left text-xs font-medium text-[var(--text-subtle)]">Channel</th>
              {weeks.map((w) => <th key={w} className="tabular whitespace-nowrap px-2 pb-1 text-center text-xs font-medium text-[var(--text-subtle)]">{new Date(`${w}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</th>)}
            </tr>
          </thead>
          <tbody>
            {channels.map((ch) => {
              const target = frequency[ch]?.perWeek;
              return (
                <tr key={ch}>
                  <th scope="row" className="sticky left-0 z-[1] whitespace-nowrap bg-[var(--surface)] px-2 text-left font-medium">
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(ch) }} />
                      {channelLabel(ch)}
                    </span>
                    {target != null && <span className="ml-1.5 text-xs font-normal text-[var(--text-subtle)]">target {target}/wk</span>}
                  </th>
                  {weeks.map((w) => {
                    const n = count(ch, w);
                    const state = target == null ? "none" : n >= target ? "met" : n === 0 ? "empty" : "short";
                    return (
                      <td key={w} className={cn("tabular h-9 min-w-10 rounded-[8px] px-2 text-center font-medium", CELL[state])}
                        title={target != null ? `${n} planned, target ${target}` : `${n} planned`}>{n}<span className="sr-only"> planned{target != null ? `, target ${target}` : ""}</span></td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]">
        {([["met", "Weekly target met"], ["short", "Below target"], ["empty", "Nothing planned"], ["none", "No target set"]] as const).map(([k, label]) => (
          <li key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("h-3 w-3 rounded-[4px]", CELL[k])} />{label}</li>
        ))}
      </ul>
      {cut && <p className="mt-2 text-xs text-[var(--text-subtle)]">Only the first {MAX_WEEKS} weeks are shown here; the Topics tab lists every week.</p>}
    </div>
  );
}
