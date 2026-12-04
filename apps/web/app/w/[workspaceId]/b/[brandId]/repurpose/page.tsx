"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { LANGUAGES } from "@arcatic/core";
import { ArrowRight, Check, CircleX, Hourglass, Link2, Plus } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, PageHeader, Select, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { ProviderNotice } from "@/components/ProviderNotice";
import { Spot } from "@/components/art/Spots";
import { JobProgress } from "@/components/plan/JobProgress";

type Output = { id: string; label: string; type: string; channel?: string; cost: { estimate: number; max: number } };
type Source = { id: string; type: string; title: string; url: string | null; status: string };
type Run = {
  id: string; source_ref: { kind: string; title: string; url?: string | null; sourceType?: string | null }; status: string; created_at: string; generation_job_id: string | null;
  outputs: Array<{ outputId: string; status: string; contentItemId?: string; error?: string }>; digest: { summary: string; key_points: Array<{ point: string }> } | null;
};
const KIND: Record<string, string> = { url: "Web page", crawl: "Website", file: "Document", text: "Text", media: "Video / audio", drive: "Google Drive" };
const tone = (s: string) => (s === "succeeded" ? "success" : s === "failed" ? "danger" : s === "partial" ? "warning" : s === "running" || s === "queued" ? "accent" : "neutral");
/** A step's title with its number in a small round tile. */
const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <span className="flex items-center gap-2.5">
    <span aria-hidden className="tabular grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-display text-sm font-medium text-[var(--accent-ink)]">{n}</span>
    {children}
  </span>
);

