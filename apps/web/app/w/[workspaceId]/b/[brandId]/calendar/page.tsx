"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, GripVertical, List, Send } from "lucide-react";
import type { CalendarEntry } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Segmented, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Queue } from "@/components/publish/Queue";
import { Spot } from "@/components/art/Spots";
import { channelDot, channelLabel } from "@/lib/channels";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";
const STATE: Record<string, { label: string; tone: Tone; bar: string }> = {
  idea: { label: "Idea", tone: "neutral", bar: "var(--border-strong)" },
  planned: { label: "Planned", tone: "neutral", bar: "var(--border-strong)" },
  draft: { label: "Draft", tone: "neutral", bar: "var(--text-subtle)" },
  in_review: { label: "In review", tone: "accent", bar: "var(--accent)" },
  changes_requested: { label: "Changes requested", tone: "warning", bar: "var(--warning)" },
  approved: { label: "Approved", tone: "success", bar: "var(--success)" },
  scheduled: { label: "Scheduled", tone: "neutral", bar: "var(--ink)" },
  publishing: { label: "Publishing", tone: "neutral", bar: "var(--ink)" },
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
  // a seven-column month is too tight on a phone: start there in Agenda (the Month tab is still one tap away)
  useEffect(() => { if (window.matchMedia("(max-width: 639px)").matches) setView("agenda"); }, []);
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
  const unscheduled = (data?.unscheduled ?? []).filter(visible);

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
        className={cn("group flex min-w-0 items-stretch overflow-hidden rounded-[8px] bg-[var(--surface)] text-xs leading-snug shadow-[inset_0_0_0_1px_var(--border)] transition-[opacity,box-shadow] duration-[var(--dur)] hover:shadow-[inset_0_0_0_1px_var(--border-strong)]",
          can && "cursor-grab active:cursor-grabbing", drag === e.key && "opacity-40", e.state === "cancelled" && "opacity-60")}
        title={`${e.title}${e.channel ? ` · ${channelLabel(e.channel)}` : ""} · ${st.label}${e.accountName ? ` · ${e.accountName}` : ""}${e.error ? ` · ${e.error}` : ""}${can ? " · drag to reschedule" : ""}`}>
        <span aria-hidden className="w-[3px] shrink-0" style={{ background: st.bar }} />
        <Link href={href(e)} className={cn("flex min-w-0 flex-1 items-start gap-1.5 px-1.5 py-1 hover:bg-[var(--surface-2)]", compact ? "" : "py-1.5")}>
          <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: channelDot(e.channel) }} />
          <span className={cn("min-w-0", compact ? "truncate" : "line-clamp-2")}>
            {e.kind === "post" && <span className="tabular font-medium">{new Date(e.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} </span>}
            {e.channel && <span className="sr-only">{channelLabel(e.channel)}: </span>}
            <span className={e.kind === "post" ? "text-[var(--text-muted)]" : "text-[var(--text)]"}>{compact ? e.title.replace("[DEMO] ", "") : e.title}</span>
            <span className="sr-only"> — {st.label}</span>
          </span>
        </Link>
        {can && <GripVertical size={12} aria-hidden className="my-auto mr-0.5 shrink-0 text-[var(--text-subtle)] opacity-0 transition-opacity duration-[var(--dur)] group-hover:opacity-100" />}
      </div>
    );
  };

  const days = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getTime() + i * DAY));
  const agendaDays = [...byDay.keys()].sort();
  const toggle = "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--surface)] px-3 text-[13px] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] transition-colors duration-[var(--dur)] has-[:checked]:font-medium has-[:checked]:text-[var(--text)] has-[:checked]:shadow-[var(--panel-sm)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--ring)]";

  return (
    <div>
      <PageHeader title="Calendar"
        description={view === "queue" ? <>Every post in time order. Times in <strong className="font-medium text-[var(--text)]">{TZ}</strong>.</> : <>Times in <strong className="font-medium text-[var(--text)]">{TZ}</strong>. Drag an item to move it, or pick a date in Agenda.</>}
        actions={
          <Segmented label="View" value={view} onChange={setView}
            options={([["month", "Month", CalendarDays], ["agenda", "Agenda", List], ["queue", "Queue", Send]] as const).map(([k, label, Icon]) => ({ value: k, label: <><Icon aria-hidden />{label}</> }))} />
        } />

      {view === "queue" ? <Queue workspaceId={workspaceId} brandId={brandId} /> : <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="secondary" className="w-10 px-0!" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={16} aria-hidden /></Button>
          <h2 className="font-display min-w-40 text-center text-[19px] font-semibold">{month.toLocaleString(undefined, { month: "long", year: "numeric" })}</h2>
          <Button variant="secondary" className="w-10 px-0!" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight size={16} aria-hidden /></Button>
        </div>
        <Button variant="ghost" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <select className="field h-10 w-auto" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel filter">
            <option value="">All channels</option>{channels.map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}
          </select>
          {(["plans", "content", "posts"] as const).map((k) => (
            <label key={k} className={toggle}><input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{k === "plans" ? "Plans" : k === "content" ? "Drafts" : "Posts"}</label>
          ))}
        </div>
      </div>
      {Object.keys(counts).length > 0 && (
        <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--text-muted)]">
          {Object.entries(counts).map(([s, n]) => (
            <span key={s} className={cn("inline-flex items-center gap-1.5", STATE[s]?.tone === "danger" && "text-[var(--danger)]")}>
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: STATE[s]?.bar ?? "var(--border-strong)" }} />{STATE[s]?.label ?? s} <span className="tabular font-medium text-[var(--text)]">{n}</span>
            </span>
          ))}
        </p>
      )}
      {msg && <p role="status" className={cn("mb-4 flex items-start gap-2 rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_11%,transparent)] text-[var(--success)]")}>{msg.err ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}</p>}
      {error && <p role="alert" className="mb-4 rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3.5 py-2.5 text-sm text-[var(--danger)]">The calendar couldn&apos;t be loaded: {error}</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          {view === "month" ? (
            loading && !data ? <Skeleton className="h-[640px] rounded-[16px]" /> : (<>
            {data && data.entries.length === 0 && (
              <Card className="mb-4 p-2">
                <EmptyState compact art={<Spot name="calendar" />} title="Nothing on the calendar this month" body="Plan topics in a campaign, or schedule a finished draft from Studio. Both show up here."
                  action={<Link href={`/w/${workspaceId}/b/${brandId}/campaigns`} className={buttonClass("secondary")}>Open campaigns</Link>} />
              </Card>
            )}
            <Card panel className={cn("overflow-x-auto p-[1.5px] transition-opacity duration-[var(--dur)]", loading && "opacity-70")} aria-busy={loading || undefined}>
              <div className="grid min-w-[760px] grid-cols-7 gap-px bg-[var(--border)]">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="bg-[var(--surface)] px-2.5 py-2 text-xs font-medium text-[var(--text-subtle)]">{d}</div>)}
                {days.map((d) => {
                  // cancelled posts last, so they don't push live ones out of the four that show
                  const k = ymd(d), items = [...(byDay.get(k) ?? [])].sort((a, b) => Number(a.state === "cancelled") - Number(b.state === "cancelled")), inMonth = d.getMonth() === month.getMonth();
                  const isToday = k === todayKey;
                  return (
                    <div key={k} onDragOver={(ev) => { if (drag) { ev.preventDefault(); setOver(k); } }} onDragLeave={() => setOver((o) => (o === k ? null : o))}
                      onDrop={(ev) => { ev.preventDefault(); const e = byKey.get(ev.dataTransfer.getData("text/plain")); setOver(null); setDrag(null); if (e) void move(e, k); }}
                      className={cn("relative flex min-h-[124px] flex-col gap-1.5 p-1.5 transition-colors duration-[var(--dur)]", inMonth ? "bg-[var(--surface)]" : "bg-[var(--bg)]",
                        isToday && "shadow-[inset_0_0_0_1.5px_var(--ink)]", over === k && "bg-[var(--accent-soft)] shadow-[inset_0_0_0_2px_var(--accent)]")}>
                      <div className="flex items-baseline justify-between px-1 pt-0.5">
                        {isToday ? <span className="text-xs font-medium text-[var(--accent-ink)]">Today</span> : <span />}
                        <span className={cn("tabular font-display text-[15px] font-semibold", isToday ? "text-[var(--accent-ink)]" : inMonth ? "text-[var(--text)]" : "text-[var(--text-subtle)]")}>{d.getDate()}</span>
                      </div>
                      <div className="flex flex-col gap-1">
                        {(openDay === k ? items : items.slice(0, 4)).map((e) => chip(e))}
                        {items.length > 4 && <button type="button" aria-expanded={openDay === k} className="min-h-6 rounded-[6px] px-1.5 text-left text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--surface-2)]" onClick={() => setOpenDay(openDay === k ? undefined : k)}>{openDay === k ? "Show fewer" : `+${items.length - 4} more`}</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
            </>)
          ) : (
            <Card panel className="p-0">
              {loading ? <div className="flex flex-col gap-3 p-5" aria-busy="true"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : agendaDays.length === 0 ? (
                <div className="p-2"><EmptyState compact art={<Spot name="calendar" />} title="Nothing in this view" body="Plan topics in a campaign, or change the filters." action={<Link href={`/w/${workspaceId}/b/${brandId}/campaigns`} className={buttonClass("secondary")}>Open campaigns</Link>} /></div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {agendaDays.map((k) => {
                    const isToday = k === todayKey;
                    const d = new Date(`${k}T12:00:00`);
                    return (
                      <li key={k} className="grid gap-3 p-4 sm:grid-cols-[120px_1fr] sm:p-5">
                        <p className={cn("flex items-baseline gap-2 sm:flex-col sm:gap-0", isToday && "text-[var(--accent-ink)]")}>
                          <span className="tabular font-display text-[22px] font-semibold leading-none">{d.getDate()}</span>
                          <span className={cn("text-[13px]", isToday ? "font-medium" : "text-[var(--text-muted)]")}>{isToday ? "Today" : d.toLocaleDateString(undefined, { weekday: "short", month: "short" })}</span>
                        </p>
                        <ul className="flex flex-col gap-2">
                          {byDay.get(k)!.map((e) => (
                            <li key={e.key} className="flex flex-wrap items-center gap-2">
                              <div className="min-w-0 flex-1 basis-48">{chip(e, false)}</div>
                              <Badge tone={STATE[e.state]?.tone ?? "neutral"}>{STATE[e.state]?.label ?? e.state}</Badge>
                              {movable(e) && <label className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">Move to<input type="date" value={k} onChange={(ev) => ev.target.value && void move(e, ev.target.value)} className="field field-sm w-auto" /></label>}
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}
        </div>

        <Card className="flex h-fit flex-col">
          <CardHeader title="Not scheduled yet" description={unscheduled.length ? `${unscheduled.length > 40 ? "40+" : unscheduled.length} without a date` : undefined} />
          {unscheduled.length === 0 ? (
            <p className="flex items-center gap-2 py-1 text-sm text-[var(--text-muted)]"><Check size={15} aria-hidden className="text-[var(--success)]" />Nothing waiting.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">{unscheduled.slice(0, 40).map((e) => <li key={e.key}>{chip(e, false)}</li>)}</ul>
          )}
          <p className="mt-4 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-subtle)]">Posting needs a connected channel (<Link href={`/w/${workspaceId}/settings/channels`} className="font-medium text-[var(--accent-ink)] hover:underline">Settings → Channels</Link>); until then publishing stays off.</p>
        </Card>
      </div>
      </>}
    </div>
  );
}
