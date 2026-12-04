"use client";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { STATUS_LABEL } from "@/components/services/format";
import { Wordmark } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

type Ops = { totals: Record<string, number>; workload: Array<{ user_id: string; display_name: string; role: string; active_requests: number; overdue: number; utilisation: number; max_active: number }>; requests: Array<{ id: string; title: string; brand_name: string; status: string; sla: string; assignee_name: string | null; due_at: string | null; credits_held: number; hold_expires_at: string | null; holds_lost: number }> };
type Row = { id: string; title: string; status: string; due_at: string | null; brandName: string | null; offering_key: string; revisions_used: number; assignee_id: string | null };

const SCOPES = [["queue", "Needs triage / QA"], ["open", "All open"], ["mine", "Mine"], ["all", "Everything"], ["ops", "Operations"]] as const;
const th = "pb-2 font-normal";
const Shell = ({ children }: { children: React.ReactNode }) => (
  <main id="main" className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
    <div className="flex items-center gap-2 text-[13px] text-[var(--text-subtle)]"><Wordmark /><span aria-hidden>·</span><span>Service team</span></div>
    {children}
  </main>
);

/** Arcatic service team: managers triage and review; specialists work on what's assigned to them. */
export default function Desk() {
  const me = useApi<{ role: "manager" | "specialist"; display_name: string }>("/desk/me");
  const [scope, setScope] = useState<"queue" | "mine" | "open" | "all" | "ops">("mine");
  const effective = me.data?.role === "manager" ? scope : "mine";
  const list = useApi<{ data: Row[] }>(me.data && effective !== "ops" ? `/desk/requests?scope=${effective}` : null);
  const ops = useApi<Ops>(me.data?.role === "manager" && scope === "ops" ? "/desk/ops" : null);
  // only a refusal means "not staff"; a failing server must not say that
  if (me.error && (me.status === undefined || me.status >= 500)) return <Shell><h1 className="font-display text-[28px] font-semibold leading-tight">Service desk</h1><p role="alert" className="rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_var(--border)]">The service desk couldn&rsquo;t be loaded. Reload to try again.</p></Shell>;
  if (me.error) return <Shell><h1 className="sr-only">Service desk</h1><EmptyState art={<Spot name="key" />} title="Service desk" body="This area is for Arcatic's service team." /></Shell>;
  const now = Date.now();
  const rows = list.data?.data ?? [];
  return (
    <Shell>
      <div className="[&>header]:mb-0">
        <PageHeader title="Service desk" description="Customer requests: triage, make, check, deliver."
          actions={me.data && <span className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--surface)] py-1 pl-1 pr-3 text-[13px] shadow-[inset_0_0_0_1px_var(--border)]"><Avatar name={me.data.display_name} size={26} /><span className="font-medium">{me.data.display_name}</span><Badge>{me.data.role}</Badge></span>} />
      </div>
      {me.loading && !me.data && <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-10 w-80" /><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>}
      {me.data?.role === "manager" && (
        <div role="tablist" className="-mb-1 flex gap-1 overflow-x-auto border-b border-[var(--border)] text-sm">
          {SCOPES.map(([s, label]) => (
            <button key={s} type="button" role="tab" aria-selected={scope === s} onClick={() => setScope(s)}
              className={cn("relative inline-flex min-h-10 items-center whitespace-nowrap px-3 font-medium transition-colors duration-[var(--dur)]",
                scope === s ? "text-[var(--text)] after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{label}</button>
          ))}
        </div>
      )}

      {scope === "ops" && ops.loading && !ops.data && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
      {scope === "ops" && ops.data && (
        <div className="flex flex-col gap-5 text-sm">
          <Card className="overflow-hidden p-0">
            <dl className="grid grid-cols-2 gap-px bg-[var(--border)] sm:grid-cols-4">
              {([["Open", ops.data.totals.open], ["Unassigned", ops.data.totals.unassigned], ["Overdue", ops.data.totals.overdue], ["Due < 24 h", ops.data.totals.dueSoon], ["Awaiting customer", ops.data.totals.awaitingCustomer], ["Credits on hold", ops.data.totals.creditsHeld], ["Holds expiring ≤ 7 d", ops.data.totals.holdsExpiringWithin7Days], ["Holds lost", ops.data.totals.holdsLost]] as const).map(([l, v]) => {
                const bad = (l === "Overdue" || l === "Holds lost") && Number(v) > 0;
                return (
                  <div key={l} className="bg-[var(--surface)] px-4 py-3.5">
                    <dt className="text-xs text-[var(--text-subtle)]">{l}</dt>
                    <dd className={cn("tabular font-display text-2xl font-semibold leading-tight", bad && "text-[var(--danger)]")}>{v}</dd>
                  </div>
                );
              })}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Workload" />
            <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
              <table className="w-full min-w-[520px]"><thead><tr className="text-left text-[13px] text-[var(--text-subtle)]"><th className={th}>Person</th><th className={th}>Role</th><th className={cn(th, "text-right")}>Active</th><th className={cn(th, "text-right")}>Overdue</th><th className={cn(th, "w-40 pl-4")}>Capacity used</th></tr></thead>
                <tbody className="border-t border-[var(--border)]">{ops.data.workload.map((w) => (
                  <tr key={w.user_id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className="py-2"><span className="inline-flex items-center gap-2"><Avatar name={w.display_name} size={24} />{w.display_name}</span></td><td className="py-2 text-[var(--text-muted)]">{w.role}</td>
                    <td className="tabular py-2 text-right">{w.active_requests}/{w.max_active}</td><td className={cn("tabular py-2 text-right", w.overdue > 0 && "font-medium text-[var(--danger)]")}>{w.overdue}</td>
                    <td className="py-2 pl-4"><span className="flex items-center gap-2"><span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-3)]"><span className={cn("block h-full w-full origin-left rounded-full", w.utilisation >= 100 ? "bg-[var(--danger)]" : w.utilisation >= 80 ? "bg-[var(--warning)]" : "bg-[var(--success)]")} style={{ transform: `scaleX(${Math.min(100, w.utilisation) / 100})` }} /></span><span className="tabular w-10 text-right">{w.utilisation}%</span></span></td>
                  </tr>
                ))}</tbody></table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Open requests · SLA and holds" />
            <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
              <table className="w-full min-w-[720px]"><thead><tr className="text-left text-[13px] text-[var(--text-subtle)]"><th className={th}>Request</th><th className={th}>SLA</th><th className={th}>Assignee</th><th className={th}>Due</th><th className={cn(th, "pr-3 text-right")}>Held</th><th className={cn(th, "pl-3")}>Hold expires</th></tr></thead>
                <tbody className="border-t border-[var(--border)]">{ops.data.requests.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--border)] transition-colors duration-[var(--dur)] last:border-b-0 hover:bg-[var(--surface-2)]">
                    <td className="py-2 pr-3"><Link className="font-medium hover:underline" href={`/desk/${r.id}`}>{r.title}</Link> <span className="text-xs text-[var(--text-subtle)]">{r.brand_name}</span></td>
                    <td className="py-2"><Badge tone={r.sla === "overdue" ? "danger" : r.sla === "due_soon" ? "warning" : "neutral"}>{r.sla.replace(/_/g, " ")}</Badge></td><td className="py-2">{r.assignee_name ?? "—"}</td><td className="py-2 text-xs text-[var(--text-muted)]">{r.due_at ? new Date(r.due_at).toLocaleString() : "—"}</td>
                    <td className="tabular py-2 pr-3 text-right">{r.credits_held}</td><td className={cn("py-2 pl-3 text-xs", r.holds_lost > 0 ? "font-medium text-[var(--danger)]" : "text-[var(--text-muted)]")}>{r.holds_lost > 0 ? "lost" : r.hold_expires_at ? new Date(r.hold_expires_at).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}</tbody></table>
            </div>
          </Card>
        </div>
      )}

      {scope !== "ops" && me.data && (
        list.loading && !list.data ? <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
          : rows.length === 0 ? <EmptyState compact art={<Spot name="chai" />} title="Nothing here" body="No requests in this view right now." /> : (
          <Card className="p-1.5">
            <ul className="flex flex-col">
              {rows.map((r, i) => {
                const late = r.due_at && Date.parse(r.due_at) < now && !["delivered", "approved", "cancelled"].includes(r.status);
                return (
                  <li key={r.id} className={cn(i > 0 && "border-t border-[var(--border)]")}>
                    <Link href={`/desk/${r.id}`} className="group flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] px-3 py-2.5 text-sm transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                      <span className="min-w-0 flex-1"><span className="font-medium group-hover:underline">{r.title}</span> <span className="text-xs text-[var(--text-subtle)]">{r.brandName}</span></span>
                      <Badge tone={r.status === "in_review" || r.status === "submitted" ? "warning" : "neutral"}>{STATUS_LABEL[r.status] ?? r.status}</Badge>
                      {r.revisions_used > 0 && <Badge>revision {r.revisions_used}</Badge>}
                      {r.due_at && <span className={cn("tabular text-xs", late ? "font-medium text-[var(--danger)]" : "text-[var(--text-muted)]")}>{late ? "overdue · " : "due "}{new Date(r.due_at).toLocaleString()}</span>}
                      <ChevronRight size={15} aria-hidden className="hidden shrink-0 text-[var(--text-subtle)] sm:block" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )
      )}
    </Shell>
  );
}
