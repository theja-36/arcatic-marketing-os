"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check, Lightbulb, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { Spot } from "@/components/art/Spots";
import { pctFmt } from "@/components/analytics/Stat";

type Insight = { id: string; kind: string; title: string; body: string; evidence: Record<string, unknown>; confidence: number | null; guidance: string | null; applies_to: { channel?: string }; status: string; updated_at: string };
type Quality = { template: string; model: string; items: number; reviewed: number; firstPassApprovalRate: number | null; editRate: number; rejectRate: number | null; avgRegenerations: number; avgEngagementScore: number | null; published: number };
type Learning = { periodDays: number; signals: Record<string, number>; editClasses: Record<string, number>; quality: Quality[]; learningsInUse: Array<{ id: string; title: string; guidance: string }> };
const KIND: Record<string, string> = { recommendation: "Recommendation", trend: "Trend", top_content: "Top post", underperformer: "Underperformer", voice_refinement: "Voice refinement", anomaly: "Anomaly", ai_quality: "AI quality" };
const SIGNAL: Record<string, string> = { edit: "Edits to AI drafts", approve: "Approvals", reject: "Rejections", request_changes: "Changes requested", regenerate: "Regenerations", rating: "Ratings", manual_note: "Notes", engagement_outcome: "Posts scored on engagement", publish_failure: "Publish failures", insight_accept: "Insights accepted", insight_dismiss: "Insights dismissed" };
const STATUS = [["", "Open"], ["accepted", "Accepted"], ["dismissed", "Dismissed"]] as const;

