"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@arcatic/ui";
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
    <Card className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-semibold">{rows.length} draft{rows.length === 1 ? " was" : "s were"} written with older brand details</h2>
      <ul className="flex flex-col gap-1 text-sm">
        {rows.slice(0, 8).map((r) => (
          <li key={r.id}>
            <Link href={`/w/${workspaceId}/b/${brandId}/content/${r.id}`} className="font-medium hover:underline">{r.title ?? "Untitled"}</Link>
            <span className="text-[var(--text-muted)]"> · {r.status.replace("_", " ")} · changed since: {[...new Set(r.changed.map(label))].join(", ")}</span>
          </li>
        ))}
        {rows.length > 8 && <li className="text-[var(--text-muted)]">and {rows.length - 8} more.</li>}
      </ul>
      {canRewrite && <div><Button type="button" variant="secondary" onClick={() => setOpen(true)}>Review cost and rewrite</Button></div>}
    </Card>
  );
}
