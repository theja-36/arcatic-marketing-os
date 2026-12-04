"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Check, CircleAlert, Clock } from "lucide-react";
import { planCampaignSchedule, accountChannelFor, type SchedulingItem, type SchedulingTopic } from "@arcatic/core";
import { Button, Card, Input, Select, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { celebrate } from "@/components/art/Celebrate";
import { channelDot, channelLabel } from "@/lib/channels";

type Account = { id: string; brand_id: string | null; channel: string; display_name: string | null; enabled: boolean; status: string };
type Done = { ok: boolean; text: string };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const problem = (e: unknown) => {
  const details = e instanceof ApiError && Array.isArray(e.details) ? (e.details as Array<{ message: string }>).map((d) => d.message).join(" ") : "";
  return `${(e as Error).message} ${details}`.trim();
};

/** Queue every approved draft of a campaign on its planned day. Shows the whole list before doing anything. */
export function ScheduleCampaign({ workspaceId, brandId, topics, items, reviewWindowHours, onScheduled }: {
  workspaceId: string; brandId: string; topics: SchedulingTopic[]; items: SchedulingItem[]; reviewWindowHours: number; onScheduled: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-start gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><CalendarClock size={19} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[17px] font-medium leading-tight">Schedule this campaign</h2>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">Puts each approved draft on its planned day, at one time of your choice. You see the full list first.</p>
        </div>
        <Button variant={open ? "ghost" : "secondary"} onClick={() => setOpen((x) => !x)} aria-expanded={open}>{open ? "Close" : "Choose what to schedule"}</Button>
      </div>
      {open && <div className="mt-5 border-t border-[var(--border)] pt-5"><Plan {...{ workspaceId, brandId, topics, items, reviewWindowHours, onScheduled }} /></div>}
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

  if (accounts.error || schedules.error) return <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]">{accounts.error ?? schedules.error}</p>;
  if (!accounts.data || !schedules.data) return <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-10 w-48" /><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>;

  async function go() {
    setBusy(true);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let any = false;
    // one at a time: each post is checked against its channel's rules, and one refusal doesn't stop the rest
    for (const r of ready) {
      let result: Done;
      try {
        const res = await api<{ approval: string | null }>(`${base}/content/${r.send!.contentId}/publish`, {
          method: "POST", body: JSON.stringify({ publishAt: r.send!.publishAt, timezone, targets: [{ accountId: r.send!.accountId }] }),
        });
        result = { ok: true, text: `Scheduled for ${when(r.send!.publishAt)}.${res.approval ? ` ${res.approval}` : ""}` };
        any = true;
      } catch (e) {
        result = { ok: false, text: problem(e) };
      }
      setDone((d) => ({ ...d, [r.topicId]: result }));
    }
    if (any) celebrate();
    await schedules.reload();
    onScheduled();
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">Time of day (your time)<Input type="time" className="w-36" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        {choices.map(({ channel, list }) => (
          <label key={channel} className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">{channelLabel(channel)} account
            <Select value={chosen[channel] ?? list[0]!.id} onChange={(e) => setChosen((x) => ({ ...x, [channel]: e.target.value }))}>
              {list.map((a) => <option key={a.id} value={a.id}>{a.display_name ?? a.channel}</option>)}
            </Select>
          </label>
        ))}
      </div>
      {options.data && options.data.mode !== "live" && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-3 py-2 text-sm text-[var(--warning)]">Dry run: scheduled posts are rehearsed, nothing is sent to any network.</p>}
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => {
          const res = done[r.topicId];
          return (
            <li key={r.topicId} className="flex gap-3 rounded-[12px] bg-[var(--bg)] px-3.5 py-3 text-sm">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(r.channel) }} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="min-w-0 break-words font-medium">{r.title}</span>
                <span className="text-xs text-[var(--text-subtle)]">{channelLabel(r.channel)}{r.plannedFor ? ` · ${new Date(`${r.plannedFor}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}</span>
                {res
                  ? <span className={cn("mt-1 inline-flex items-start gap-1.5 text-[13px]", res.ok ? "text-[var(--success)]" : "text-[var(--danger)]")}>{res.ok ? <Check size={14} aria-hidden className="mt-0.5 shrink-0" /> : <CircleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />}{res.text}</span>
                  : r.send
                    ? <span className="mt-1 inline-flex items-start gap-1.5 text-[13px] text-[var(--text)]"><Clock size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-ink)]" /><span>Will go out {when(r.send.publishAt)} to {usable.find((a) => a.id === r.send!.accountId)?.display_name ?? "the account"}{r.send.approveBy ? ` — only if approved first; approve by ${when(r.send.approveBy)}` : ""}.</span></span>
                    : <span className="mt-1 text-[13px] text-[var(--text-muted)]">Not scheduling: {r.skipped}</span>}
              </div>
            </li>
          );
        })}
        {!rows.length && <li className="rounded-[12px] bg-[var(--bg)] px-3.5 py-3 text-sm text-[var(--text-muted)]">This campaign has no topics yet.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy || !ready.length} onClick={go}><CalendarClock size={16} aria-hidden />{busy ? "Scheduling…" : `Schedule ${ready.length} post${ready.length === 1 ? "" : "s"}`}</Button>
        <Link href={`/w/${workspaceId}/b/${brandId}/calendar`} className="group inline-flex items-center gap-1 text-sm font-medium text-[var(--accent-ink)] hover:underline">Open calendar<ArrowRight size={14} aria-hidden className="transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" /></Link>
      </div>
    </div>
  );
}
