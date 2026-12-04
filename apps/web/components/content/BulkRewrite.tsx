"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Estimate } from "@arcatic/core";
import { Check, Wand2, X } from "lucide-react";
import { Button, Card, Input, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { costLabel, shortCost } from "@/lib/credits";
import { ProviderNotice } from "@/components/ProviderNotice";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";

type Row = { id: string; title: string | null; status: string; cost?: Estimate; note?: string; skipped?: string };
type Outcome = { id: string; job?: { id: string }; skipped?: string; error?: { message: string } };
const LIMIT = 50;

/** Preview, price and start a rewrite of several drafts. Nothing is spent until the button is pressed. */
export function BulkRewrite({ workspaceId, brandId, ids, title = "Rewrite drafts", defaultFocus = "", onClose, onStarted }: {
  workspaceId: string; brandId: string; ids: string[]; title?: string; defaultFocus?: string; onClose: () => void; onStarted?: () => void;
}) {
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const price = useAiPrice(workspaceId);
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`/workspaces/${workspaceId}/providers`);
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const [preview, setPreview] = useState<{ data: Row[]; total: Estimate }>();
  const [focus, setFocus] = useState(defaultFocus);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Map<string, string>>();
  const [err, setErr] = useState("");
  const wanted = ids.slice(0, LIMIT).join(",");

  useEffect(() => {
    let stale = false;
    setPreview(undefined); setDone(undefined); setErr("");
    if (!wanted) return;
    api<{ data: Row[]; total: Estimate }>(`${base}/content/bulk-regenerate/preview`, { method: "POST", body: JSON.stringify({ ids: wanted.split(",") }) })
      .then((r) => { if (!stale) setPreview(r); })
      .catch((e: Error) => { if (!stale) setErr(e.message); });
    return () => { stale = true; };
  }, [base, wanted]);

  const ready = preview?.data.filter((r) => r.cost) ?? [];

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await api<{ data: Outcome[] }>(`${base}/content/bulk-regenerate`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ ids: ready.map((x) => x.id), ...(focus.trim() && { focus: focus.trim() }) }) });
      const told = new Map(r.data.map((o) => [o.id, o.job ? "Started" : o.error?.message ?? o.skipped ?? "Not started"]));
      setDone(new Map(ready.map((x) => [x.id, told.get(x.id) ?? "Not started"])));
      onStarted?.();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  return (
    <Card className="rise flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><Wand2 size={18} /></span>
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-medium leading-tight">{title}</h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[var(--text-muted)]">The AI writes its own blocks again using the approved Brand Kit. Blocks you wrote or locked stay as they are, and approved drafts are left alone.</p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}><X size={15} aria-hidden />Close</Button>
      </div>
      <ProviderNotice workspaceId={workspaceId} need="ai" what="Rewriting with AI" />
      {ids.length > LIMIT && <p className="text-sm text-[var(--warning)]">Only the first {LIMIT} of {ids.length} drafts are listed. Run this again for the rest.</p>}
      {!preview && !err && wanted && (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-[13px] text-[var(--text-muted)]">Working out what this would cost…</p>
          <Skeleton className="h-10" /><Skeleton className="h-10" />
        </div>
      )}
      {!wanted && <p className="text-sm text-[var(--text-muted)]">There are no drafts to rewrite.</p>}
      {preview && (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] bg-[var(--bg)] text-sm shadow-[inset_0_0_0_1px_var(--border)]">
          {preview.data.map((r) => (
            <li key={r.id} className="flex flex-col gap-0.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <Link href={`/w/${workspaceId}/b/${brandId}/content/${r.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{r.title ?? "Untitled"}</Link>
              <span className={r.cost ? "tabular text-[var(--text)]" : "text-[13px] text-[var(--text-muted)]"}>{done?.get(r.id) ?? (r.cost ? shortCost(price(r.cost)) : r.skipped)}</span>
              {r.note && !done && <span className="text-xs text-[var(--warning)]">{r.note}</span>}
            </li>
          ))}
        </ul>
      )}
      {preview && !done && (
        <>
          <p className="text-sm">{ready.length ? <><span className="font-medium">{ready.length} draft{ready.length === 1 ? "" : "s"}</span>, {costLabel(price(preview.total))}.</> : "None of these can be rewritten."}</p>
          {ready.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input value={focus} maxLength={1000} onChange={(e) => setFocus(e.target.value)} placeholder="Direction for all of them (optional), e.g. mention free delivery" aria-label="Direction for the rewrite" />
              <Button type="button" className="shrink-0" disabled={busy || aiOff || !providers.data} onClick={run}>{busy ? "Starting…" : `Rewrite ${ready.length}`}</Button>
            </div>
          )}
        </>
      )}
      {done && <p role="status" className="flex items-center gap-2 rounded-[10px] bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] px-3 py-2 text-sm"><Check size={16} aria-hidden className="shrink-0 text-[var(--success)]" />Started drafts update when their jobs finish, and go back to draft for review.</p>}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
    </Card>
  );
}
