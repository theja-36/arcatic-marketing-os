"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { planCampaignSchedule, accountChannelFor, type SchedulingItem, type SchedulingTopic } from "@arcatic/core";
import { Button, Card, Input } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type Account = { id: string; brand_id: string | null; channel: string; display_name: string | null; enabled: boolean; status: string };
type Done = { ok: boolean; text: string };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const problem = (e: unknown) => {
  const details = e instanceof ApiError && Array.isArray(e.details) ? (e.details as Array<{ message: string }>).map((d) => d.message).join(" ") : "";
  return `${(e as Error).message} ${details}`.trim();
};
const field = "h-9 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm";

/** Queue every approved draft of a campaign on its planned day. Shows the whole list before doing anything. */
export function ScheduleCampaign({ workspaceId, brandId, topics, items, reviewWindowHours, onScheduled }: {
  workspaceId: string; brandId: string; topics: SchedulingTopic[]; items: SchedulingItem[]; reviewWindowHours: number; onScheduled: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarClock size={18} aria-hidden className="text-[var(--text-muted)]" />
        <h2 className="font-display text-lg font-semibold">Schedule this campaign</h2>
        <Button variant="secondary" className="ml-auto" onClick={() => setOpen((x) => !x)}>{open ? "Close" : "Choose what to schedule"}</Button>
      </div>
      <p className="text-sm text-[var(--text-muted)]">Puts each approved draft on its planned day, at one time of your choice. You see the full list first.</p>
      {open && <Plan {...{ workspaceId, brandId, topics, items, reviewWindowHours, onScheduled }} />}
    </Card>
  );
}

function Plan({ workspaceId, brandId, topics, items, reviewWindowHours, onScheduled }: Parameters<typeof ScheduleCampaign>[0]) {
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [since] = useState(() => new Date(Date.now() - 60 * 86_400_000).toISOString());
  const accounts = useApi<{ data: Account[] }>(`/workspaces/${workspaceId}/connected-accounts`);
  const schedules = useApi<{ data: Array<{ content_item_id: string; status: string }> }>(`${base}/schedules?from=${encodeURIComponent(since)}`);
  const [time, setTime] = useState("10:00");
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Record<string, Done>>({});
  const [busy, setBusy] = useState(false);
  const usable = useMemo(() => (accounts.data?.data ?? []).filter((a) => !a.brand_id || a.brand_id === brandId), [accounts.data, brandId]);
  const rows = useMemo(
    () => planCampaignSchedule({ topics, items, accounts: usable, schedules: schedules.data?.data ?? [], chosen, time, reviewWindowHours, now: new Date() }),
    [topics, items, usable, schedules.data, chosen, time, reviewWindowHours],
  );
  const ready = rows.filter((r) => r.send);
  // channels where there is something to choose between
  const choices = [...new Set(ready.map((r) => r.channel))].map((channel) => ({ channel, list: usable.filter((a) => a.channel === accountChannelFor(channel) && a.enabled && a.status === "active") })).filter((x) => x.list.length > 1);
  const first = ready[0]?.send?.contentId;
  const options = useApi<{ mode: string }>(first ? `${base}/content/${first}/publish-options` : null);

  if (accounts.error || schedules.error) return <p role="alert" className="text-sm text-[var(--danger)]">{accounts.error ?? schedules.error}</p>;
  if (!accounts.data || !schedules.data) return <p className="text-sm text-[var(--text-muted)]">Loading…</p>;

  async function go() {
    setBusy(true);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    // one at a time: each post is checked against its channel's rules, and one refusal doesn't stop the rest
    for (const r of ready) {
      let result: Done;
      try {
        const res = await api<{ approval: string | null }>(`${base}/content/${r.send!.contentId}/publish`, {
          method: "POST", body: JSON.stringify({ publishAt: r.send!.publishAt, timezone, targets: [{ accountId: r.send!.accountId }] }),
        });
        result = { ok: true, text: `Scheduled for ${when(r.send!.publishAt)}.${res.approval ? ` ${res.approval}` : ""}` };
      } catch (e) {
        result = { ok: false, text: problem(e) };
      }
      setDone((d) => ({ ...d, [r.topicId]: result }));
    }
    await schedules.reload();
    onScheduled();
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Time of day (your time)<Input type="time" className="w-32" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        {choices.map(({ channel, list }) => (
          <label key={channel} className="flex flex-col gap-1 text-sm capitalize">{channel} account
            <select className={field} value={chosen[channel] ?? list[0]!.id} onChange={(e) => setChosen((x) => ({ ...x, [channel]: e.target.value }))}>
              {list.map((a) => <option key={a.id} value={a.id}>{a.display_name ?? a.channel}</option>)}
            </select>
          </label>
        ))}
      </div>
      {options.data && options.data.mode !== "live" && <p className="text-sm text-[var(--warning)]">Dry run: scheduled posts are rehearsed, nothing is sent to any network.</p>}
      <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
        {rows.map((r) => (
          <li key={r.topicId} className="flex flex-col gap-0.5 px-3 py-2 text-sm">
            <span className="min-w-0 break-words font-medium">{r.title}</span>
            <span className="text-xs capitalize text-[var(--text-muted)]">{r.channel}{r.plannedFor ? ` · ${new Date(`${r.plannedFor}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}</span>
            {done[r.topicId]
              ? <span className={done[r.topicId]!.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}>{done[r.topicId]!.text}</span>
              : r.send
                ? <span>Will go out {when(r.send.publishAt)} to {usable.find((a) => a.id === r.send!.accountId)?.display_name ?? "the account"}{r.send.approveBy ? ` — only if approved first; approve by ${when(r.send.approveBy)}` : ""}.</span>
                : <span className="text-[var(--text-muted)]">Not scheduling: {r.skipped}</span>}
          </li>
        ))}
        {!rows.length && <li className="px-3 py-2 text-sm text-[var(--text-muted)]">This campaign has no topics yet.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy || !ready.length} onClick={go}>{busy ? "Scheduling…" : `Schedule ${ready.length} post${ready.length === 1 ? "" : "s"}`}</Button>
        <Link href={`/w/${workspaceId}/b/${brandId}/calendar`} className="text-sm text-[var(--accent)] hover:underline">Open calendar</Link>
      </div>
    </div>
  );
}
