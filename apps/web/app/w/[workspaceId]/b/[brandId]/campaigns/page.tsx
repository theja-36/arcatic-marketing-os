"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, Skeleton } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";

type Campaign = { id: string; name: string; status: string; starts_on: string | null; ends_on: string | null; goal: string | null; channels: string[]; topicCounts: Record<string, number>; plan_key: string | null; brief?: { theme?: string } };
const statusTone = (s: string) => (s === "active" ? "success" : s === "paused" ? "warning" : s === "cancelled" ? "danger" : s === "completed" ? "neutral" : "accent");
const fmt = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : null);

function timing(c: Campaign) {
  if (!c.starts_on) return "No dates set";
  const today = new Date().toISOString().slice(0, 10);
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  if (today < c.starts_on) return `Starts in ${days(today, c.starts_on)} day${days(today, c.starts_on) === 1 ? "" : "s"}`;
  if (c.ends_on && today > c.ends_on) return "Ended";
  return c.ends_on ? `${days(today, c.ends_on)} day${days(today, c.ends_on) === 1 ? "" : "s"} left` : "Running";
}

export default function Campaigns() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const list = useApi<{ data: Campaign[] }>(`${base}/campaigns`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canEdit = ["owner", "admin", "editor"].includes(ws.data?.role ?? "");
  const create = canEdit ? <Link href={`/w/${workspaceId}/b/${brandId}/campaigns/new`}><Button><Plus size={16} aria-hidden />New campaign</Button></Link> : undefined;

  return (
    <div>
      <PageHeader eyebrow="Plan" title="Campaigns" description="Each campaign connects a brief, a weekly cadence, topics, drafts and their review status."
        actions={create} />
      {list.loading && !list.data && <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>}
      {list.data?.data.length === 0 && <EmptyState title="No campaigns yet" body="Build one step by step, or activate a strategy to create all of its campaigns." action={create} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {list.data?.data.map((c) => {
          const t = c.topicCounts ?? {};
          const total = Object.entries(t).filter(([k]) => k !== "dropped").reduce((a, [, b]) => a + b, 0);
          const progressed = (t.done ?? 0) + (t.in_production ?? 0);
          return (
            <Link key={c.id} href={`/w/${workspaceId}/b/${brandId}/campaigns/${c.id}`} className="group min-w-0">
              <Card className="flex h-full flex-col gap-3 transition group-hover:border-[var(--accent)] group-hover:shadow-[var(--shadow-2)]">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold leading-snug">{c.name}</h2>
                  <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                </div>
                <p className="text-sm text-[var(--text-muted)]">{[fmt(c.starts_on) && `${fmt(c.starts_on)} – ${fmt(c.ends_on) ?? "open-ended"}`, timing(c), c.plan_key === "__always_on" && "always-on"].filter(Boolean).join(" · ")}</p>
                {(c.goal || c.brief?.theme) && <p className="text-sm">{c.goal ?? c.brief?.theme}</p>}
                <div className="mt-auto">
                  <ProgressBar value={total ? (progressed / total) * 100 : 0} />
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span className="tabular font-medium text-[var(--text)]">{progressed}/{total} topics in production or done</span>
                    {t.blocked ? <span className="text-[var(--danger)]">{t.blocked} blocked</span> : null}
                    <span className="ml-auto capitalize">{c.channels.join(" · ")}</span>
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