export default function InsightsPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [status, setStatus] = useState<"" | "accepted" | "dismissed">("");
  const list = useApi<{ data: Insight[] }>(`${base}/insights${status ? `?status=${status}` : ""}`);
  const learning = useApi<Learning>(`${base}/learning`);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  async function act(id: string, fn: () => Promise<string>) {
    setBusy(id);
    setMsg(undefined);
    try { setMsg({ text: await fn() }); await Promise.all([list.reload(), learning.reload()]); }
    catch (e) { setMsg({ err: true, text: (e as Error).message }); }
    finally { setBusy(""); }
  }
  const accept = (i: Insight) => act(i.id, async () => {
    const r = await api<{ usedInGeneration: boolean; kit: { baseVersion: number; ops: unknown[] } | null }>(`${base}/insights/${i.id}/accept`, { method: "POST" });
    if (r.kit?.ops.length) {
      await api(`${base}/kit/ops`, { method: "POST", body: JSON.stringify({ baseVersion: r.kit.baseVersion, ops: r.kit.ops, note: `From insight: ${i.title}`.slice(0, 300) }) });
      await api(`${base}/insights/${i.id}/applied`, { method: "POST" });
      return "Saved as a Brand Kit draft. Approve it in Brand Kit to use it in generation.";
    }
    return r.usedInGeneration ? "Accepted. New drafts for matching content will follow it." : "Accepted.";
  });
  const items = list.data?.data ?? [];
  const L = learning.data;
  const signals = L ? Object.entries(L.signals) : [];
  const topSignal = Math.max(1, ...signals.map(([, n]) => n));

  return (
    <div>
      <PageHeader eyebrow="Insights" title="Recommendations" description="Suggestions drawn from your results and from how your team edits and reviews drafts. Nothing is applied automatically."
        art={<Spot name="parrot" />}
        actions={<Button variant="secondary" onClick={() => void act("refresh", async () => { await api(`${base}/insights/refresh`, { method: "POST" }); return "Recalculating in the background; refresh in a minute."; })}><RefreshCw size={16} aria-hidden />Recalculate</Button>} />

      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3 rounded-[14px] bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><Lightbulb size={17} /></span>
          <p className="min-w-0">
            Insights come from your published posts, website and ad figures, and from how your team edits and reviews drafts. Each one shows its evidence.
            Nothing changes how Arcatic writes until someone accepts it: accepted guidance is added to future prompts, and vocabulary changes go through a Brand Kit draft for approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex gap-1 rounded-[12px] bg-[var(--surface-2)] p-1" role="group" aria-label="Show">
            {STATUS.map(([k, l]) => (
              <button key={k} type="button" onClick={() => setStatus(k)} aria-pressed={status === k}
                className={cn("inline-flex h-8 items-center rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)]",
                  status === k ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{l}</button>
            ))}
          </div>
          {msg && <p className={cn("rounded-[10px] px-3 py-1.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}
        </div>

        {list.loading && !list.data ? (
          <div className="grid gap-5 lg:grid-cols-2" aria-busy="true">{[0, 1].map((i) => <Card key={i} className="space-y-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-5 w-3/4" /><Skeleton className="h-16" /></Card>)}</div>
        ) : items.length === 0 ? (
          <EmptyState art={<Spot name="plant" />} title="No insights yet" body="They appear once there are enough published posts with figures (at least 8 per channel for recommendations) or enough reviewed drafts." />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {items.map((i, n) => (
              <Card key={i.id} className={cn("flex flex-col gap-3", n < 6 && "rise")} style={{ "--i": n } as React.CSSProperties}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={i.kind === "underperformer" ? "warning" : i.kind === "voice_refinement" ? "accent" : "neutral"}>{KIND[i.kind] ?? i.kind}</Badge>
                  {i.applies_to?.channel && <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(i.applies_to.channel) }} />{channelLabel(i.applies_to.channel)}</span>}
                  {(i.evidence as { demo?: boolean }).demo && <Badge tone="warning">sample, not from real data</Badge>}
                  {i.status !== "new" && <Badge tone={i.status === "dismissed" ? "neutral" : "success"}>{i.status}</Badge>}
                  {i.confidence != null && <span className="tabular ml-auto text-xs text-[var(--text-subtle)]">confidence {Math.round(i.confidence * 100)}%</span>}
                </div>
                <div>
                  <h3 className="font-display text-[17px] font-medium leading-snug">{i.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">{i.body}</p>
                </div>
                {i.guidance && (
                  <blockquote className="rounded-[12px] border-l-[3px] border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed">
                    <span className="font-medium">If accepted, future drafts get: </span>“{i.guidance}”
                  </blockquote>
                )}
                {"contentItemId" in i.evidence && <Link href={`/w/${workspaceId}/b/${brandId}/content/${String(i.evidence.contentItemId)}`} className="inline-flex items-center gap-1 self-start text-[13px] font-medium text-[var(--accent-ink)] hover:underline">Open the post<ArrowRight size={13} aria-hidden /></Link>}
                <details className="text-[13px]">
                  <summary className="cursor-pointer select-none font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Evidence</summary>
                  <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-[10px] bg-[var(--surface-2)] p-3 font-mono text-xs leading-relaxed">{JSON.stringify(i.evidence, null, 2)}</pre>
                </details>
                {i.status === "new" && (["recommendation", "voice_refinement", "trend"].includes(i.kind)) && (
                  <div className="mt-auto flex gap-2 border-t border-[var(--border)] pt-3">
                    <Button size="sm" disabled={!!busy} onClick={() => void accept(i)}><Check size={14} aria-hidden />{i.kind === "voice_refinement" && !i.guidance ? "Propose Brand Kit change" : "Accept"}</Button>
                    <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void act(i.id, async () => { await api(`${base}/insights/${i.id}/dismiss`, { method: "POST" }); return "Dismissed; it won't be raised again."; })}>Dismiss</Button>
                  </div>
                )}
                {i.status === "accepted" && i.guidance && <Button variant="ghost" size="sm" className="self-start" disabled={!!busy} onClick={() => void act(i.id, async () => { await api(`${base}/insights/${i.id}/dismiss`, { method: "POST" }); return "No longer used in generation."; })}>Stop using</Button>}
              </Card>
            ))}
          </div>
        )}

        {learning.loading && !L && <Card aria-busy="true"><Skeleton className="mb-4 h-5 w-48" /><Skeleton className="h-24" /></Card>}
        {L && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader title="Feedback collected" description={`Last ${L.periodDays} days`} />
              {signals.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No feedback yet.</p> : (
                <ul className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
                  {signals.map(([k, n]) => (
                    <li key={k} className="flex flex-col gap-1">
                      <span className="flex justify-between gap-2"><span className="text-[var(--text-muted)]">{SIGNAL[k] ?? k}</span><span className="tabular font-medium">{n}</span></span>
                      <span aria-hidden className="h-1 overflow-hidden rounded-full bg-[var(--surface-3)]"><span className="block h-full w-full origin-left rounded-full bg-[var(--text-subtle)] opacity-60" style={{ transform: `scaleX(${n / topSignal})` }} /></span>
                    </li>
                  ))}
                </ul>
              )}
              {Object.keys(L.editClasses).length > 0 && <p className="mt-4 text-[13px] text-[var(--text-muted)]">Most common edits: {Object.entries(L.editClasses).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} (${n})`).join(", ")}</p>}
            </Card>
            <Card className="lg:col-span-5">
              <CardHeader title="Learnings in use" />
              {L.learningsInUse.length === 0 ? <p className="text-sm leading-relaxed text-[var(--text-muted)]">None yet. Accepted recommendations with guidance appear here and are added to new drafts.</p> :
                <ul className="flex flex-col gap-2 text-sm">{L.learningsInUse.map((x) => <li key={x.id} className="flex gap-2.5 rounded-[10px] bg-[var(--bg)] px-3 py-2.5 leading-relaxed"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--success)]" />{x.guidance}</li>)}</ul>}
            </Card>
            <Card className="lg:col-span-12">
              <CardHeader title="AI drafts by prompt and model" description="The same scores are attached to each generation in Langfuse (when configured) to compare prompt and model versions." />
              {L.quality.length === 0 ? <p className="text-sm text-[var(--text-muted)]">No AI-generated drafts in this period.</p> : (
                <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead><tr className="text-left text-[13px] text-[var(--text-subtle)]"><th className="pb-2 font-normal">Prompt</th><th className="pb-2 font-normal">Model</th><th className="pb-2 text-right font-normal">Drafts</th><th className="pb-2 text-right font-normal">Approved as written</th><th className="pb-2 text-right font-normal">Edited</th><th className="pb-2 text-right font-normal">Regenerations / draft</th><th className="pb-2 text-right font-normal">Engagement vs channel</th></tr></thead>
                    <tbody className="border-t border-[var(--border)]">{L.quality.map((q) => (
                      <tr key={`${q.template}${q.model}`} className="border-b border-[var(--border)] last:border-b-0">
                        <td className="py-2.5 pr-3 font-medium">{q.template}</td><td className="py-2.5 pr-3 text-[13px] text-[var(--text-muted)]">{q.model}</td><td className="tabular py-2.5 text-right">{q.items}</td>
                        <td className="tabular py-2.5 text-right">{q.firstPassApprovalRate == null ? "—" : `${pctFmt(q.firstPassApprovalRate)} of ${q.reviewed}`}</td>
                        <td className="tabular py-2.5 text-right">{pctFmt(q.editRate)}</td><td className="tabular py-2.5 text-right">{q.avgRegenerations.toFixed(1)}</td>
                        <td className="tabular py-2.5 text-right">{q.avgEngagementScore == null ? "—" : `${q.avgEngagementScore >= 0 ? "+" : ""}${Math.round(q.avgEngagementScore * 100)}% (${q.published})`}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
