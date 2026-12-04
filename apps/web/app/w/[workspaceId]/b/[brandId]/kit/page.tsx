"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, CircleAlert, CircleCheck, ClipboardList, Pencil, ScanSearch, Sparkles } from "lucide-react";
import { applyKitOps, BrandKitSchema, estimateCredits, type AnyFact, type BrandKit, type KitOp } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, Input, PageHeader, ProgressBar, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { FactCard } from "@/components/kit/FactCard";
import { ListSection } from "@/components/kit/ListSection";
import { LanguagePicker } from "@/components/kit/LanguagePicker";
import { History } from "@/components/kit/History";
import { SiteRead } from "@/components/kit/SiteRead";
import { OutdatedDrafts } from "@/components/kit/OutdatedDrafts";
import { IdentityPreview } from "@/components/kit/IdentityPreview";
import { TABS } from "@/components/kit/fields";
import { ProviderNotice } from "@/components/ProviderNotice";
import { BrandTabs } from "@/components/BrandTabs";
import { LoadFailed } from "@/components/LoadFailed";
import { MugguLoader } from "@/components/art/Muggu";
import { BRANDS_CHANGED } from "@/components/shell/BrandSwitcher";

type KitResponse = {
  brand: { id: string; name: string; websiteUrl: string | null };
  version: number;
  status: "draft" | "approved" | "superseded" | null;
  note: string | null;
  kit: BrandKit;
  completeness: { score: number; missing: Array<{ key: string; label: string }>; pendingSuggestions: number };
  active: { id: string; version: number } | null;
  runningAnalysis: { id: string; status: string; progress: number } | null;
};
type Job = { status: string; progress: number; error: { message: string } | null; events: Array<{ message: string | null }> };

const DANGER_PANEL = "bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] text-[var(--danger)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_25%,transparent)]";
const SUCCESS_PANEL = "bg-[color-mix(in_srgb,var(--success)_9%,var(--surface))] text-[var(--success)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--success)_25%,transparent)]";

