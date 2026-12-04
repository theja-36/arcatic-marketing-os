"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarRange, Plus, TriangleAlert } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { MugguTrack } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";
import { channelDot, channelLabel } from "@/lib/channels";

type Campaign = { id: string; name: string; status: string; starts_on: string | null; ends_on: string | null; goal: string | null; channels: string[]; topicCounts: Record<string, number>; plan_key: string | null; brief?: { theme?: string } };
const statusTone = (s: string) => (s === "active" ? "success" : s === "paused" ? "warning" : s === "cancelled" ? "danger" : s === "completed" ? "neutral" : "accent");
const fmt = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : null);
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");

function timing(c: Campaign) {
  if (!c.starts_on) return "No dates set";
  const today = new Date().toISOString().slice(0, 10);
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  if (today < c.starts_on) return `Starts in ${days(today, c.starts_on)} day${days(today, c.starts_on) === 1 ? "" : "s"}`;
  if (c.ends_on && today > c.ends_on) return "Ended";
  return c.ends_on ? `${days(today, c.ends_on)} day${days(today, c.ends_on) === 1 ? "" : "s"} left` : "Running";
}

// a portfolio, not a spreadsheet: wide and narrow cards alternate on large screens
const span = (i: number) => (i % 4 === 0 || i % 4 === 3 ? "lg:col-span-7" : "lg:col-span-5");

export default function Campaigns() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const here = `/w/${workspaceId}/b/${brandId}`;
  const list = useApi<{ data: Campaign[] }>(`${base}/campaigns`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canEdit = ["owner", "admin", "editor"].includes(ws.data?.role ?? "");
  const create = canEdit ? <Link href={`${here}/campaigns/new`} className={buttonClass("primary")}><Plus size={16} aria-hidden />New campaign</Link> : undefined;

  return (
    <div>
      <PageHeader eyebrow="Plan" title="Campaigns" description="Each campaign connects a brief, a weekly cadence, topics, drafts and their review status."
        art={<Spot name="kite-tree" />} actions={create} />
      {list.loading && !list.data && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12" aria-busy="true">
          {[0, 1, 2].map((i) => <Skeleton key={i} className={cn("h-60 rounded-[16px]", span(i))} />)}
        </div>
      )}
      {list.data?.data.length === 0 && (
        <EmptyState art={<Spot name="kites" />} title="No campaigns yet" body="Build one step by step, or activate a strategy to create all of its campaigns."
          action={<>{create}<Link href={`${here}/strategy`} className={buttonClass("secondary")}>Open strategy</Link></>} />
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-12">
        {list.data?.data.map((c, i) => {
          const t = c.topicCounts ?? {};
          const total = Object.entries(t).filter(([k]) => k !== "dropped").reduce((a, [, b]) => a + b, 0);
          const making = (t.in_production ?? 0) + (t.done ?? 0);
          const done = t.done ?? 0;
          const progressed = making;
          const reached = total === 0 ? 0 : done > 0 ? 3 : making > 0 ? 2 : 1;
          const dates = fmt(c.starts_on) && `${fmt(c.starts_on)} – ${fmt(c.ends_on) ?? "open-ended"}`;
          return (
            <Link key={c.id} href={`${here}/campaigns/${c.id}`} className={cn("group min-w-0 rounded-[16px]", span(i), i < 6 && "rise")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
              <Card interactive className="flex h-full flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-[19px] font-medium leading-snug group-hover:underline">{c.name}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--text-muted)]">
                      <CalendarRange size={14} aria-hidden className="text-[var(--text-subtle)]" />
                      {[dates, timing(c), c.plan_key === "__always_on" && "always-on"].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Badge tone={statusTone(c.status)}>{sentence(c.status)}</Badge>
                </div>
                {(c.goal || c.brief?.theme) && <p className="line-clamp-2 text-sm text-[var(--text)]">{c.goal ?? c.brief?.theme}</p>}
                <div className="mt-auto flex flex-col gap-3">
                  <MugguTrack stages={[{ label: "Planned", count: total }, { label: "In production", count: making }, { label: "Done", count: done }]} done={reached} />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-muted)]">
                    <span className="tabular">{progressed}/{total} topics in production or done</span>
                    {t.blocked ? <span className="inline-flex items-center gap-1 text-[var(--danger)]"><TriangleAlert size={13} aria-hidden />{t.blocked} blocked</span> : null}
                    {c.channels.length > 0 && (
                      <span className="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        {c.channels.map((ch) => <span key={ch} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(ch) }} />{channelLabel(ch)}</span>)}
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
