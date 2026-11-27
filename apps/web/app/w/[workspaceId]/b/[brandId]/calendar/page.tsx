"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, GripVertical, List, Send } from "lucide-react";
import type { CalendarEntry } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Queue } from "@/components/publish/Queue";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";
const STATE: Record<string, { label: string; tone: Tone; bar: string }> = {
  idea: { label: "Idea", tone: "neutral", bar: "var(--border-strong)" },
  planned: { label: "Planned", tone: "neutral", bar: "var(--border-strong)" },
  draft: { label: "Draft", tone: "neutral", bar: "var(--text-subtle)" },
  in_review: { label: "In review", tone: "accent", bar: "var(--info)" },
  changes_requested: { label: "Changes requested", tone: "warning", bar: "var(--warning)" },
  approved: { label: "Approved", tone: "success", bar: "var(--success)" },
  scheduled: { label: "Scheduled", tone: "accent", bar: "var(--accent)" },
  publishing: { label: "Publishing", tone: "accent", bar: "var(--accent)" },
  published: { label: "Published", tone: "success", bar: "var(--success)" },
  failed: { label: "Failed", tone: "danger", bar: "var(--danger)" },
  missed: { label: "Missed", tone: "danger", bar: "var(--danger)" },
  cancelled: { label: "Cancelled", tone: "neutral", bar: "var(--border-strong)" },
  dry_run: { label: "Dry run · not sent", tone: "neutral", bar: "var(--border-strong)" },
};
const DAY = 86_400_000;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What can be moved: plan dates of topics that are not in production yet, and posts that are scheduled but not yet sent (the API enforces both rules). */
const movable = (e: CalendarEntry) => (e.kind === "topic" && ["idea", "planned"].includes(e.state)) || (e.kind === "post" && !!e.scheduleId && ["scheduled", "missed", "failed", "dry_run"].includes(e.state));