export default function BrandKitPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const { data, reload, error } = useApi<KitResponse>(`${base}/kit`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canEdit = ["owner", "admin", "editor"].includes(ws.data?.role ?? "");

  const [tab, setTab] = useState("profile");
  const [pending, setPending] = useState<KitOp[]>([]);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string }>();
  const [saving, setSaving] = useState(false);
  const [analysisJob, setAnalysisJob] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);   // set while renaming

  // preview = server kit + unsaved ops, using the same pure function the API runs
  const preview = useMemo(() => {
    if (!data) return undefined;
    try {
      return applyKitOps(BrandKitSchema.parse(data.kit), pending, { now: new Date().toISOString(), newId: () => crypto.randomUUID().slice(0, 8) }).kit;
    } catch (e) {
      return BrandKitSchema.parse(data.kit);
    }
  }, [data, pending]);

  useEffect(() => {
    if (data?.runningAnalysis) setAnalysisJob(data.runningAnalysis.id);
  }, [data?.runningAnalysis]);

  const queue = (ops: KitOp[]) => {
    try {
      applyKitOps(preview!, ops, { now: new Date().toISOString(), newId: () => "x" });
      setPending((p) => [...p, ...ops]);
      setMsg(undefined);
    } catch (e) {
      setMsg({ tone: "err", text: (e as Error).message });
    }
  };

  async function save() {
    if (!data || !pending.length) return;
    setSaving(true);
    try {
      await api(`${base}/kit/ops`, { method: "POST", body: JSON.stringify({ baseVersion: data.version, ops: pending }) });
      setPending([]);
      setMsg({ tone: "ok", text: "Saved as a new draft version." });
      await reload();
    } catch (e) {
      setMsg({ tone: "err", text: e instanceof ApiError && e.code === "conflict" ? "Someone else changed this Brand Kit. Reload to see their changes (your unsaved edits will be lost)." : (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function approve() {
    if (!data) return;
    try {
      const r = await api<{ unreviewedSuggestions: number }>(`${base}/kit/versions/${data.version}/approve`, { method: "POST" });
      setMsg({
        tone: "ok",
        text: `Version ${data.version} is now active.${r.unreviewedSuggestions ? ` ${r.unreviewedSuggestions} unreviewed suggestion(s) are not used until you approve them.` : ""}`,
      });
      window.dispatchEvent(new Event(BRANDS_CHANGED)); // the approved version may carry a new name
      await reload();
    } catch (e) {
      setMsg({ tone: "err", text: (e as Error).message });
    }
  }

  /** The brand's name, and the same name in a new kit draft, because writing uses the kit's. */
  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const name = newName?.trim();
    if (!data || !name) return;
    setSaving(true);
    let renamed = false;
    try {
      await api(base, { method: "PATCH", body: JSON.stringify({ name }) });
      renamed = true;
      window.dispatchEvent(new Event(BRANDS_CHANGED));
      if (data.version > 0) await api(`${base}/kit/ops`, { method: "POST", body: JSON.stringify({ baseVersion: data.version, ops: [{ op: "set_meta", name }] }) });
      setNewName(null);
      setMsg({ tone: "ok", text: data.version > 0 ? "Renamed. Approve the new draft version so new writing uses this name." : "Renamed." });
    } catch (x) {
      setMsg({ tone: "err", text: renamed ? `The brand was renamed, but the Brand Kit still has the old name: ${(x as Error).message} Save the name again.` : (x as Error).message });
    } finally {
      await reload();
      setSaving(false);
    }
  }

  if (error) return <LoadFailed what="This Brand Kit" message={error} />;
  if (!data || !preview) return <KitSkeleton />;

  const facts = preview.facts as Record<string, AnyFact>;
  const isActive = data.active?.version === data.version;
  const current = TABS.find((t) => t.id === tab)!;
  const score = data.completeness.score;

  return (
    <div className="flex flex-col gap-5 pb-4">
      <PageHeader
        eyebrow="Brand Kit"
        title={data.brand.name}
        description={
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
            {data.version === 0 ? <Badge>not started</Badge> : <Badge tone={isActive ? "success" : "warning"}>{isActive ? `v${data.version} active` : `v${data.version} draft`}</Badge>}
            {data.active && !isActive && <span>Generation uses v{data.active.version} until you approve this draft.</span>}
            {!data.active && data.version > 0 && <span>Approve a version before generating content.</span>}
            {data.version === 0 && <span>The voice, look and facts every draft for this brand is written from.</span>}
            <Link href={`/w/${workspaceId}/brands`} className="inline-flex min-h-6 items-center gap-1 text-[13px] font-medium text-[var(--accent-ink)] hover:underline"><ArrowLeft size={13} aria-hidden />Brands</Link>
          </div>
        }
        actions={<>
          {canEdit && newName === null && (
            <Button variant="ghost" disabled={pending.length > 0} title={pending.length ? "Save or discard your changes first" : undefined} onClick={() => setNewName(data.brand.name)}><Pencil size={15} aria-hidden />Rename</Button>
          )}
          <Link href={`/w/${workspaceId}/b/${brandId}/onboarding`} className={buttonClass("ghost")}><ClipboardList size={16} aria-hidden />Onboarding answers</Link>
          {canEdit && <AnalyzeButton base={base} defaultUrl={data.brand.websiteUrl} onStarted={setAnalysisJob} />}
          {canEdit && data.version > 0 && !isActive && !pending.length && <Button onClick={approve}><Check size={16} aria-hidden />Approve v{data.version}</Button>}
        </>}
      />

      {newName !== null && (
        <Card className="rise">
          <form onSubmit={rename} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] font-medium text-[var(--text)]">New name
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120} required autoFocus aria-label="Brand name" />
            </label>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving || !newName.trim()}>{saving ? "Saving…" : "Save name"}</Button>
              <Button type="button" variant="ghost" onClick={() => setNewName(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <BrandTabs workspaceId={workspaceId} brandId={brandId} />
      <ProviderNotice workspaceId={workspaceId} need="ai" what="AI website analysis" />

      {analysisJob && <AnalysisProgress workspaceId={workspaceId} jobId={analysisJob} onDone={() => { setAnalysisJob(null); void reload(); }} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className={cn("flex flex-col gap-4", canEdit ? "lg:col-span-7" : "lg:col-span-12")}>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[13px] text-[var(--text-muted)]">Brand Kit complete</p>
              <p className="tabular mt-1 font-display text-[34px] font-medium leading-none text-[var(--text)]">{score}<span className="text-[22px] text-[var(--text-muted)]">%</span></p>
              <span className="sr-only">Brand Kit {score}% complete</span>
            </div>
            {data.completeness.pendingSuggestions > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[13px] font-medium text-[var(--accent-ink)]">
                <Sparkles size={14} aria-hidden />{data.completeness.pendingSuggestions} suggestion(s) to review
              </span>
            )}
          </div>
          <ProgressBar value={score} tone={score >= 100 ? "success" : "accent"} label="Brand Kit completeness" />
          {data.completeness.missing.length > 0 ? (
            <div>
              <p className="mb-2 text-[13px] text-[var(--text-muted)]">Still needed</p>
              <ul className="flex flex-wrap gap-1.5">
                {data.completeness.missing.slice(0, 6).map((m) => <li key={m.key} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)]">{m.label}</li>)}
                {data.completeness.missing.length > 6 && <li className="px-1 py-1 text-xs text-[var(--text-subtle)]">and {data.completeness.missing.length - 6} more</li>}
              </ul>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[13px] text-[var(--success)]"><CircleCheck size={15} aria-hidden />Everything the kit asks for is filled in.</p>
          )}
        </Card>
        {canEdit && <SiteRead base={base} defaultUrl={data.brand.websiteUrl} facts={facts} onOps={queue} unsaved={pending.length > 0} />}
      </div>

      <IdentityPreview facts={facts} name={data.brand.name} />

      {msg && (
        <p className={cn("flex items-start gap-2 rounded-[12px] px-4 py-3 text-sm", msg.tone === "err" ? DANGER_PANEL : SUCCESS_PANEL)} role="status">
          {msg.tone === "err" ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}
        </p>
      )}

      {data.active && <OutdatedDrafts workspaceId={workspaceId} brandId={brandId} version={String(data.active.version)} canRewrite={canEdit} />}

      <nav className="-mx-1 mt-2 flex gap-1 overflow-x-auto border-b border-[var(--border)] px-1" aria-label="Brand Kit sections">
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={on ? "true" : undefined}
              className={cn("relative h-11 shrink-0 whitespace-nowrap px-3.5 text-sm transition-colors duration-[var(--dur)]",
                on ? "font-medium text-[var(--text)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
              {t.label}
              {on && <span aria-hidden className="absolute inset-x-2 -bottom-px h-[2.5px] rounded-full bg-[var(--accent)]" />}
            </button>
          );
        })}
      </nav>

      {current.fields && (
        <div className="grid gap-5 lg:grid-cols-2">
          {current.fields.map((f) => <FactCard key={f.path} def={f} fact={facts[f.path]} canEdit={canEdit} onOps={queue} library={{ workspaceId, brandId }} />)}
          {tab === "channels" && (
            <Card>
              <CardHeader title="Languages & claims" description="Creation screens offer these once this version is approved." />
              <LanguagePicker value={preview.languages} disabled={!canEdit} onChange={(languages) => queue([{ op: "set_meta", languages }])} />
              <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-[12px] bg-[var(--bg)] p-3.5 text-sm text-[var(--text)]">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" disabled={!canEdit} checked={preview.claimsPolicy === "strict"} onChange={(e) => queue([{ op: "set_meta", claimsPolicy: e.target.checked ? "strict" : "relaxed" }])} />
                Strict claims: numbers and prices must cite a source
              </label>
            </Card>
          )}
        </div>
      )}
      {(tab === "audiences" || tab === "offers") && <ListSection list={tab} facts={preview[tab] as AnyFact[]} canEdit={canEdit} onOps={queue} />}
      {tab === "history" && <History base={base} onChanged={reload} />}

      {pending.length > 0 && (
        <div className="rise sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[var(--surface)] p-3 pl-4 shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-3)]">
          <span className="flex items-center gap-2.5 text-sm font-medium text-[var(--text)]"><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--accent)]" />{pending.length} unsaved change(s)</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setPending([])}>Discard</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save draft"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The page's shape while the kit loads: header, completeness, preview and a row of fact cards. */
function KitSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <div className="mb-3 space-y-3"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-9 w-72 max-w-full" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-36 rounded-[16px] lg:col-span-7" />
        <Skeleton className="h-36 rounded-[16px] lg:col-span-5" />
      </div>
      <Skeleton className="h-72 rounded-[16px]" />
      <div className="grid gap-5 lg:grid-cols-2"><Skeleton className="h-32 rounded-[16px]" /><Skeleton className="h-32 rounded-[16px]" /></div>
    </div>
  );
}

function AnalyzeButton({ base, defaultUrl, onStarted }: { base: string; defaultUrl: string | null; onStarted: (jobId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(defaultUrl ?? "");
  const [attest, setAttest] = useState(false);
  const [pages, setPages] = useState(12);
  const price = useAiPrice(useParams<{ workspaceId: string }>().workspaceId);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ job: { id: string } }>(`${base}/kit/analyze-website`, {
        method: "POST",
        idempotencyKey: crypto.randomUUID(),
        body: JSON.stringify({ url, attestOwnership: attest || undefined, maxPages: pages }),
      });
      onStarted(r.job.id);
      setOpen(false);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits for this analysis." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}><ScanSearch size={16} aria-hidden />Analyse website</Button>;
  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-[var(--overlay)] p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Analyse website">
      <div className="rise w-full max-w-md rounded-[20px] bg-[var(--surface)] p-6 shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)]">
        <form onSubmit={start} className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-xl font-medium leading-snug text-[var(--text)]">Analyse website</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">Reads your home, about, services, pricing, FAQ and contact pages and suggests Brand Kit facts with the quote each one came from. Nothing you've approved is overwritten.</p>
          </div>
          <Input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.in" aria-label="Website URL" />
          <label className="flex flex-wrap items-center gap-2 text-sm text-[var(--text)]">Pages to read
            <select className="field field-sm w-auto" value={pages} onChange={(e) => setPages(Number(e.target.value))}>
              {[5, 8, 12, 20].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <span className="tabular text-[13px] text-[var(--text-muted)]">≈ {price(cost(pages)).estimate} credits (up to {price(cost(pages)).max} held)</span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-[var(--text-muted)]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" checked={attest} onChange={(e) => setAttest(e.target.checked)} required />
            I own this website or am authorised to analyse it.
          </label>
          {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy || !attest}>{busy ? "Starting…" : "Start analysis"}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
/** Same formula the API uses to reserve credits. */
const cost = (pages: number) => {
  const a = estimateCredits({ kind: "ingest.url", quantity: pages });
  const b = estimateCredits({ kind: "brand.extract" });
  return { estimate: +(a.estimate + b.estimate).toFixed(2), max: +(a.max + b.max).toFixed(2) };
};

function AnalysisProgress({ workspaceId, jobId, onDone }: { workspaceId: string; jobId: string; onDone: () => void }) {
  const [job, setJob] = useState<Job>();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const j = await api<Job>(`/workspaces/${workspaceId}/jobs/${jobId}`);
        if (stop) return;
        setJob(j);
        if (j.status === "succeeded") done.current();
      } catch {
        /* keep last state */
      }
    };
    void load();
    const ch = supabase().channel(`job:${jobId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "generation_jobs", filter: `id=eq.${jobId}` }, () => void load())
      .subscribe();
    const t = setInterval(load, 5000);   // fallback if Realtime is unavailable
    return () => {
      stop = true;
      clearInterval(t);
      void supabase().removeChannel(ch);
    };
  }, [workspaceId, jobId]);

  if (!job || job.status === "succeeded") return null;
  const last = [...job.events].reverse().find((e) => e.message)?.message;
  const failed = job.status === "failed";
  const stopped = failed || job.status === "cancelled";
  return (
    <Card className="rise">
      <div className="mb-3 flex items-center gap-3">
        {stopped
          ? <CircleAlert size={20} aria-hidden className={failed ? "text-[var(--danger)]" : "text-[var(--warning)]"} />
          : <MugguLoader size={28} label="Analysing website" />}
        <span className="flex-1 font-display text-[17px] font-medium text-[var(--text)]">{failed ? "Website analysis failed" : job.status === "cancelled" ? "Analysis cancelled" : "Analysing website…"}</span>
        <span className="tabular text-[13px] text-[var(--text-muted)]">{job.progress}%</span>
      </div>
      <ProgressBar value={job.progress} tone={stopped ? "warning" : "accent"} label="Website analysis progress" />
      <p className="mt-2.5 text-[13px] text-[var(--text-muted)]">{job.error?.message ?? last}</p>
      {failed && <p className="mt-1 text-[13px] text-[var(--text)]">No credits were charged for the failed run.</p>}
    </Card>
  );
}
