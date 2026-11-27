"use client";
import { addDays, mondayOf } from "@arcatic/core";
import { cn } from "@arcatic/ui";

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

export function Pipeline({ counts, total }: { counts: Record<string, number>; total: number }) {
  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--surface-2)]" role="img" aria-label={STAGES.map((s) => `${s.label}: ${counts[s.key] ?? 0}`).join(", ")}>
        {STAGES.map((s) => (counts[s.key] ?? 0) > 0 && <span key={s.key} style={{ width: `${((counts[s.key] ?? 0) / Math.max(total, 1)) * 100}%`, background: s.color }} />)}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
        {STAGES.map((s) => (
          <li key={s.key} className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /><span className="text-[var(--text-muted)]">{s.label}</span><span className="tabular ml-auto font-semibold">{counts[s.key] ?? 0}</span></li>
        ))}
      </ul>
    </div>
  );
}

const MAX_WEEKS = 53;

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
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[420px] border-separate border-spacing-1 text-sm">
        <thead><tr><th className="eyebrow sticky left-0 bg-[var(--surface)] px-2 text-left font-semibold">Channel</th>{weeks.map((w) => <th key={w} className="eyebrow px-2 text-center font-semibold">{new Date(`${w}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</th>)}</tr></thead>
        <tbody>
          {channels.map((ch) => {
            const target = frequency[ch]?.perWeek;
            return (
              <tr key={ch}>
                <th scope="row" className="sticky left-0 whitespace-nowrap bg-[var(--surface)] px-2 text-left font-medium capitalize">{ch}{target != null && <span className="ml-1 text-xs font-normal text-[var(--text-subtle)]">target {target}/wk</span>}</th>
                {weeks.map((w) => {
                  const n = count(ch, w);
                  const state = target == null ? "none" : n >= target ? "met" : n === 0 ? "empty" : "short";
                  return (
                    <td key={w} className={cn("tabular rounded-[var(--radius-sm)] px-2 py-1.5 text-center font-semibold",
                      state === "met" && "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]", state === "short" && "bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]",
                      state === "empty" && "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]", state === "none" && "bg-[var(--surface-2)] text-[var(--text-muted)]")}
                      title={target != null ? `${n} planned, target ${target}` : `${n} planned`}>{n}<span className="sr-only"> planned{target != null ? `, target ${target}` : ""}</span></td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-[var(--text-subtle)]">Green: weekly target met. Amber: below target. Red: nothing planned. Grey: no target set.{cut && ` Only the first ${MAX_WEEKS} weeks are shown here; the Topics tab lists every week.`}</p>
    </div>
  );
}
