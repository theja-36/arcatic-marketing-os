"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CONTENT_TYPE_DEFS, missingFields, wizardById, wizardDefaults, wizardToRequest, type WizardField, type WizardValues } from "@arcatic/core";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { Button, Card, EmptyState, Input, PageHeader, buttonClass, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { ProviderNotice } from "@/components/ProviderNotice";
import { Spot } from "@/components/art/Spots";
import { JobProgress } from "@/components/plan/JobProgress";
import { MediaPicker } from "@/components/media/MediaPicker";
import { useSignedUrl } from "@/lib/media";

function ImageField({ workspaceId, value, onChange }: { workspaceId: string; value?: string; onChange: (id: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const url = useSignedUrl(workspaceId, value);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {url ? <img src={url} alt="" className="h-14 w-14 rounded-[10px] object-cover" /> : value ? <span className="skeleton h-14 w-14 rounded-[10px]" /> : null}
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>{value ? "Change photo" : "Choose photo"}</Button>
      {value && <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}>Remove</Button>}
      {open && <MediaPicker workspaceId={workspaceId} kinds={["image"]} title="Choose a background photo" onClose={() => setOpen(false)} onPick={(a) => { onChange(a[0]?.id); setOpen(false); }} />}
    </div>
  );
}

function Wizard() {
  const { workspaceId, brandId, wizardId } = useParams<{ workspaceId: string; brandId: string; wizardId: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const w = wizardById(wizardId);
  const [v, setV] = useState<WizardValues>(() => (w ? { ...wizardDefaults(w), ...(search.get("project") && { __project: search.get("project") }) } : {}));
  const [step, setStep] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  const [cost, setCost] = useState<{ estimate: number; max: number }>();
  const price = useAiPrice(workspaceId);
  const [job, setJob] = useState<string>();
  const [err, setErr] = useState("");
  const brand = useApi<{ languages: string[] }>(base);
  const sources = useApi<{ data: Array<{ id: string; title: string; type: string }> }>(`${base}/sources?limit=100&status=ready`);
  const projects = useApi<{ data: Array<{ id: string; name: string }> }>(`${base}/projects`);
  useEffect(() => { if (brand.data?.languages?.[0] && v.language === "en") setV((x) => ({ ...x, language: brand.data!.languages[0] })); }, [brand.data]);  // eslint-disable-line react-hooks/exhaustive-deps
  const type = String(v.__type ?? w?.type ?? "");
  useEffect(() => {
    if (!type) return;
    api<{ estimate: number; max: number }>(`${base}/content/estimate`, { method: "POST", body: JSON.stringify({ type }) }).then(setCost).catch(() => setCost(undefined));
  }, [base, type]);

  if (!w || !w.steps.length) return (
    <div>
      <PageHeader eyebrow="Create" title="Unknown guide" />
      <EmptyState art={<Spot name="kite-loose" />} title="This guide isn’t here" body="The link may be old, or the guide was renamed. Every guide is listed on the Create page."
        action={<Link className={buttonClass("primary")} href={`/w/${workspaceId}/b/${brandId}/create`}>Back to Create</Link>} />
    </div>
  );
  const steps = w.steps;
  const last = step === steps.length - 1;
  const set = (k: string, val: unknown) => setV((x) => ({ ...x, [k]: val }));

  function next() {
    const m = missingFields(steps[step]!, v);
    setMissing(m);
    if (m.length) return;
    if (!last) setStep(step + 1);
    else void generate();
  }
  async function generate() {
    setErr("");
    try {
      const req = wizardToRequest(w!, v);
      const r = await api<{ job: { id: string } }>(`${base}/content`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify(req) });
      setJob(r.job.id);
    } catch (e) {
      const details = e instanceof ApiError && Array.isArray(e.details) ? ` (${(e.details as Array<{ path: string; message: string }>).map((d) => `${d.path}: ${d.message}`).join("; ")})` : "";
      setErr(e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits." : `${(e as Error).message}${details}`);
    }
  }

  const field = (f: WizardField) => {
    const bad = missing.includes(f.key);
    const label = <span className="text-[13px] font-medium">{f.label}{f.required && <span className="text-[var(--danger)]"> *</span>}</span>;
    const help = f.help && <span className="text-[13px] text-[var(--text-subtle)]">{f.help}</span>;
    const cls = cn(bad && "border-[var(--danger)]");
    switch (f.kind) {
      case "textarea":
        return <label key={f.key} className="flex flex-col gap-1.5 text-sm sm:col-span-2">{label}<textarea className={cn("field min-h-24 py-2.5 leading-relaxed", cls)} aria-invalid={bad || undefined} maxLength={f.maxLength} placeholder={f.placeholder} value={String(v[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />{help}</label>;
      case "number":
        return <label key={f.key} className="flex flex-col gap-1.5 text-sm">{label}<Input type="number" min={f.min} max={f.max} value={Number(v[f.key] ?? f.default ?? 0)} onChange={(e) => set(f.key, Number(e.target.value))} className={cls} />{help}</label>;
      case "select": case "language":
        return <label key={f.key} className="flex flex-col gap-1.5 text-sm">{label}<select className={cn("field h-10", cls)} value={String(v[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)}>
          {f.kind === "language" ? (f.options ?? []).filter(([k]) => !brand.data || brand.data.languages.includes(k) || k === "en").map(([k, l]) => <option key={k} value={k}>{l}</option>) : f.options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>{help}</label>;
      case "multiselect": {
        const cur = (v[f.key] as string[] | undefined) ?? [];
        return <fieldset key={f.key} className="flex flex-col gap-1.5 text-sm sm:col-span-2"><legend className="mb-1">{label}</legend><div className="flex flex-wrap gap-2">
          {f.options?.map(([k, l]) => <button key={k} type="button" aria-pressed={cur.includes(k)} onClick={() => set(f.key, cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k])} className={cn("inline-flex h-8 items-center rounded-full px-3.5 text-[13px] transition-[background-color,color,box-shadow] duration-[var(--dur)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]", cur.includes(k) ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>{l}</button>)}
        </div>{help}</fieldset>;
      }
      case "sources": {
        const cur = (v[f.key] as string[] | undefined) ?? [];
        return <fieldset key={f.key} className="flex flex-col gap-1.5 text-sm sm:col-span-2"><legend className="mb-1">{label}</legend>
          {sources.data?.data.length ? <div className="flex max-h-48 flex-col gap-0.5 overflow-auto rounded-[12px] bg-[var(--bg)] p-1.5 shadow-[inset_0_0_0_1px_var(--border)]">
            {sources.data.data.map((s) => <label key={s.id} className={cn("flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[13px] transition-colors duration-[var(--dur)]", cur.includes(s.id) ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")}><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={cur.includes(s.id)} onChange={(e) => set(f.key, e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id))} /> <span className="min-w-0 flex-1 truncate">{s.title}</span> <span className="text-xs text-[var(--text-subtle)]">({s.type})</span></label>)}
          </div> : <span className="rounded-[10px] bg-[var(--bg)] px-3 py-2.5 text-[13px] text-[var(--text-muted)]">No Knowledge sources yet.</span>}{help}</fieldset>;
      }
      case "image":
        return <div key={f.key} className="flex flex-col gap-1.5 text-sm">{label}<ImageField workspaceId={workspaceId} value={v[f.key] as string | undefined} onChange={(id) => set(f.key, id)} /></div>;
      case "toggle":
        return <label key={f.key} className="flex cursor-pointer items-center gap-2.5 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} /> {f.label}</label>;
      default:
        return <label key={f.key} className="flex flex-col gap-1.5 text-sm">{label}<Input maxLength={f.maxLength} placeholder={f.placeholder} value={String(v[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} className={cls} />{help}</label>;
    }
  };

  return (
    <div>
      <Link href={`/w/${workspaceId}/b/${brandId}/create`} className="mb-3 inline-flex items-center gap-1 rounded-[8px] text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]"><ArrowLeft size={14} aria-hidden />Create</Link>
      <PageHeader eyebrow={`Guide · step ${step + 1} of ${steps.length}`} title={w.label} description={w.description} />
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <ProviderNotice workspaceId={workspaceId} need="ai" what="This guide" />
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-2 text-[13px]" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === step ? "step" : undefined} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden className={cn("h-px w-5", i <= step ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]")} />}
            <span className={cn("inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3", i === step ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-ink)]" : i < step ? "text-[var(--text)]" : "text-[var(--text-muted)]")}>
              <span aria-hidden className={cn("tabular grid h-6 w-6 place-items-center rounded-full text-xs font-medium", i === step ? "bg-[var(--accent)] text-[var(--accent-fg)]" : i < step ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" : "bg-[var(--surface-2)] text-[var(--text-muted)]")}>{i < step ? <Check size={13} /> : i + 1}</span>
              <span><span className="sr-only">{i + 1}. </span>{s.title}</span>
            </span>
          </li>
        ))}
      </ol>
      <Card className="flex flex-col gap-5">
        {step === 0 && w.typeChoice && (
          <div className="inline-flex flex-wrap gap-1 self-start rounded-[12px] bg-[var(--surface-2)] p-1" role="radiogroup" aria-label="Kind">
            {w.typeChoice.map(([t, l]) => <button key={t} type="button" role="radio" aria-checked={v.__type === t} onClick={() => set("__type", t)} className={cn("inline-flex h-9 items-center rounded-[9px] px-3.5 text-sm transition-[background-color,color,box-shadow] duration-[var(--dur)]", v.__type === t ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{l}</button>)}
          </div>
        )}
        <h2 className="font-display text-[20px] font-medium leading-tight">{steps[step]!.title}</h2>
        <div className="grid gap-4 sm:grid-cols-2">{steps[step]!.fields.map(field)}</div>
        {last && (
          <div className="flex flex-col gap-3 rounded-[12px] bg-[var(--bg)] p-4 text-sm">
            <label className="flex flex-wrap items-center gap-3"><span className="text-[13px] font-medium">File in project</span>
              <select className="field h-10 min-w-0 flex-1 sm:max-w-xs" value={String(v.__project ?? "")} onChange={(e) => set("__project", e.target.value || undefined)}>
                <option value="">None</option>{projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <span className="tabular text-[13px] text-[var(--text-muted)]">{CONTENT_TYPE_DEFS[type as keyof typeof CONTENT_TYPE_DEFS]?.label}: {cost ? `about ${price(cost).estimate} credit${price(cost).estimate === 1 ? "" : "s"} (up to ${price(cost).max} held)` : "…"}</span>
          </div>
        )}
        {missing.length > 0 && <p role="alert" className="text-sm text-[var(--danger)]">Please fill in the marked fields.</p>}
        {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          {step > 0 && <Button variant="secondary" onClick={() => { setMissing([]); setStep(step - 1); }} disabled={!!job}><ArrowLeft size={16} aria-hidden />Back</Button>}
          <Button onClick={next} disabled={!!job}>{last ? <><Sparkles size={16} aria-hidden />Write the draft</> : <>Next<ArrowRight size={16} aria-hidden /></>}</Button>
        </div>
      </Card>
      {job && <JobProgress workspaceId={workspaceId} jobId={job} label="Writing" onDone={(j) => {
        const out = j.output as { contentItemId?: string } | null;
        if (j.status === "succeeded" && out?.contentItemId) router.push(`/w/${workspaceId}/b/${brandId}/content/${out.contentItemId}`);
        else {
          setJob(undefined);
          setErr(`${j.error?.message ?? (j.status === "cancelled" ? "Cancelled." : "It didn't finish.")} No credits were charged for it.`);
        }
      }} />}
      </div>
    </div>
  );
}

export default function WizardPage() {
  return <Suspense><Wizard /></Suspense>;
}
