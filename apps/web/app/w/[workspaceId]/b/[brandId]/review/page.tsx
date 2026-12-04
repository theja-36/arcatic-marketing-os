"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { celebrate } from "@/components/art/Celebrate";
import { Spot } from "@/components/art/Spots";
import { DECIDED_LABEL, Submission, type Decision } from "@/components/review/Submission";

type Row = {
  id: string; status: string; created_at: string; due_at: string | null; decided_at: string | null; version: number | null;
  requested_by_name: string | null; reviewer_name: string | null;
  checks: { passed: boolean; errors: number; warnings: number } | null;
  item: { id: string; title: string | null; type: string; channel: string | null } | null;
};
const SAID: Record<Decision, string> = { approved: "Approved", changes_requested: "Changes requested for", rejected: "Rejected" };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
// docs/29 rule 8: approved success · changes requested warning; a rejection is a hard no
const decidedTone = (s: string) => (s === "approved" ? "success" : s === "changes_requested" ? "warning" : "danger");

export default function Review() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [tab, setTab] = useState<"pending" | "decided">("pending");
  const [selected, setSelected] = useState<string>();
  const [said, setSaid] = useState<string>();
  const { data, error, loading, reload } = useApi<{ data: Row[] }>(`${base}/approvals?status=${tab}`);
  // right after switching tabs the previous tab's rows are still held until the new ones arrive
  const rows = data?.data.filter((a) => a.item && (a.status === "pending") === (tab === "pending")) ?? [];
  // on a wide screen the first one is open; on a phone the list stays until one is picked
  const open = rows.find((r) => r.id === selected)?.id ?? rows[0]?.id;

  const show = (next: "pending" | "decided") => { setTab(next); setSelected(undefined); setSaid(undefined); };
  const decided = (decision: Decision, title: string) => {
    setSaid(`${SAID[decision]} “${title}”.`);
    setSelected(undefined);
    // the server has recorded it by now: an approval is worth a few petals
    if (decision === "approved") celebrate();
    void reload();
  };

  return (
    <div>
      <PageHeader eyebrow="Studio" title="Review" description="Approve drafts, or send them back with a note on what to change." />

      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex gap-1 rounded-[12px] bg-[var(--surface-2)] p-1" role="group" aria-label="Which reviews to show">
            {([["pending", "Waiting"], ["decided", "Decided"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => show(k)}
                className={cn("inline-flex h-9 items-center rounded-[9px] px-4 text-sm font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ring)]",
                  tab === k ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{label}</button>
            ))}
          </div>
          {tab === "pending" && data && !loading && rows.length > 0 && <p className="tabular text-[13px] text-[var(--text-subtle)]">{plural(rows.length, "draft")} waiting</p>}
        </div>
        <p role="status" className="flex items-center gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--success)_11%,var(--surface))] px-4 py-2.5 text-sm text-[var(--text)] empty:hidden">
          {said && <><CircleCheck size={16} aria-hidden className="shrink-0 text-[var(--success)]" />{said}</>}
        </p>

        {error ? <p role="alert" className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)]">The review list couldn’t be loaded: {error}</p>
          : !data || (loading && !rows.length) ? (
            <div aria-busy="true" className="grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start">
              <Card className="flex flex-col gap-4 p-4">{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-5 w-32" /><Skeleton className="h-3 w-1/2" /></div>)}</Card>
              <div className="hidden flex-col gap-4 lg:flex"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-40 rounded-[16px]" /><Skeleton className="h-64 rounded-[16px]" /></div>
            </div>
          )
          : !rows.length ? (tab === "pending"
            ? <EmptyState art={<Spot name="stamp" />} title="Nothing waiting for review" body="Drafts submitted for approval show up here." />
            : <EmptyState art={<Spot name="ledger" />} title="No decisions yet" body="Approved, rejected and sent-back drafts are listed here." />)
          : (
            <div className="grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start">
              <Card className={cn("overflow-hidden p-0", selected && "hidden lg:block")}>
                <ul className="divide-y divide-[var(--border)]">
                  {rows.map((a, i) => {
                    const on = a.id === open;
                    return (
                      <li key={a.id} className={i < 6 ? "rise" : undefined} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                        <button type="button" aria-current={on ? "true" : undefined} onClick={() => setSelected(a.id)}
                          className={cn("relative flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors duration-[var(--dur)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ring)]",
                            on ? "lg:bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")}>
                          {on && <span aria-hidden className="absolute inset-y-3 left-0 hidden w-[3px] rounded-r-full bg-[var(--accent)] lg:block" />}
                          <span className="truncate font-medium">{a.item!.title ?? "Untitled"}</span>
                          <span className="flex flex-wrap items-center gap-1.5">
                            {a.item!.channel && <span className="inline-flex items-center gap-1.5 pr-1 text-xs text-[var(--text-muted)]"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(a.item!.channel) }} />{channelLabel(a.item!.channel)}</span>}
                            {tab === "decided" ? <Badge tone={decidedTone(a.status)}>{DECIDED_LABEL[a.status] ?? a.status}</Badge>
                              : a.checks && <Badge tone={!a.checks.passed ? "danger" : a.checks.warnings ? "warning" : "success"}>{!a.checks.passed ? plural(a.checks.errors, "error") : a.checks.warnings ? plural(a.checks.warnings, "warning") : "checks pass"}</Badge>}
                            {tab === "pending" && a.due_at && Date.parse(a.due_at) < Date.now() && <Badge tone="danger">overdue</Badge>}
                          </span>
                          <span className="text-xs text-[var(--text-subtle)]">
                            {tab === "decided"
                              ? `${a.reviewer_name ? `${a.reviewer_name} · ` : ""}${a.decided_at ? new Date(a.decided_at).toLocaleString() : ""}`
                              : `${a.requested_by_name ? `${a.requested_by_name} · ` : ""}${new Date(a.created_at).toLocaleString()}`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
              <div className={cn("min-w-0 flex-col gap-3", selected ? "flex" : "hidden lg:flex")}>
                {selected && <Button variant="ghost" size="sm" className="self-start px-2! lg:hidden" onClick={() => setSelected(undefined)}><ArrowLeft size={15} aria-hidden />All reviews</Button>}
                {open && <Submission key={open} workspaceId={workspaceId} brandId={brandId} base={base} contentBase={`/w/${workspaceId}/b/${brandId}/content`} approvalId={open} onDecided={decided} />}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
