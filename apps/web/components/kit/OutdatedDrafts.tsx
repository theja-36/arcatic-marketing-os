"use client";
import Link from "next/link";
import { useState } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { BulkRewrite } from "@/components/content/BulkRewrite";
import { TABS } from "./fields";

type Row = { id: string; title: string | null; status: string; changed: string[] };
const LABELS = new Map(TABS.flatMap((t) => t.fields ?? []).map((f) => [f.path, f.label]));
const label = (id: string) => LABELS.get(id) ?? (id.startsWith("audiences") ? "Audiences" : id.startsWith("offers") ? "Offers" : id);

/** Drafts the AI wrote with brand details that have changed since. `version` reloads it after an approval. */
export function OutdatedDrafts({ workspaceId, brandId, version, canRewrite }: { workspaceId: string; brandId: string; version: string; canRewrite: boolean }) {
  const list = useApi<{ data: Row[] }>(`/workspaces/${workspaceId}/brands/${brandId}/content/outdated?kit=${version}`);
  const [open, setOpen] = useState(false);
  const rows = list.data?.data ?? [];
  if (!rows.length) return null;
  if (open) return <BulkRewrite workspaceId={workspaceId} brandId={brandId} ids={rows.map((r) => r.id)} title="Bring drafts up to date" defaultFocus="Use the current brand details." onClose={() => { setOpen(false); void list.reload(); }} />;
  return (
    <section className="rise flex flex-col gap-4 rounded-[16px] bg-[color-mix(in_srgb,var(--warning)_6%,var(--surface))] p-5 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--warning)_28%,transparent)] sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]"><TriangleAlert size={18} /></span>
        <div className="min-w-0">
          <h2 className="font-display text-[17px] font-medium leading-tight text-[var(--text)]">{rows.length} draft{rows.length === 1 ? " was" : "s were"} written with older brand details</h2>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">Each one lists the details that have changed since it was written.</p>
        </div>
      </div>
      <ul className="divide-y divide-[var(--border)] rounded-[12px] bg-[var(--surface)] px-3.5 shadow-[inset_0_0_0_1px_var(--border)]">
        {rows.slice(0, 8).map((r) => (
          <li key={r.id} className="flex flex-col gap-0.5 py-2.5 text-sm sm:flex-row sm:items-baseline sm:gap-2">
            <Link href={`/w/${workspaceId}/b/${brandId}/content/${r.id}`} className="truncate font-medium leading-6 text-[var(--text)] hover:text-[var(--accent-ink)] hover:underline">{r.title ?? "Untitled"}</Link>
            <span className="min-w-0 text-[13px] text-[var(--text-muted)]">{r.status.replace("_", " ")} · changed since: {[...new Set(r.changed.map(label))].join(", ")}</span>
          </li>
        ))}
        {rows.length > 8 && <li className="py-2.5 text-[13px] text-[var(--text-muted)]">and {rows.length - 8} more.</li>}
      </ul>
      {canRewrite && <div><Button type="button" variant="secondary" onClick={() => setOpen(true)}><RefreshCw size={16} aria-hidden />Review cost and rewrite</Button></div>}
    </section>
  );
}
