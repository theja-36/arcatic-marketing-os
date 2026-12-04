"use client";
import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";

type V = { id: string; version: number; status: string; origin: string; note: string | null; completeness: number; changed_fact_ids: string[]; created_at: string; approved_at: string | null };

export function History({ base, onChanged }: { base: string; onChanged: () => void }) {
  const versions = useApi<{ data: V[]; activeVersionId: string | null }>(`${base}/kit/versions`);
  const context = useApi<{ hash: string; tokenEstimate: number; version: number; data: unknown }>(`${base}/context`);
  const [msg, setMsg] = useState("");
  const restore = async (v: number) => {
    try {
      await api(`${base}/kit/versions/${v}/restore`, { method: "POST" });
      setMsg(`Restored version ${v} as a new draft.`);
      onChanged();
      await versions.reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const rows = versions.data?.data ?? [];
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader title="Versions" description="Every save makes a new version. Restoring one copies it into a new draft; nothing is lost." />
        {msg && <p role="status" className="mb-4 rounded-[10px] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)]">{msg}</p>}
        {versions.loading && !versions.data ? (
          <div className="space-y-4" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-3 w-3 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>
        ) : versions.error ? (
          <p role="alert" className="text-sm text-[var(--danger)]">Versions couldn&apos;t be loaded: {versions.error}</p>
        ) : rows.length === 0 ? (
          <EmptyState compact art={<Spot name="ledger" />} title="No versions yet" body="Save the Brand Kit once and its first version appears here." />
        ) : (
          <ol className="relative">
            {rows.map((v, i) => {
              const active = v.status === "approved";
              return (
                <li key={v.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < rows.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 h-full w-px bg-[var(--border-strong)]" />}
                  <span aria-hidden className={cn("relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full", active ? "bg-[var(--accent)] shadow-[0_0_0_4px_var(--accent-soft)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_2px_var(--border-strong)]")} />
                  <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text)]">Version {v.version} <span className="font-normal text-[var(--text-muted)]">· {v.origin.replace("_", " ")} · {new Date(v.created_at).toLocaleString()}</span></p>
                      <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{v.note ?? `${v.changed_fact_ids.length} change(s)`} · <span className="tabular">{v.completeness}%</span> complete</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {v.status === "approved" && <Badge tone="success">active</Badge>}
                      {v.status === "superseded" && <Badge>previously approved</Badge>}
                      {v.status === "draft" && <Badge tone="neutral">draft</Badge>}
                      <Button variant="ghost" size="sm" onClick={() => restore(v.version)}><Undo2 size={14} aria-hidden />Restore</Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      <Card className="min-w-0 lg:col-span-5 lg:self-start">
        <CardHeader title="Brand Context sent to the AI" description={context.data ? `From approved version ${context.data.version} · ~${context.data.tokenEstimate} tokens · ${context.data.hash.slice(0, 12)}` : undefined} />
        {context.loading && !context.data ? <Skeleton className="h-40" /> : context.data ? (
          <pre className="max-h-96 overflow-auto rounded-[12px] bg-[var(--bg)] p-3.5 text-xs leading-relaxed text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">{JSON.stringify(context.data.data, null, 2)}</pre>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">Approve a version to create the Brand Context that content generation uses.</p>
        )}
      </Card>
    </div>
  );
}