function Repurpose() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const project = useSearchParams().get("project");
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const price = useAiPrice(workspaceId);
  const opts = useApi<{ outputs: Output[]; digestCost: { estimate: number; max: number }; sources: Source[]; content: Array<{ id: string; type: string; title: string | null }> }>(`${base}/repurpose/options`);
  const runs = useApi<{ data: Run[] }>(`${base}/repurpose`);
  const projects = useApi<{ data: Array<{ id: string; name: string }> }>(`${base}/projects`);
  const brand = useApi<{ languages: string[] }>(base);
  const [pick, setPick] = useState<{ kind: "source" | "content"; id: string } | null>(null);
  const [outputs, setOutputs] = useState<string[]>(["instagram_post", "linkedin_post", "x_thread", "blog", "newsletter"]);
  const [language, setLanguage] = useState("");
  const [projectId, setProjectId] = useState(project ?? "");
  const [url, setUrl] = useState("");
  const [job, setJob] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  useEffect(() => { if (!language && brand.data?.languages?.[0]) setLanguage(brand.data.languages[0]); }, [brand.data, language]);
  useEffect(() => {
    const ch = supabase().channel(`repurpose:${brandId}`).on("postgres_changes", { event: "*", schema: "public", table: "repurpose_runs", filter: `brand_id=eq.${brandId}` }, () => void runs.reload()).subscribe();
    return () => void supabase().removeChannel(ch);
  }, [brandId]);  // eslint-disable-line react-hooks/exhaustive-deps

  const o = opts.data;
  const cost = useMemo(() => {
    if (!o) return null;
    const sel = o.outputs.filter((x) => outputs.includes(x.id));
    return { estimate: o.digestCost.estimate + sel.reduce((s, x) => s + x.cost.estimate, 0), max: o.digestCost.max + sel.reduce((s, x) => s + x.cost.max, 0) };
  }, [o, outputs]);
  const ready = (o?.sources ?? []).filter((s) => s.status === "ready");
  const pending = (o?.sources ?? []).filter((s) => s.status === "pending" || s.status === "processing");

  async function addUrl(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(undefined);
    try {
      await api(`${base}/sources`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ type: "url", url, tags: [], visibility: "brand" }) });
      setUrl("");
      setMsg({ text: "Reading the page into Knowledge… it appears below when ready (usually under a minute)." });
      setTimeout(() => void opts.reload(), 15_000);
    } catch (e) { setMsg({ err: true, text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function start() {
    if (!pick) return;
    setBusy(true); setMsg(undefined);
    try {
      const r = await api<{ job: { id: string } }>(`${base}/repurpose`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ ...(pick.kind === "source" ? { sourceId: pick.id } : { contentItemId: pick.id }), outputs, language, projectId: projectId || null }) });
      setJob(r.job.id);
      void runs.reload();
    } catch (e) { setMsg({ err: true, text: e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits." : (e as Error).message }); } finally { setBusy(false); }
  }
  const choice = (kind: "source" | "content", id: string, title: string, sub: string) => (
    <label key={id} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-[background-color,box-shadow] duration-[var(--dur)] ease-[var(--ease)]",
      pick?.id === id ? "bg-[var(--accent-soft)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "hover:bg-[var(--surface-2)]")}>
      <input type="radio" name="src" checked={pick?.id === id} onChange={() => setPick({ kind, id })} />
      <span className="min-w-0 flex-1 truncate font-medium">{title}</span><span className="shrink-0 text-xs capitalize text-[var(--text-subtle)]">{sub}</span>
    </label>
  );
  const label = (id: string) => o?.outputs.find((y) => y.id === id)?.label ?? id;
  const list = runs.data?.data ?? [];

  return (
    <div>
      <PageHeader title="Repurpose" art={<Spot name="lamps" />}
        description="One video, document, web page or article becomes many channel-specific pieces. Arcatic reads the source once, then writes each piece from it; every piece links back to the source and cites the passages it used." />
      <div className="flex flex-col gap-5">
        <ProviderNotice workspaceId={workspaceId} need="ai" what="Repurposing" />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="min-w-0 space-y-4 lg:col-span-7">
            <CardHeader title={<Step n={1}>Source</Step>} description="A web page, a document or video from Knowledge, or one of your posts." />
            <form className="flex gap-2" onSubmit={addUrl}>
              <div className="relative min-w-0 flex-1">
                <Link2 size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
                <Input type="url" required placeholder="Paste a web page or blog URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL" className="pl-9" />
              </div>
              <Button type="submit" variant="secondary" disabled={busy}><Plus size={16} aria-hidden />Add</Button>
            </form>
            <p className="text-[13px] text-[var(--text-muted)]">Videos and documents: add them in <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/knowledge`}>Knowledge</Link> (videos are transcribed), then pick them here.</p>
            {pending.length > 0 && <p className="flex items-start gap-2 rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--text-muted)]"><Hourglass size={14} aria-hidden className="mt-0.5 shrink-0" />Still processing: {pending.map((s) => s.title).join(", ")}</p>}
            <div role="radiogroup" aria-label="Source" className="-mx-1 flex max-h-80 flex-col gap-0.5 overflow-auto px-1">
              {opts.loading && !o ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />) : (
                <>
                  {ready.map((s) => choice("source", s.id, s.title, KIND[s.type] ?? s.type))}
                  {(o?.content ?? []).map((c) => choice("content", c.id, c.title ?? "Untitled", c.type.replace("_", " ")))}
                  {!ready.length && !o?.content.length && <EmptyState compact art={<Spot name="lamps" />} title="No sources yet" body="Paste a web page above, or add a video or document in Knowledge. It shows up here once it has been read." />}
                </>
              )}
            </div>
          </Card>

          <Card className="min-w-0 space-y-4 lg:col-span-5 lg:self-start">
            <CardHeader title={<Step n={2}>What to make</Step>} description="Each piece is written for its channel from the same reading of the source." />
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {o ? o.outputs.map((x) => (
                <label key={x.id} className={cn("flex min-h-10 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-1.5 text-sm transition-colors duration-[var(--dur)]", outputs.includes(x.id) ? "bg-[var(--bg)]" : "hover:bg-[var(--surface-2)]")}>
                  <input type="checkbox" checked={outputs.includes(x.id)} onChange={(e) => setOutputs(e.target.checked ? [...outputs, x.id] : outputs.filter((y) => y !== x.id))} />
                  <span className="min-w-0 flex-1 truncate">{x.label}</span> <span className="tabular shrink-0 text-xs text-[var(--text-subtle)]">{price(x.cost).estimate}</span>
                </label>
              )) : [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-10" />)}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label htmlFor="repurpose-language">Language</Label>
                <Select id="repurpose-language" value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Language">
                  {Object.entries(LANGUAGES).filter(([k]) => !brand.data || brand.data.languages.includes(k) || k === "en").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </Select>
              </div>
              <div className="min-w-0">
                <Label htmlFor="repurpose-project">Project</Label>
                <Select id="repurpose-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
                  <option value="">No project</option>{projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-3 rounded-[12px] bg-[var(--bg)] p-3.5 sm:flex-row sm:items-center">
              <p className="tabular min-w-0 flex-1 text-[13px] text-[var(--text-muted)]">{outputs.length} piece{outputs.length === 1 ? "" : "s"} · about {cost ? price(cost).estimate : "…"} credits (up to {cost ? price(cost).max : "…"} held; you're charged only for pieces that get written).</p>
              <Button disabled={busy || !pick || !outputs.length || !!job} onClick={() => void start()}>Repurpose</Button>
            </div>
            {!pick && o && <p className="text-[13px] text-[var(--text-subtle)]">Pick a source to start.</p>}
            {msg && (
              <p className={cn("flex items-start gap-2 text-sm", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")} role="status">
                {msg.err ? <CircleX size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}
              </p>
            )}
          </Card>
        </div>
        {job && <JobProgress workspaceId={workspaceId} jobId={job} label="Repurposing" onDone={(j) => { setJob(undefined); if (j.status !== "succeeded") setMsg({ err: true, text: j.error?.message ?? (j.status === "cancelled" ? "Cancelled." : "It didn't finish.") }); void runs.reload(); }} />}

        <section className="flex flex-col gap-3" aria-labelledby="runs-title">
          <h2 id="runs-title" className="font-display text-[22px] font-medium leading-tight">Runs</h2>
          {runs.error && <p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />Earlier runs couldn&apos;t be loaded: {runs.error}. Reload the page to try again.</p>}
          {runs.loading && !runs.data && <div className="flex flex-col gap-3"><Skeleton className="h-28 rounded-[16px]" /><Skeleton className="h-28 rounded-[16px]" /></div>}
          {runs.data && list.length === 0 && <EmptyState art={<Spot name="lamps" />} title="Nothing repurposed yet" body="Pick a source and the pieces to make. Each run shows here, with a link to every draft it wrote." />}
          {list.map((r, i) => (
            <Card key={r.id} className={cn("flex flex-col gap-3 p-5", i < 6 && "rise")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 font-display text-[17px] font-medium leading-snug">{r.source_ref.title}</span><Badge>{KIND[r.source_ref.sourceType ?? ""] ?? r.source_ref.sourceType ?? r.source_ref.kind}</Badge>
                <Badge tone={tone(r.status)}>{r.status}</Badge><span className="tabular ml-auto text-xs text-[var(--text-subtle)]">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              {r.digest && <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-muted)]">{r.digest.summary}</p>}
              <ul className="flex flex-wrap gap-2 text-[13px]">
                {r.outputs.map((x, i) => (
                  <li key={i}>{x.contentItemId ? (
                    <Link className="group inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[var(--surface)] px-2.5 font-medium shadow-[inset_0_0_0_1px_var(--border-strong)] transition-[background-color,box-shadow] duration-[var(--dur)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] hover:shadow-[inset_0_0_0_1px_var(--accent)]" href={`/w/${workspaceId}/b/${brandId}/content/${x.contentItemId}`}>
                      {label(x.outputId)}<ArrowRight size={13} aria-hidden className="transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" />
                    </Link>
                  ) : (
                    <span className={cn("inline-flex h-8 items-center rounded-[8px] px-2.5", x.status === "failed" ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "border border-dashed border-[var(--border-strong)] text-[var(--text-muted)]")} title={x.error}>{label(x.outputId)} · {x.status}</span>
                  )}</li>
                ))}
              </ul>
              {[...new Set(r.outputs.flatMap((x) => (x.error ? [x.error] : [])))].map((e) => <p key={e} className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{e}</p>)}
            </Card>
          ))}
        </section>
      </div>
    </div>
  );
}

export default function RepurposePage() {
  return <Suspense><Repurpose /></Suspense>;
}
