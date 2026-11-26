"use client";
import { useParams } from "next/navigation";
import { Badge, Card } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";

type Row = { key: string; label: string; status: "configured" | "local_only" | "not_configured"; detail: string; affects: string; setup: string };

const TONE = { configured: "success", local_only: "warning", not_configured: "danger" } as const;
const TEXT = { configured: "Configured", local_only: "Local only", not_configured: "Not configured" } as const;

/** Honest status of every external provider: what is connected, what is local-only, what is off and what that switches off. */
export default function Integrations() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, error } = useApi<{ data: Row[] }>(`/workspaces/${workspaceId}/providers`);
  const rows = data?.data ?? [];
  const off = rows.filter((r) => r.status === "not_configured").length;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Integrations</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          What this environment is actually connected to. Anything marked <strong>Not configured</strong> is switched off. Nothing simulates it, and the features that depend on it say so instead of pretending.
          {data && <> {off} of {rows.length} are not configured.</>}
        </p>
      </div>
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
      <div className="grid gap-3">
        {rows.map((r) => (
          <Card key={r.key}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{r.label}</p>
              <Badge tone={TONE[r.status]}>{TEXT[r.status]}</Badge>
            </div>
            <p className="mt-1 text-sm">{r.detail}</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]"><span className="font-medium">Powers:</span> {r.affects}</p>
            {r.status === "not_configured" && <p className="mt-1 text-sm text-[var(--text-muted)]"><span className="font-medium">To enable:</span> {r.setup}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
