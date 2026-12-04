"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, cn, jobTone } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";

type Job = { id: string; kind: string; status: string; progress: number; created_at: string; error: { message: string } | null; actual_credits: number | null };

/** What each kind of job is, in words; unknown kinds fall back to their name with the dots and underscores read out. */
const KIND: Record<string, string> = {
  "ads.draft": "Drafting an ad", "brand.extract": "Reading the brand's website", "campaign.review_window": "Campaign review window",
  "generate.blog": "Writing a blog post", "generate.image": "Making an image", "generate.social_post": "Writing a social post",
  "generate.transform": "Rewriting a draft", "generate.translation": "Translating a draft",
  "ingest.crawl_page": "Reading a web page", "ingest.document_page": "Reading a document", "ingest.media_minute": "Transcribing audio or video", "ingest.url": "Reading a link",
  "media.import_drive": "Importing from Google Drive", "media.probe": "Checking an uploaded file", "render.video_minute": "Rendering a video",
  "repurpose.digest": "Repurposing content", "research.competitor": "Researching a competitor", "research.keywords": "Researching keywords",
  "seo.article": "Writing an SEO article", "seo.brief": "Writing an SEO brief", "strategy.generate": "Building a strategy", "strategy.weekly_plan": "Planning the week",
  "system.self_test": "System check",
};
const words = (k: string) => { const s = k.replace(/[._]/g, " ").trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
const kindLabel = (k: string) => KIND[k] ?? words(k);
const STATUS: Record<string, string> = { queued: "Queued", running: "Running", succeeded: "Done", failed: "Failed", cancelled: "Cancelled", cancelling: "Cancelling" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Jobs() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, reload, error } = useApi<{ data: Job[] }>(`/workspaces/${workspaceId}/jobs?limit=50`);
  const [cancelling, setCancelling] = useState<string>();
  const [failed, setFailed] = useState<{ id: string; text: string }>();

  // Live updates: RLS limits Realtime rows to jobs this user may read.
  useEffect(() => {
    const ch = supabase()
      .channel(`jobs:${workspaceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "generation_jobs", filter: `workspace_id=eq.${workspaceId}` }, () => void reload())
      .subscribe();
    return () => {
      void supabase().removeChannel(ch);
    };
  }, [workspaceId, reload]);

  const cancel = async (j: Job) => {
    setCancelling(j.id);
    setFailed(undefined);
    try {
      await api(`/workspaces/${workspaceId}/jobs/${j.id}/cancel`, { method: "POST" });
      await reload();
    } catch (e) {
      setFailed({ id: j.id, text: `Couldn't cancel this job: ${(e as Error).message}` });
    } finally {
      setCancelling(undefined);
    }
  };

  const list = data?.data ?? [];
  const live = list.filter((j) => j.status === "queued" || j.status === "running").length;

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Activity" art={<Spot name="kettle" />}
        description={data && live > 0 ? `${live} ${live === 1 ? "job is" : "jobs are"} running or waiting. This list updates by itself.` : "Drafts, imports, renders and checks this workspace has run. This list updates by itself."} />

      {error && <p role="alert" className="mb-5 max-w-3xl rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)]">The activity couldn&apos;t be loaded: {error}</p>}

      {!data && !error && (
        <Card className="flex max-w-4xl flex-col gap-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-4"><div className="flex-1 space-y-2"><div aria-hidden className="skeleton h-4 w-1/3" /><div aria-hidden className="skeleton h-3 w-1/4" /></div><div aria-hidden className="skeleton hidden h-2 w-40 sm:block" /><div aria-hidden className="skeleton h-6 w-20" /></div>)}
        </Card>
      )}

      {data && list.length === 0 && (
        <EmptyState art={<Spot name="kettle" />} title="Nothing has run yet" body="Drafts written with AI, website reads, imports and video renders show up here while they run, with what each one cost." />
      )}

      {list.length > 0 && (
        <Card className="max-w-4xl p-0">
          <ul className="divide-y divide-[var(--border)]">
            {list.map((j, i) => {
              const active = j.status === "queued" || j.status === "running";
              return (
                <li key={j.id} className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6", i < 6 && "rise")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium" title={j.kind}>{kindLabel(j.kind)}</p>
                    <p className="text-[13px] text-[var(--text-subtle)]">
                      <span className="tabular">{when(j.created_at)}</span>
                      {j.actual_credits != null && <> · <span className="tabular">{j.actual_credits}</span> credits</>}
                    </p>
                    {j.error && <p className="mt-1 text-[13px] text-[var(--danger)]">{j.error.message}</p>}
                    {failed?.id === j.id && <p role="alert" className="mt-1 text-[13px] text-[var(--danger)]">{failed.text}</p>}
                  </div>
                  <div className="flex items-center gap-3 sm:contents">
                    <div className="min-w-0 flex-1 sm:w-40 sm:flex-none">{active || j.status === "cancelling" ? <ProgressBar value={j.progress} label={`${kindLabel(j.kind)}: ${Math.round(j.progress)}%`} /> : <ProgressBar value={j.status === "succeeded" ? 100 : j.progress} tone={j.status === "succeeded" ? "success" : "warning"} label={`${kindLabel(j.kind)}: ${STATUS[j.status] ?? j.status}`} />}</div>
                    <div className="w-24 shrink-0 sm:text-right"><Badge tone={jobTone(j.status)}>{STATUS[j.status] ?? j.status}</Badge></div>
                    {active ? (
                      <Button variant="ghost" size="sm" className="shrink-0" disabled={cancelling === j.id} onClick={() => void cancel(j)}>{cancelling === j.id ? "Cancelling…" : "Cancel"}</Button>
                    ) : <span aria-hidden className="hidden w-[68px] shrink-0 sm:block" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
