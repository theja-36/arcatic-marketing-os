"use client";
import { useState } from "react";
import { Clock } from "lucide-react";
import type { PostingTimes } from "@arcatic/core";
import { Button, Input, cn } from "@arcatic/ui";

const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]] as const;
const dayText = (days: number[]) => {
  const set = new Set(days);
  if (set.size === 7) return "Every day";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return "Weekdays";
  return DAYS.filter(([d]) => set.has(d)).map(([, label]) => label).join(", ");
};
const summary = (p: PostingTimes) => `${[...p.times].sort((a, b) => a.time.localeCompare(b.time)).map((t) => `${dayText(t.days)} ${t.time}`).join(" · ")} (${p.timezone})`;

/** Browsers list some zones under older names, so the saved and local ones are always offered too. */
function zones(...first: string[]) {
  const all = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return [...new Set([...first, "UTC", ...all])];
}

/** One account's weekly posting times: the times "Add to queue" fills. */
export function PostingTimesEditor({ account, value, canEdit, busy, onSave }: { account: string; value: PostingTimes | null; canEdit: boolean; busy: boolean; onSave: (next: PostingTimes) => Promise<boolean> }) {
  const [draft, setDraft] = useState<PostingTimes>();
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const setRow = (k: number, patch: Partial<PostingTimes["times"][number]>) => setDraft((d) => d && { ...d, times: d.times.map((t, i) => (i === k ? { ...t, ...patch } : t)) });
  const incomplete = !!draft?.times.some((t) => !t.time || !t.days.length);

  if (!draft) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[var(--text-muted)]">
        <Clock size={14} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
        <span className="min-w-0">{value?.times.length ? `Posting times: ${summary(value)}` : "No posting times, so posts can't be added to a queue."}</span>
        {canEdit && (
          <Button variant="ghost" size="sm" className="text-[var(--accent-ink)]" aria-label={`Edit posting times for ${account}`}
            onClick={() => setDraft(value?.times.length ? value : { timezone: local, times: [{ time: "09:00", days: [1, 2, 3, 4, 5] }] })}>
            {value?.times.length ? "Edit times" : "Set posting times"}
          </Button>
        )}
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-3 rounded-[12px] bg-[var(--bg)] p-4 text-[13px] shadow-[inset_0_0_0_1px_var(--border)]" aria-label={`Posting times for ${account}`}
      onSubmit={(e) => { e.preventDefault(); void onSave(draft).then((saved) => saved && setDraft(undefined)); }}>
      <label className="flex flex-wrap items-center gap-2 font-medium">Time zone
        <select className="field field-sm w-auto max-w-full font-normal" value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}>
          {zones(draft.timezone, local).map((z) => <option key={z} value={z}>{z}</option>)}
        </select>
      </label>
      {draft.times.map((t, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--surface)] p-2 shadow-[inset_0_0_0_1px_var(--border)]">
          <div className="w-32"><Input type="time" required value={t.time} onChange={(e) => setRow(k, { time: e.target.value.slice(0, 5) })} aria-label={`Time ${k + 1}`} className="tabular" /></div>
          <div className="flex flex-wrap gap-1" role="group" aria-label={`Days for time ${k + 1}`}>
            {DAYS.map(([d, label]) => {
              const on = t.days.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => setRow(k, { days: on ? t.days.filter((x) => x !== d) : [...t.days, d] })}
                  className={cn("h-8 min-w-10 rounded-[8px] px-2 font-medium transition-colors duration-[var(--dur)]",
                    on ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_40%,transparent)]" : "text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:text-[var(--text)]")}>
                  {label}
                </button>
              );
            })}
          </div>
          <Button type="button" variant="ghost" size="sm" className="ml-auto" aria-label={`Remove time ${k + 1}`} onClick={() => setDraft({ ...draft, times: draft.times.filter((_, i) => i !== k) })}>Remove</Button>
        </div>
      ))}
      {!draft.times.length && <p className="text-[var(--text-muted)]">Saving with no times turns the queue off for this account.</p>}
      {incomplete && <p className="text-[var(--warning)]">Each time needs at least one day.</p>}
      <p className="text-[var(--text-subtle)]">Posts already queued keep the time they have.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="soft" size="sm" disabled={draft.times.length >= 24} onClick={() => setDraft({ ...draft, times: [...draft.times, { time: "17:00", days: [1, 2, 3, 4, 5] }] })}>Add a time</Button>
        <Button type="submit" size="sm" disabled={busy || incomplete}>Save</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(undefined)}>Cancel</Button>
      </div>
    </form>
  );
}
