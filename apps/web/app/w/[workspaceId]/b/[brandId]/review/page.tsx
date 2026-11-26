"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { channelName } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { BrandTabs } from "@/components/BrandTabs";
import { DECIDED_LABEL, Submission, type Decision } from "@/components/review/Submission";

type Row = {
  id: string; status: string; created_at: string; due_at: string | null; decided_at: string | null; version: number | null;
  requested_by_name: string | null; reviewer_name: string | null;
  checks: { passed: boolean; errors: number; warnings: number } | null;
  item: { id: string; title: string | null; type: string; channel: string | null } | null;
};
const SAID: Record<Decision, string> = { approved: "Approved", changes_requested: "Changes requested for", rejected: "Rejected" };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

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
  const decided = (decision: Decision, title: string) => { setSaid(`${SAID[decision]} “${title}”.`); setSelected(undefined); void reload(); };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Review</h1>
        <div className="mt-3"><BrandTabs workspaceId={workspaceId} brandId={brandId} /></div>
      </div>
      <div className="flex gap-2" role="group" aria-label="Which reviews to show">
        <Button variant={tab === "pending" ? "primary" : "secondary"} aria-pressed={tab === "pending"} onClick={() => show("pending")}>Waiting</Button>
        <Button variant={tab === "decided" ? "primary" : "secondary"} aria-pressed={tab === "decided"} onClick={() => show("decided")}>Decided</Button>
      </div>
      <p role="status" className="text-sm text-[var(--success)] empty:hidden">{said}</p>

      {error ? <p role="alert" className="text-sm text-[var(--danger)]">The review list couldn’t be loaded: {error}</p>
        : !data || (loading && !rows.length) ? <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        : !rows.length ? (tab === "pending"
          ? <EmptyState title="Nothing waiting for review" body="Drafts submitted for approval show up here." />
          : <EmptyState title="No decisions yet" body="Approved, rejected and sent-back drafts are listed here." />)
        : (
          <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
            <Card className={cn("overflow-hidden p-0", selected && "hidden lg:block")}>
              <ul className="divide-y divide-[var(--border)]">
                {rows.map((a) => (
                  <li key={a.id}>
                    <button type="button" aria-current={a.id === open ? "true" : undefined} onClick={() => setSelected(a.id)}
                      className={cn("flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-[var(--surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ring)]", a.id === open && "lg:bg-[var(--accent-soft)]")}>
                      <span className="truncate font-medium">{a.item!.title ?? "Untitled"}</span>
                      <span className="flex flex-wrap items-center gap-1">
                        {a.item!.channel && <Badge>{channelName(a.item!.channel)}</Badge>}
                        {tab === "decided" ? <Badge tone={a.status === "approved" ? "success" : "danger"}>{DECIDED_LABEL[a.status] ?? a.status}</Badge>
                          : a.checks && <Badge tone={!a.checks.passed ? "danger" : a.checks.warnings ? "warning" : "success"}>{!a.checks.passed ? plural(a.checks.errors, "error") : a.checks.warnings ? plural(a.checks.warnings, "warning") : "checks pass"}</Badge>}
                        {tab === "pending" && a.due_at && Date.parse(a.due_at) < Date.now() && <Badge tone="danger">overdue</Badge>}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {tab === "decided"
                          ? `${a.reviewer_name ? `${a.reviewer_name} · ` : ""}${a.decided_at ? new Date(a.decided_at).toLocaleString() : ""}`
                          : `${a.requested_by_name ? `${a.requested_by_name} · ` : ""}${new Date(a.created_at).toLocaleString()}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
            <div className={cn("min-w-0 flex-col gap-3", selected ? "flex" : "hidden lg:flex")}>
              {selected && <Button variant="ghost" className="h-8 self-start px-2 lg:hidden" onClick={() => setSelected(undefined)}>← All reviews</Button>}
              {open && <Submission key={open} workspaceId={workspaceId} brandId={brandId} base={base} contentBase={`/w/${workspaceId}/b/${brandId}/content`} approvalId={open} onDecided={decided} />}
            </div>
          </div>
        )}
    </div>
  );
}
