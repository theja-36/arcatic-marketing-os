"use client";
import { useParams } from "next/navigation";
import { Badge, Card, PageHeader, Skeleton } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";

import { noteClass } from "../parts";

type Row = { key: string; label: string; status: "configured" | "local_only" | "not_configured"; detail: string; affects: string; setup: string };

const TONE = { configured: "success", local_only: "warning", not_configured: "danger" } as const;
const TEXT = { configured: "Configured", local_only: "Local only", not_configured: "Not configured" } as const;
const ORDER = { not_configured: 0, local_only: 1, configured: 2 } as const;

/** Honest status of every external provider: what is connected, what is local-only, what is off and what that switches off. */
export default function Integrations() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, error } = useApi<{ data: Row[] }>(`/workspaces/${workspaceId}/providers`);
  const rows = data?.data ?? [];
  const off = rows.filter((r) => r.status === "not_configured").length;
  const count = (s: Row["status"]) => rows.filter((r) => r.status === s).length;
  // what is switched off comes first, so the gaps are the first thing read
  const sorted = [...rows].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <div>
      <PageHeader title="Integrations"
        description={<>What this environment is connected to. <strong className="font-medium text-[var(--text)]">Not configured</strong> means off; nothing fakes it.</>} />

      {error && <p role="alert" className={noteClass(true, "mb-5")}>The integrations couldn&apos;t be checked: {error}</p>}

      {data && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 text-[var(--text-muted)]">{off} of {rows.length} are not configured.</span>
          {count("configured") > 0 && <Badge tone="success">{count("configured")} configured</Badge>}
          {count("local_only") > 0 && <Badge tone="warning">{count("local_only")} local only</Badge>}
          {off > 0 && <Badge tone="danger">{off} not configured</Badge>}
        </div>
      )}

      <Card className="max-w-4xl p-0">
        {!data && !error && (
          <div className="flex flex-col gap-4 p-5 sm:p-6">{[0, 1, 2, 3].map((i) => <div key={i} className="flex flex-col gap-2"><div aria-hidden className="skeleton h-5 w-1/3" /><Skeleton className="h-4" /></div>)}</div>
        )}
        <ul className="divide-y divide-[var(--border)]">
          {sorted.map((r, i) => (
            <li key={r.key} className="rise flex flex-col gap-2 px-5 py-4 sm:px-6" style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-display text-[16px] font-semibold leading-tight">{r.label}</h2>
                <Badge tone={TONE[r.status]}>{TEXT[r.status]}</Badge>
              </div>
              <p className="text-sm leading-relaxed">{r.detail}</p>
              <dl className="flex flex-col gap-1 text-[13px] leading-relaxed">
                <div><dt className="inline font-medium text-[var(--text)]">Powers: </dt><dd className="inline text-[var(--text-muted)]">{r.affects}</dd></div>
                {r.status === "not_configured" && (
                  <div><dt className="inline font-medium text-[var(--text)]">To enable: </dt><dd className="inline text-[var(--text-muted)]">{r.setup}</dd></div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
