"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkle } from "lucide-react";
import { addDays, mondayOf } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { channelDot, channelLabel } from "@/lib/channels";

type Topic = { id: string; title: string; channel: string | null; content_type: string; planned_for: string; status: string; campaign_id: string; campaign: { name: string } | null };
type PlanView = { topics: Topic[]; weeks: Array<{ weekStart: string; theme: string; focus: string }>; moments: Array<{ name: string; date: string; kind: string }>; strategy: { id: string; title: string } | null };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// a topic's progress shows in its outline: dashed while it is only an idea, solid and coloured as it moves on
const chip = (s: string) => (s === "done" ? "shadow-[inset_0_0_0_1px_var(--success)]" : s === "approved" ? "shadow-[inset_0_0_0_1px_var(--accent)]" : s === "failed" || s === "blocked" ? "shadow-[inset_0_0_0_1px_var(--danger)]" : s === "in_production" ? "shadow-[inset_0_0_0_1px_var(--info)]" : "border border-dashed border-[var(--border-strong)]");
const LEGEND: Array<[string, string]> = [["idea", "Idea"], ["approved", "Approved"], ["in_production", "Being written"], ["done", "Done"], ["failed", "Failed or blocked"]];
const label = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, opts);

export default function Planner() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [start, setStart] = useState(mondayOf(new Date().toISOString().slice(0, 10)));
  const end = addDays(start, 27);
  const { data } = useApi<PlanView>(`${base}/plan?from=${start}&to=${end}`);
  const [evName, setEvName] = useState("");
  const [evDate, setEvDate] = useState("");
  const [msg, setMsg] = useState("");
  const weeks = useMemo(() => [0, 1, 2, 3].map((i) => addDays(start, i * 7)), [start]);
  const today = new Date().toISOString().slice(0, 10);
  // dates are formatted in the viewer's locale: render them after mount so the server's own locale can't mismatch
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const empty = !!data && data.topics.length === 0 && data.moments.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Plan" title="Planner" description="Four weeks of planned topics from every campaign, with the festivals and dates they work around."
        art={<Spot name="notebook" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" className="w-10 px-0!" onClick={() => setStart(addDays(start, -28))} aria-label="Previous 4 weeks"><ChevronLeft size={16} aria-hidden /></Button>
            <span className="tabular min-w-36 text-center text-sm font-medium">{mounted ? <>{label(start, { day: "numeric", month: "short" })} – {label(end, { day: "numeric", month: "short", year: "numeric" })}</> : "\u00a0"}</span>
            <Button variant="secondary" className="w-10 px-0!" onClick={() => setStart(addDays(start, 28))} aria-label="Next 4 weeks"><ChevronRight size={16} aria-hidden /></Button>
            <Button variant="ghost" onClick={() => setStart(mondayOf(new Date().toISOString().slice(0, 10)))}>Today</Button>
          </div>
        } />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--text-muted)]">
        {data?.strategy && <span>Strategy: <Link href={`/w/${workspaceId}/b/${brandId}/strategy?s=${data.strategy.id}`} className="font-medium text-[var(--accent-ink)] hover:underline">{data.strategy.title}</Link></span>}
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-auto" aria-label="Outline key">
          {LEGEND.map(([s, l]) => <li key={s} className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("h-3 w-4 rounded-[4px]", chip(s))} />{l}</li>)}
        </ul>
      </div>

      {!data ? (
        <div className="flex flex-col gap-5" aria-busy="true">{[0, 1].map((i) => <Skeleton key={i} className="h-44 rounded-[16px]" />)}</div>
      ) : empty ? (
        <EmptyState art={<Spot name="calendar" />} title="Nothing planned in these four weeks" body="Topics appear here once a campaign or an active strategy plans them. Festivals and your own dates show up too."
          action={<><Link href={`/w/${workspaceId}/b/${brandId}/campaigns`} className={buttonClass("primary")}>Open campaigns</Link><Link href={`/w/${workspaceId}/b/${brandId}/strategy`} className={buttonClass("secondary")}>Open strategy</Link></>} />
      ) : weeks.map((w, wi) => {
        const theme = data.weeks.find((x) => x.weekStart === w);
        const count = data.topics.filter((t) => t.planned_for >= w && t.planned_for < addDays(w, 7)).length;
        const quiet = count === 0 && !data.moments.some((m) => m.date >= w && m.date < addDays(w, 7));
        return (
          <Card key={w} className={cn("flex flex-col gap-3 p-4 sm:p-5", wi < 6 && "rise")} style={{ "--i": wi } as React.CSSProperties}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-[17px] font-medium">Week of {label(w, { day: "numeric", month: "short" })}</h2>
              {theme?.theme && <span className="text-sm text-[var(--text-muted)]">{theme.theme}</span>}
              <span className="tabular ml-auto text-[13px] text-[var(--text-subtle)]">{count} topic{count === 1 ? "" : "s"}</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-7">
              {DAYS.map((d, i) => {
                const date = addDays(w, i);
                const items = data.topics.filter((t) => t.planned_for === date);
                const moments = data.moments.filter((m) => m.date === date);
                const isToday = date === today;
                return (
                  <div key={date} className={cn("flex flex-col gap-1.5 rounded-[12px] p-2.5 sm:min-h-32", isToday ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--bg)]", !items.length && !moments.length && "max-sm:hidden")}>
                    <div className="flex items-baseline justify-between text-xs text-[var(--text-subtle)]">
                      <span>{isToday ? "Today" : d}</span>
                      <span className={cn("tabular font-display text-[17px] font-medium", isToday ? "text-[var(--accent-ink)]" : "text-[var(--text)]")}>{Number(date.slice(8))}</span>
                    </div>
                    {moments.map((m) => <p key={m.name} className="flex items-start gap-1 text-xs font-medium text-[var(--accent-ink)]"><Sparkle size={12} aria-hidden className="mt-px shrink-0" />{m.name}</p>)}
                    <div className="flex flex-col gap-1">
                      {items.map((t) => (
                        <Link key={t.id} href={`/w/${workspaceId}/b/${brandId}/campaigns/${t.campaign_id}`} className={cn("flex gap-1.5 rounded-[8px] bg-[var(--surface)] px-2 py-1.5 text-xs leading-snug transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]", chip(t.status))} title={`${t.campaign?.name ?? ""} · ${t.status}`}>
                          <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: channelDot(t.channel) }} />
                          <span className="line-clamp-3 min-w-0"><span className="sr-only">{channelLabel(t.channel)}: </span>{t.title}<span className="sr-only"> ({t.status.replace("_", " ")})</span></span>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {quiet && <p className="text-[13px] text-[var(--text-subtle)] sm:hidden">Nothing planned this week</p>}
          </Card>
        );
      })}

      <Card className="flex flex-col gap-4">
        <CardHeader className="mb-0" title="Your important dates" description="Fixed national days are built in. Add festivals for the year (Ugadi, Diwali, Bathukamma…), store anniversaries and launches so strategies plan around them." />
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); api(`/workspaces/${workspaceId}/seasonal-events`, { method: "POST", body: JSON.stringify({ name: evName, onDate: evDate }) }).then(() => { setEvName(""); setEvDate(""); setMsg("Added."); }).catch((x: Error) => setMsg(x.message)); }}>
          <Input required placeholder="Name" value={evName} onChange={(e) => setEvName(e.target.value)} aria-label="Event name" className="min-w-0 flex-1 basis-48 sm:max-w-xs" />
          <Input required type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} aria-label="Event date" className="w-auto max-w-[12rem]" />
          <Button type="submit" variant="secondary">Add date</Button>
        </form>
        {msg && <p role="status" className={cn("text-[13px]", msg === "Added." ? "text-[var(--success)]" : "text-[var(--danger)]")}>{msg}</p>}
        {!!data?.moments.length && <div className="flex flex-wrap gap-2">{data.moments.map((m) => <Badge key={m.name + m.date} tone="accent">{label(m.date, { day: "numeric", month: "short" })} · {m.name}</Badge>)}</div>}
      </Card>
    </div>
  );
}