export default function CalendarPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const B = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [view, setView] = useState<"month" | "agenda" | "queue">("month");
  const [channel, setChannel] = useState("");
  const [show, setShow] = useState({ plans: true, content: true, posts: true });
  const [moved, setMoved] = useState<Record<string, string>>({});   // optimistic: entry key → new yyyy-mm-dd
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string>();   // the day whose full list is showing
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const gridStart = useMemo(() => { const d = new Date(month); d.setDate(1 - ((d.getDay() + 6) % 7)); return d; }, [month]);   // Monday
  const gridEnd = new Date(gridStart.getTime() + 42 * DAY);
  const { data, error, loading, reload } = useApi<{ entries: CalendarEntry[]; unscheduled: CalendarEntry[] }>(`${B}/calendar?from=${encodeURIComponent(gridStart.toISOString())}&to=${encodeURIComponent(gridEnd.toISOString())}`);

  const dayOf = (e: CalendarEntry) => moved[e.key] ?? ymd(new Date(e.date));
  const visible = (e: CalendarEntry) => (!channel || e.channel === channel) && ((e.kind === "topic" && show.plans) || (e.kind === "content" && show.content) || (e.kind === "post" && show.posts));
  const entries = (data?.entries ?? []).filter(visible);
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of entries) byDay.set(dayOf(e), [...(byDay.get(dayOf(e)) ?? []), e]);
  const channels = [...new Set((data?.entries ?? []).map((e) => e.channel).filter(Boolean))] as string[];
  const counts = (data?.entries ?? []).reduce<Record<string, number>>((m, e) => ((m[e.state] = (m[e.state] ?? 0) + 1), m), {});
  const href = (e: CalendarEntry) => (e.contentItemId ? `/w/${workspaceId}/b/${brandId}/content/${e.contentItemId}` : e.campaignId ? `/w/${workspaceId}/b/${brandId}/campaigns/${e.campaignId}` : `/w/${workspaceId}/b/${brandId}/planner`);
  const todayKey = ymd(new Date());
  const byKey = new Map((data?.entries ?? []).map((e) => [e.key, e]));

  async function move(e: CalendarEntry, to: string) {
    if (!movable(e) || dayOf(e) === to) return;
    setMsg(undefined);
    setMoved((m) => ({ ...m, [e.key]: to }));
    try {
      if (e.kind === "post") {
        const old = new Date(e.date), next = new Date(`${to}T00:00:00`);
        next.setHours(old.getHours(), old.getMinutes(), 0, 0);   // keep the time of day
        await api(`${B}/schedules/${e.scheduleId}`, { method: "PATCH", body: JSON.stringify({ publishAt: next.toISOString() }) });
      } else {
        const topicId = e.key.replace("topic:", "");
        await api(`${B}/topics/${topicId}`, { method: "PATCH", body: JSON.stringify({ plannedFor: to }) });
      }
      setMsg({ text: `Moved “${e.title}” to ${new Date(`${to}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}.` });
      await reload();
    } catch (err) {
      setMsg({ err: true, text: `Couldn't move it: ${(err as Error).message}` });
    } finally {
      setMoved((m) => { const { [e.key]: _drop, ...rest } = m; return rest; });
    }
  }

  const chip = (e: CalendarEntry, compact = true) => {
    const st = STATE[e.state] ?? STATE.draft!;
    const can = movable(e);
    return (
      <div key={e.key} draggable={can} onDragStart={(ev) => { setDrag(e.key); ev.dataTransfer.setData("text/plain", e.key); ev.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
        className={cn("group flex items-stretch overflow-hidden rounded-[6px] border border-[var(--border)] bg-[var(--surface)] text-[11px] leading-tight shadow-[var(--shadow-1)]", can && "cursor-grab active:cursor-grabbing", drag === e.key && "opacity-40")}
        title={`${st.label}${e.accountName ? ` · ${e.accountName}` : ""}${e.error ? ` · ${e.error}` : ""}${can ? " · drag to reschedule" : ""}`}>
        <span aria-hidden className="w-1 shrink-0" style={{ background: st.bar }} />
        <Link href={href(e)} className="min-w-0 flex-1 truncate px-1.5 py-1 hover:bg-[var(--surface-2)]">
          {e.kind === "post" && <span className="tabular font-medium">{new Date(e.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} </span>}
          {e.channel && <span className="font-semibold capitalize">{e.channel} </span>}
          <span className="text-[var(--text-muted)]">{compact ? e.title.replace("[DEMO] ", "") : e.title}</span>
          <span className="sr-only"> — {st.label}</span>
        </Link>
        {can && <GripVertical size={12} aria-hidden className="my-auto mr-0.5 shrink-0 text-[var(--text-subtle)] opacity-0 group-hover:opacity-100" />}
      </div>
    );
  };

  const days = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getTime() + i * DAY));
  const agendaDays = [...byDay.keys()].sort();

  return (
    <div>
      <PageHeader eyebrow="Publishing" title="Calendar" description={view === "queue" ? <>Every post in time order. Times are shown in <strong>{TZ}</strong>.</> : <>Plans, drafts and scheduled posts in one place. Times are shown in <strong>{TZ}</strong>. Drag an item to move it, or use the date field in Agenda view.</>}
        actions={
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] p-0.5" role="group" aria-label="View">
            {([["month", "Month", CalendarDays], ["agenda", "Agenda", List], ["queue", "Queue", Send]] as const).map(([k, label, Icon]) => (
              <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={cn("inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-sm", view === k ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}><Icon size={15} aria-hidden />{label}</button>
            ))}
          </div>} />

      {view === "queue" ? <Queue workspaceId={workspaceId} brandId={brandId} /> : <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="h-9 w-9 px-0!" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={16} /></Button>
        <h2 className="font-display min-w-40 text-center text-lg font-semibold">{month.toLocaleString(undefined, { month: "long", year: "numeric" })}</h2>
        <Button variant="secondary" className="h-9 w-9 px-0!" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight size={16} /></Button>
        <Button variant="ghost" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
        <select className="ml-auto h-9 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel filter">
          <option value="">All channels</option>{channels.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {(["plans", "content", "posts"] as const).map((k) => (
          <label key={k} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm"><input type="checkbox" className="accent-[var(--accent)]" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{k === "plans" ? "Plans" : k === "content" ? "Drafts" : "Posts"}</label>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">{Object.entries(counts).map(([s, n]) => <Badge key={s} tone={STATE[s]?.tone ?? "neutral"}>{STATE[s]?.label ?? s} · {n}</Badge>)}</div>
      {msg && <p role="status" className={cn("mb-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]")}>{msg.text}</p>}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          {view === "month" ? (
            <div className="overflow-x-auto">
              <div className="grid min-w-[760px] grid-cols-7 gap-px overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--border)] shadow-[var(--shadow-1)]">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="eyebrow bg-[var(--surface)] px-2 py-2">{d}</div>)}
                {days.map((d) => {
                  // cancelled posts last, so they don't push live ones out of the four that show
                  const k = ymd(d), items = [...(byDay.get(k) ?? [])].sort((a, b) => Number(a.state === "cancelled") - Number(b.state === "cancelled")), inMonth = d.getMonth() === month.getMonth();
                  return (
                    <div key={k} onDragOver={(ev) => { if (drag) { ev.preventDefault(); setOver(k); } }} onDragLeave={() => setOver((o) => (o === k ? null : o))}
                      onDrop={(ev) => { ev.preventDefault(); const e = byKey.get(ev.dataTransfer.getData("text/plain")); setOver(null); setDrag(null); if (e) void move(e, k); }}
                      className={cn("min-h-[116px] p-1.5 transition-colors", inMonth ? "bg-[var(--surface)]" : "bg-[var(--bg)]", over === k && "bg-[var(--accent-soft)] outline outline-2 -outline-offset-2 outline-[var(--accent)]")}>
                      <div className={cn("mb-1 flex justify-end text-xs", k === todayKey ? "font-bold" : inMonth ? "text-[var(--text-muted)]" : "text-[var(--text-subtle)]")}>
                        <span className={cn(k === todayKey && "grid h-5 w-5 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)]")}>{d.getDate()}</span>
                      </div>
                      <div className="flex flex-col gap-1">
                        {(openDay === k ? items : items.slice(0, 4)).map((e) => chip(e))}
                        {items.length > 4 && <button type="button" aria-expanded={openDay === k} className="px-1 text-left text-[11px] text-[var(--accent)] hover:underline" onClick={() => setOpenDay(openDay === k ? undefined : k)}>{openDay === k ? "Show fewer" : `+${items.length - 4} more`}</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <Card className="p-0">
              {loading ? <div className="flex flex-col gap-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : agendaDays.length === 0 ? (
                <div className="p-6"><EmptyState title="Nothing in this view" body="Plan topics in a campaign, or change the filters." action={<Link href={`/w/${workspaceId}/b/${brandId}/campaigns`}><Button variant="secondary">Open campaigns</Button></Link>} /></div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {agendaDays.map((k) => (
                    <li key={k} className="grid gap-2 p-4 sm:grid-cols-[130px_1fr]">
                      <p className={cn("tabular text-sm font-semibold", k === todayKey && "text-[var(--accent)]")}>{new Date(`${k}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</p>
                      <ul className="flex flex-col gap-2">
                        {byDay.get(k)!.map((e) => (
                          <li key={e.key} className="flex flex-wrap items-center gap-2">
                            <div className="min-w-0 flex-1">{chip(e, false)}</div>
                            <Badge tone={STATE[e.state]?.tone ?? "neutral"}>{STATE[e.state]?.label ?? e.state}</Badge>
                            {movable(e) && <label className="flex items-center gap-1 text-xs text-[var(--text-muted)]">Move to<input type="date" value={k} onChange={(ev) => ev.target.value && void move(e, ev.target.value)} className="h-8 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-xs text-[var(--text)]" /></label>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {loading && view === "month" && <p className="mt-2 text-xs text-[var(--text-muted)]">Loading…</p>}
        </div>

        <Card className="flex h-fit flex-col gap-2 p-4">
          <h3 className="font-display text-base font-semibold">Not scheduled yet</h3>
          {(data?.unscheduled ?? []).filter(visible).length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nothing waiting.</p> : (
            <ul className="flex flex-col gap-1.5">{(data?.unscheduled ?? []).filter(visible).slice(0, 40).map((e) => <li key={e.key}>{chip(e, false)}</li>)}</ul>
          )}
          <p className="text-xs text-[var(--text-subtle)]">Delivery to a social network needs a connected channel (Settings → Channels). Until then plans and drafts are organised here, and publishing stays off.</p>
        </Card>
      </div>
      </>}
    </div>
  );
}
