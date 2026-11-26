"use client";
import { useState } from "react";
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
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
        <span>{value?.times.length ? `Posting times: ${summary(value)}` : "No posting times, so posts can't be added to a queue."}</span>
        {canEdit && (
          <Button variant="ghost" className="h-7 px-2 text-xs" aria-label={`Edit posting times for ${account}`}
            onClick={() => setDraft(value?.times.length ? value : { timezone: local, times: [{ time: "09:00", days: [1, 2, 3, 4, 5] }] })}>
            {value?.times.length ? "Edit times" : "Set posting times"}
          </Button>
        )}
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-2 rounded-md border border-[var(--border)] p-3 text-xs" aria-label={`Posting times for ${account}`}
      onSubmit={(e) => { e.preventDefault(); void onSave(draft).then((saved) => saved && setDraft(undefined)); }}>
      <label className="flex flex-wrap items-center gap-2">Time zone
        <select className="h-8 max-w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1" value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}>
          {zones(draft.timezone, local).map((z) => <option key={z} value={z}>{z}</option>)}
        </select>
      </label>
      {draft.times.map((t, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2">
          <div className="w-32"><Input type="time" required value={t.time} onChange={(e) => setRow(k, { time: e.target.value.slice(0, 5) })} aria-label={`Time ${k + 1}`} className="h-8 text-xs" /></div>
          <div className="flex flex-wrap gap-1" role="group" aria-label={`Days for time ${k + 1}`}>
            {DAYS.map(([d, label]) => {
              const on = t.days.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => setRow(k, { days: on ? t.days.filter((x) => x !== d) : [...t.days, d] })}
                  className={cn("h-8 rounded border px-2", on ? "border-[var(--accent)] bg-[var(--surface-2)] font-medium" : "border-[var(--border)] text-[var(--text-muted)]")}>
                  {label}
                </button>
              );
            })}
          </div>
          <Button type="button" variant="ghost" className="h-8 px-2 text-xs" aria-label={`Remove time ${k + 1}`} onClick={() => setDraft({ ...draft, times: draft.times.filter((_, i) => i !== k) })}>Remove</Button>
        </div>
      ))}
      {!draft.times.length && <p className="text-[var(--text-muted)]">Saving with no times turns the queue off for this account.</p>}
      {incomplete && <p className="text-[var(--warning)]">Each time needs at least one day.</p>}
      <p className="text-[var(--text-muted)]">Posts already queued keep the time they have.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" className="h-8 px-3 text-xs" disabled={draft.times.length >= 24} onClick={() => setDraft({ ...draft, times: [...draft.times, { time: "17:00", days: [1, 2, 3, 4, 5] }] })}>Add a time</Button>
        <Button type="submit" className="h-8 px-3 text-xs" disabled={busy || incomplete}>Save</Button>
        <Button type="button" variant="ghost" className="h-8 px-3 text-xs" onClick={() => setDraft(undefined)}>Cancel</Button>
      </div>
    </form>
  );
}
