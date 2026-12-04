"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CircleAlert, CircleCheck, CircleX, ImageIcon, Lock, Plus, Sparkles, X } from "lucide-react";
import { googleLength, META_CTAS, META_RECOMMENDED, META_SPECIAL_CATEGORIES, RSA, type AdAudience } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, Input, PageHeader, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { LoadFailed } from "@/components/LoadFailed";
import { ProviderNotice } from "@/components/ProviderNotice";
import { PageLoading } from "@/components/art/Muggu";
import { celebrate } from "@/components/art/Celebrate";
import { ConfirmDialog } from "@/components/ads/ConfirmDialog";
import { OBJECTIVES, money, statusTone } from "@/components/ads/format";
import { JobProgress } from "@/components/plan/JobProgress";
import { LineChart } from "@/components/analytics/LineChart";
import { MediaPicker } from "@/components/media/MediaPicker";

type Issue = { code: string; severity: "error" | "warning"; field: string; message: string };
type Action = { id: string; action: string; status: string; summary: string; payload: { confirm?: string }; requested_by: string | null; decided_by: string | null; created_at: string; executed_at: string | null; error: string | null };
type Campaign = {
  id: string; connection_id: string; platform: "google" | "meta"; name: string; objective: string; status: string; brief: { offer?: string; audience?: string; goal?: string; notes?: string; summary?: string; angles?: string[] };
  audience: AdAudience; creative: Record<string, unknown>; landing_url: string | null; daily_budget_minor: number | null; currency: string; start_date: string | null; end_date: string | null;
  special_ad_categories: string[]; compliance: { passed: boolean; issues: Issue[]; checkedAt: string } | null; revision: number; external: Record<string, string>; last_error: string | null; source_content_item_id: string | null;
  actions: Action[]; allowedActions: string[]; policy: { manage_enabled: boolean; max_daily_budget_minor: number; require_separate_approver: boolean } | null;
};
type Report = { series: Array<{ date: string; impressions: number; clicks: number; spendMinor: number; conversions: number }>; totals: { impressions: number; clicks: number; spendMinor: number; conversions: number; ctr: number | null; cpcMinor: number | null; cpaMinor: number | null } | null; account?: { monthSpendMinor: number; capMinor: number | null; level: string }; note?: string };
type G = { headlines: string[]; descriptions: string[]; path1?: string | null; path2?: string | null };
type M = { primaryText: string; headline: string; description?: string | null; cta: string; mediaAssetId?: string | null; alternatives?: { primaryTexts: string[]; headlines: string[]; descriptions: string[] } };
const LABEL: Record<string, string> = { launch: "Request launch (create paused)", activate: "Request: turn on", pause: "Pause now", budget_change: "Request budget change", end: "End campaign" };
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const lbl = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)] [&_input]:font-normal [&_select]:font-normal [&_textarea]:font-normal";
const chip = "inline-flex h-7 items-center gap-1 rounded-[8px] pl-2.5 pr-1 text-[13px]";

function Counter({ text, max, measure = (s: string) => [...s].length }: { text: string; max: number; measure?: (s: string) => number }) {
  const n = measure(text);
  return <span className={cn("tabular shrink-0 text-xs", n > max ? "font-medium text-[var(--danger)]" : "text-[var(--text-subtle)]")}>{n}/{max}</span>;
}

export default function CampaignPage() {
  const { workspaceId, brandId, campaignId } = useParams<{ workspaceId: string; brandId: string; campaignId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const role = ws.data?.role ?? "";
  const canManage = ["owner", "admin", "editor"].includes(role);
  const canApprove = ["owner", "admin"].includes(role);
  const { data: c, reload, error: loadError } = useApi<Campaign>(`${base}/ads/campaigns/${campaignId}`);
  const report = useApi<Report>(`${base}/ads/campaigns/${campaignId}/report?days=30`);
  const [draft, setDraft] = useState<Campaign>();
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [job, setJob] = useState<string>();
  const [confirm, setConfirm] = useState<{ title: string; summary: string; phrase: string | null; label: string; run: (t?: string) => Promise<void>; danger?: boolean }>();
  const [picker, setPicker] = useState(false);
  const [search, setSearch] = useState<{ kind: "geo" | "interest"; q: string; results: Array<Record<string, unknown>> }>({ kind: "geo", q: "", results: [] });
  const [newBudget, setNewBudget] = useState("");

  useEffect(() => { if (c) setDraft(c); }, [c?.id, c?.revision]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ch = supabase().channel(`ad:${campaignId}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "ad_campaigns", filter: `id=eq.${campaignId}` }, () => void reload()).subscribe();
    return () => void supabase().removeChannel(ch);
  }, [campaignId]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (!c || !draft) return loadError ? <LoadFailed what="This ad campaign" message={loadError} /> : <PageLoading text="Loading campaign" />;
  const editable = canManage && (c.status === "draft" || c.status === "failed") && !job;
  const dirty = JSON.stringify(draft) !== JSON.stringify(c);
  const g = draft.creative as unknown as G;
  const m = draft.creative as unknown as M;
  const setCreative = (x: Partial<G & M>) => setDraft({ ...draft, creative: { ...draft.creative, ...x } });
  const setAud = (x: Partial<AdAudience>) => setDraft({ ...draft, audience: { ...draft.audience, ...x } });
  const issues = c.compliance?.issues ?? [];
  const open = c.actions.find((a) => ["pending", "approved", "executing"].includes(a.status));
  const fail = (e: unknown) => setMsg({ err: true, text: e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits." : (e as Error).message });
  const special = draft.special_ad_categories.length > 0;

  async function save() {
    setMsg(undefined);
    try {
      await api(`${base}/ads/campaigns/${c!.id}`, { method: "PATCH", body: JSON.stringify({
        name: draft!.name, objective: draft!.objective, brief: { offer: draft!.brief.offer, audience: draft!.brief.audience, goal: draft!.brief.goal, notes: draft!.brief.notes },
        audience: draft!.audience, creative: draft!.creative, landingUrl: draft!.landing_url || null, dailyBudgetMinor: draft!.daily_budget_minor, startDate: draft!.start_date || null, endDate: draft!.end_date || null,
        specialAdCategories: draft!.special_ad_categories,
      }) });
      setMsg({ text: open ? "Saved. The open request was cancelled because the campaign changed." : "Saved and checked." });
      await reload();
    } catch (e) { fail(e); }
  }
  async function aiDraft() {
    setMsg(undefined);
    try { const r = await api<{ job: { id: string } }>(`${base}/ads/campaigns/${c!.id}/draft`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: "{}" }); setJob(r.job.id); } catch (e) { fail(e); }
  }
  async function request(action: string, extra: Record<string, unknown> = {}) {
    setMsg(undefined);
    try {
      await api(`${base}/ads/campaigns/${c!.id}/actions`, { method: "POST", body: JSON.stringify({ action, ...extra }) });
      setMsg({ text: action === "pause" || action === "end" ? "Done — the platform updates in a moment." : canApprove && !c!.policy?.require_separate_approver ? "Requested. Approve it below." : "Requested. An owner or admin needs to approve it." });
      await reload();
    } catch (e) { fail(e); }
  }
  async function runSearch() {
    try { const r = await api<{ data: Array<Record<string, unknown>> }>(`/workspaces/${workspaceId}/ads/accounts/${c!.connection_id}/search?kind=${search.kind}&q=${encodeURIComponent(search.q)}`); setSearch({ ...search, results: r.data }); } catch (e) { fail(e); }
  }
  const t = report.data?.totals;

  return (
    <div>
      <Link href={`/w/${workspaceId}/b/${brandId}/ads`} className="mb-3 inline-flex min-h-8 items-center gap-1.5 rounded-[8px] text-[13px] font-medium text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]"><ArrowLeft size={15} aria-hidden />Ads</Link>
      <PageHeader eyebrow={c.platform === "google" ? "Google Search campaign" : "Meta campaign"} title={c.name}
        description={<span className="flex flex-wrap items-center gap-2 text-[13px]">
          <Badge tone={statusTone(c.status)}>{c.status}</Badge>
          <Badge>{c.platform === "google" ? "Google Search" : "Meta"}</Badge>
          {c.daily_budget_minor != null && <span className="tabular text-[var(--text-muted)]">{money(c.daily_budget_minor, c.currency)}/day</span>}
          {c.external.campaignId && <span className="text-[var(--text-subtle)]">platform id {c.external.campaignId}</span>}
        </span>} />

      <div className="flex flex-col gap-5">
        <ProviderNotice workspaceId={workspaceId} need="ai" what="Drafting the brief, audience and copy" />
        {c.last_error && <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] px-3.5 py-2.5 text-sm text-[var(--danger)]">{c.last_error}</p>}
        {msg && <p className={cn("rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}
        {job && <JobProgress workspaceId={workspaceId} jobId={job} label="Drafting brief, audience and copy" onDone={() => { setJob(undefined); void reload(); }} />}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-8">
            <Card>
              <CardHeader title="Brief" action={editable && <Button variant="soft" size="sm" onClick={() => void aiDraft()} disabled={dirty}><Sparkles size={14} aria-hidden />Draft with AI · 3 credits</Button>} />
              <div className="flex flex-col gap-3.5 text-sm">
                {draft.brief.summary && (
                  <div className="rounded-[12px] bg-[var(--accent-soft)] px-4 py-3 leading-relaxed">
                    {draft.brief.summary}
                    {draft.brief.angles?.length ? <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">Angles: {draft.brief.angles.join(" · ")}</p> : null}
                  </div>
                )}
                <label className={lbl}>Name<Input value={draft.name} disabled={!editable} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className={lbl}>Offer<Input value={draft.brief.offer ?? ""} disabled={!editable} onChange={(e) => setDraft({ ...draft, brief: { ...draft.brief, offer: e.target.value } })} placeholder="What are you promoting?" /></label>
                  <label className={lbl}>Who should see it<Input value={draft.brief.audience ?? ""} disabled={!editable} onChange={(e) => setDraft({ ...draft, brief: { ...draft.brief, audience: e.target.value } })} /></label>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                  <label className={lbl}>Objective
                    <select className="field h-10" disabled={!editable} value={draft.objective} onChange={(e) => setDraft({ ...draft, objective: e.target.value })} aria-label="Objective">
                      {Object.entries(OBJECTIVES[c.platform]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </label>
                  <label className={lbl}>₹/day<Input type="number" min={1} disabled={!editable} value={draft.daily_budget_minor != null ? draft.daily_budget_minor / 100 : ""} onChange={(e) => setDraft({ ...draft, daily_budget_minor: e.target.value ? Math.round(Number(e.target.value) * 100) : null })} aria-label="Daily budget" /></label>
                  <label className={lbl}>Start<Input type="date" disabled={!editable} value={draft.start_date ?? ""} onChange={(e) => setDraft({ ...draft, start_date: e.target.value || null })} /></label>
                  <label className={lbl}>End<Input type="date" disabled={!editable} value={draft.end_date ?? ""} onChange={(e) => setDraft({ ...draft, end_date: e.target.value || null })} /></label>
                </div>
                <label className={lbl}>Landing page<Input type="url" disabled={!editable} value={draft.landing_url ?? ""} onChange={(e) => setDraft({ ...draft, landing_url: e.target.value })} placeholder="https://" /></label>
              </div>
            </Card>

            <Card>
              <CardHeader title="Audience" description="Locations and interests come from the ad platform itself, so their ids are real." />
              <div className="flex flex-col gap-3.5 text-sm">
                {(draft.audience.locations.length > 0 || (c.platform === "meta" && draft.audience.interests.length > 0)) && (
                  <div className="flex flex-wrap gap-1.5">
                    {draft.audience.locations.map((l) => <span key={l.key} className={cn(chip, "bg-[var(--surface-2)]", !editable && "pr-2.5")}>{l.name}{editable && <button type="button" className="grid h-6 w-6 place-items-center rounded-[6px] text-[var(--text-subtle)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]" aria-label={`Remove ${l.name}`} onClick={() => setAud({ locations: draft.audience.locations.filter((x) => x.key !== l.key) })}><X size={13} /></button>}</span>)}
                    {c.platform === "meta" && draft.audience.interests.map((i) => <span key={i.id} className={cn(chip, "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]", !editable && "pr-2.5")}>{i.name}{editable && <button type="button" className="grid h-6 w-6 place-items-center rounded-[6px] hover:bg-[color-mix(in_srgb,var(--success)_18%,transparent)]" aria-label={`Remove ${i.name}`} onClick={() => setAud({ interests: draft.audience.interests.filter((x) => x.id !== i.id) })}><X size={13} /></button>}</span>)}
                  </div>
                )}
                {editable && (
                  <div className="flex flex-col gap-2 rounded-[12px] bg-[var(--bg)] p-3">
                    <div className="flex flex-wrap gap-2">
                      {c.platform === "meta" && <select className="field h-10 w-auto" value={search.kind} onChange={(e) => setSearch({ kind: e.target.value as "geo" | "interest", q: "", results: [] })} aria-label="Search for"><option value="geo">Locations</option><option value="interest">Interests</option></select>}
                      <Input className="min-w-0 flex-1" value={search.q} onChange={(e) => setSearch({ ...search, q: e.target.value })} placeholder={search.kind === "geo" ? "Search a city, state or country" : "Search interests"} aria-label="Search" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runSearch(); } }} />
                      <Button variant="secondary" onClick={() => void runSearch()}>Search</Button>
                    </div>
                    {search.results.length > 0 && <div className="flex flex-wrap gap-1.5">{search.results.slice(0, 12).map((r) => (
                      <button type="button" key={String(r.key ?? r.id)} className="inline-flex h-7 items-center gap-1 rounded-[8px] bg-[var(--surface)] px-2.5 text-[13px] shadow-[inset_0_0_0_1px_var(--border)] transition-[box-shadow,color] duration-[var(--dur)] hover:text-[var(--accent-ink)] hover:shadow-[inset_0_0_0_1px_var(--accent)]" onClick={() => {
                        if (search.kind === "interest") setAud({ interests: [...draft.audience.interests.filter((x) => x.id !== String(r.id)), { id: String(r.id), name: String(r.name) }] });
                        else setAud({ locations: [...draft.audience.locations.filter((x) => x.key !== String(r.key)), { key: String(r.key), name: String(r.name), type: (c.platform === "google" ? "geo_target" : (r.type as "country" | "region" | "city")) }] });
                      }}><Plus size={12} aria-hidden />{String(r.name)}{r.type ? <span className="text-[var(--text-subtle)]"> ({String(r.type)})</span> : ""}</button>
                    ))}</div>}
                  </div>
                )}
                {c.platform === "google" ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <label className={lbl}>Keywords (one per line; prefix [exact] or &quot;phrase&quot;)<textarea className="field min-h-32 py-2.5 font-normal" disabled={!editable}
                      value={draft.audience.keywords.map((k) => (k.match === "EXACT" ? `[${k.text}]` : k.match === "PHRASE" ? `"${k.text}"` : k.text)).join("\n")}
                      onChange={(e) => setAud({ keywords: lines(e.target.value).slice(0, 50).map((l) => (l.startsWith("[") ? { text: l.replace(/^\[|\]$/g, ""), match: "EXACT" as const } : l.startsWith('"') ? { text: l.replace(/^"|"$/g, ""), match: "PHRASE" as const } : { text: l, match: "BROAD" as const })) })} /></label>
                    <label className={lbl}>Negative keywords (one per line)<textarea className="field min-h-32 py-2.5 font-normal" disabled={!editable} value={draft.audience.negativeKeywords.join("\n")} onChange={(e) => setAud({ negativeKeywords: lines(e.target.value).slice(0, 50) })} /></label>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex items-center gap-2 text-[13px] font-medium [&_input]:font-normal">Age<Input className="w-20" type="number" min={18} max={65} disabled={!editable || special} value={draft.audience.ageMin} onChange={(e) => setAud({ ageMin: Number(e.target.value) })} /><span aria-hidden className="text-[var(--text-subtle)]">–</span><Input className="w-20" type="number" min={18} max={65} disabled={!editable || special} value={draft.audience.ageMax} onChange={(e) => setAud({ ageMax: Number(e.target.value) })} /></label>
                      <select className="field h-10 w-auto" disabled={!editable || special} value={draft.audience.genders.join(",")} onChange={(e) => setAud({ genders: e.target.value ? [e.target.value as "male" | "female"] : [] })} aria-label="Gender"><option value="">All genders</option><option value="female">Women</option><option value="male">Men</option></select>
                    </div>
                    <fieldset className="flex flex-wrap gap-2 text-[13px]"><legend className="sr-only">Special ad categories</legend>
                      {META_SPECIAL_CATEGORIES.map((k) => <label key={k} className="inline-flex min-h-8 items-center gap-2 rounded-[8px] bg-[var(--surface-2)] px-2.5 capitalize"><input type="checkbox" disabled={!editable} checked={draft.special_ad_categories.includes(k)} onChange={(e) => setDraft({ ...draft, special_ad_categories: e.target.checked ? [...draft.special_ad_categories, k] : draft.special_ad_categories.filter((x) => x !== k), ...(e.target.checked && { audience: { ...draft.audience, ageMin: 18, ageMax: 65, genders: [] } }) })} />{k.toLowerCase().replace(/_/g, " ")}</label>)}
                    </fieldset>
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Ad" description={c.platform === "google" ? `Responsive search ad: ${RSA.headlines.min}–${RSA.headlines.max} headlines (≤ ${RSA.headlines.chars} characters), ${RSA.descriptions.min}–${RSA.descriptions.max} descriptions (≤ ${RSA.descriptions.chars}). Google mixes them.` : undefined} />
              <div className="flex flex-col gap-3 text-sm">
                {c.platform === "google" ? (
                  <>
                    <p className="text-[13px] font-medium">Headlines</p>
                    {Array.from({ length: Math.min(RSA.headlines.max, Math.max(3, (g.headlines ?? []).length + (editable ? 1 : 0))) }, (_, i) => (
                      <div key={`h${i}`} className="flex items-center gap-3"><Input disabled={!editable} value={g.headlines?.[i] ?? ""} placeholder={`Headline ${i + 1}`} onChange={(e) => { const h = [...(g.headlines ?? [])]; h[i] = e.target.value; setCreative({ headlines: h.filter((x, j) => x || j < i) }); }} /><Counter text={g.headlines?.[i] ?? ""} max={RSA.headlines.chars} measure={googleLength} /></div>
                    ))}
                    <p className="mt-2 text-[13px] font-medium">Descriptions</p>
                    {Array.from({ length: Math.min(RSA.descriptions.max, Math.max(2, (g.descriptions ?? []).length + (editable ? 1 : 0))) }, (_, i) => (
                      <div key={`d${i}`} className="flex items-center gap-3"><Input disabled={!editable} value={g.descriptions?.[i] ?? ""} placeholder={`Description ${i + 1}`} onChange={(e) => { const d = [...(g.descriptions ?? [])]; d[i] = e.target.value; setCreative({ descriptions: d.filter((x, j) => x || j < i) }); }} /><Counter text={g.descriptions?.[i] ?? ""} max={RSA.descriptions.chars} measure={googleLength} /></div>
                    ))}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-muted)]">{(draft.landing_url ?? "example.com").replace(/^https?:\/\//, "").split("/")[0]}/<Input className="w-28" disabled={!editable} value={g.path1 ?? ""} onChange={(e) => setCreative({ path1: e.target.value })} aria-label="Path 1" />/<Input className="w-28" disabled={!editable} value={g.path2 ?? ""} onChange={(e) => setCreative({ path2: e.target.value })} aria-label="Path 2" /></div>
                  </>
                ) : (
                  <>
                    <label className={lbl}><span className="flex justify-between gap-2">Primary text <Counter text={m.primaryText ?? ""} max={META_RECOMMENDED.primaryText} /></span><textarea className="field min-h-24 py-2.5 font-normal" disabled={!editable} value={m.primaryText ?? ""} onChange={(e) => setCreative({ primaryText: e.target.value })} /></label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={lbl}><span className="flex justify-between gap-2">Headline <Counter text={m.headline ?? ""} max={META_RECOMMENDED.headline} /></span><Input disabled={!editable} value={m.headline ?? ""} onChange={(e) => setCreative({ headline: e.target.value })} /></label>
                      <label className={lbl}><span className="flex justify-between gap-2">Description <Counter text={m.description ?? ""} max={META_RECOMMENDED.description} /></span><Input disabled={!editable} value={m.description ?? ""} onChange={(e) => setCreative({ description: e.target.value })} /></label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select className="field h-10 w-auto capitalize" disabled={!editable} value={m.cta ?? "LEARN_MORE"} onChange={(e) => setCreative({ cta: e.target.value })} aria-label="Button">{META_CTAS.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ").toLowerCase()}</option>)}</select>
                      {editable && <Button variant="secondary" onClick={() => setPicker(true)}><ImageIcon size={16} aria-hidden />{m.mediaAssetId ? "Change image" : "Choose image"}</Button>}
                      {m.mediaAssetId && <Badge tone="success">image chosen</Badge>}
                    </div>
                    {m.alternatives && editable && (
                      <details className="rounded-[12px] bg-[var(--bg)] px-3 py-2 text-[13px]"><summary className="cursor-pointer select-none py-1 font-medium text-[var(--text-muted)] hover:text-[var(--text)]">AI alternatives</summary>
                        {m.alternatives.primaryTexts.map((t) => <button type="button" key={t} className="mt-1.5 block text-left hover:text-[var(--accent-ink)] hover:underline" onClick={() => setCreative({ primaryText: t })}>{t}</button>)}
                        {m.alternatives.headlines.map((t) => <button type="button" key={t} className="mt-1.5 block text-left font-medium hover:text-[var(--accent-ink)] hover:underline" onClick={() => setCreative({ headline: t })}>{t}</button>)}
                      </details>
                    )}
                  </>
                )}
                {editable && <div className="mt-1 flex gap-2 border-t border-[var(--border)] pt-4"><Button disabled={!dirty} onClick={() => void save()}>Save & check</Button>{dirty && <Button variant="ghost" onClick={() => setDraft(c)}>Discard</Button>}</div>}
                {!editable && c.status !== "draft" && c.status !== "failed" && <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-subtle)]"><Lock size={13} aria-hidden />This campaign exists on the platform: only budget, pausing and ending can change here.</p>}
              </div>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-5 lg:col-span-4">
            <Card>
              <CardHeader title="Pre-launch checks" />
              {!c.compliance ? <p className="text-sm text-[var(--text-muted)]">Not checked yet.</p> : (
                <div className="flex flex-col gap-3 text-sm">
                  <Badge tone={c.compliance.passed ? "success" : "danger"}>{c.compliance.passed ? "No blocking issues" : `${issues.filter((i) => i.severity === "error").length} blocking`}</Badge>
                  {issues.length > 0 && <ul className="flex flex-col gap-2">{issues.map((i, k) => <li key={k} className={cn("flex gap-2 text-[13px] leading-snug", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{i.severity === "error" ? <CircleX size={15} aria-hidden className="mt-px shrink-0" /> : <CircleAlert size={15} aria-hidden className="mt-px shrink-0" />}{i.message}</li>)}</ul>}
                  {c.compliance.passed && issues.length === 0 && <p className="inline-flex items-center gap-1.5 text-[13px] text-[var(--success)]"><CircleCheck size={15} aria-hidden />Nothing to fix</p>}
                  <p className="text-xs leading-relaxed text-[var(--text-subtle)]">Catches common reasons for disapproval and claims a reviewer should check. The platform still reviews every ad.</p>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="Actions" />
              <div className="flex flex-col gap-2.5 text-sm">
                {!c.policy?.manage_enabled && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] px-3 py-2 text-[13px] text-[var(--warning)]">Campaign management is off for this ad account. An owner can switch it on in Settings → Ad accounts.</p>}
                {open && <div className="rounded-[12px] bg-[var(--bg)] p-3 text-[13px]"><Badge tone="warning">{open.action.replace("_", " ")} · {open.status}</Badge><p className="mt-1.5 leading-relaxed text-[var(--text-muted)]">{open.summary}</p></div>}
                {canManage && !open && c.allowedActions.map((a) => a === "budget_change" ? (
                  <div key={a} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--bg)] p-2">
                    <span className="relative block w-28"><span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]">₹</span><Input className="pl-7" type="number" min={1} placeholder="/day" value={newBudget} onChange={(e) => setNewBudget(e.target.value)} aria-label="New daily budget" /></span>
                    <Button variant="secondary" className="flex-1" disabled={!newBudget} onClick={() => void request("budget_change", { dailyBudgetMinor: Math.round(Number(newBudget) * 100) })}>{LABEL[a]}</Button>
                  </div>
                ) : (
                  <Button key={a} variant={a === "end" ? "danger" : a === "pause" ? "secondary" : "primary"} className="w-full" disabled={dirty || (a === "launch" && !c.compliance?.passed)}
                    onClick={() => a === "end" ? setConfirm({ title: "End campaign", summary: `"${c.name}" will be paused on the platform permanently.`, phrase: null, label: "End", danger: true, run: () => request("end") }) : void request(a)}>{LABEL[a]}</Button>
                ))}
                {canApprove && open?.status === "pending" && (
                  <div className="flex gap-2">
                    <Button className="flex-1" onClick={() => setConfirm({ title: `Approve: ${open.action.replace("_", " ")}`, summary: open.summary, phrase: open.payload.confirm ?? null, label: "Approve", danger: true, run: async (t) => { await api(`${base}/ads/requests/${open.id}/decide`, { method: "POST", body: JSON.stringify({ decision: "approved", confirmation: t }) }); celebrate(); await reload(); } })}>Approve…</Button>
                    <Button variant="ghost" onClick={() => void api(`${base}/ads/requests/${open.id}/decide`, { method: "POST", body: JSON.stringify({ decision: "rejected" }) }).then(reload).catch(fail)}>Reject</Button>
                  </div>
                )}
                {canManage && open?.status === "pending" && <Button variant="ghost" onClick={() => void api(`${base}/ads/requests/${open.id}/cancel`, { method: "POST", body: "{}" }).then(reload).catch(fail)}>Withdraw request</Button>}
                {c.actions.length > 0 && (
                  <ol className="relative mt-2 flex flex-col gap-2.5 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
                    {c.actions.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex gap-2.5">
                        <span aria-hidden className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", a.status === "failed" ? "bg-[var(--danger)]" : a.status === "done" ? "bg-[var(--success)]" : "bg-[var(--border-strong)]")} />
                        <span><span className="font-medium text-[var(--text)]">{a.action.replace("_", " ")}</span> · <span className={a.status === "failed" ? "text-[var(--danger)]" : ""}>{a.status}</span>{a.error ? ` — ${a.error}` : ""}<span className="block text-[var(--text-subtle)]">{new Date(a.created_at).toLocaleString()}</span></span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Results" description="Last 30 days" />
              {!t ? <p className="rounded-[12px] bg-[var(--bg)] px-4 py-4 text-[13px] leading-relaxed text-[var(--text-muted)]">{report.data?.note ?? "No data yet. Numbers arrive with the next ads sync (every 2 hours)."}</p> : (
                <div className="flex flex-col gap-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {([["Spend", money(t.spendMinor, c.currency)], ["Clicks", t.clicks.toLocaleString("en-IN")], ["CTR", t.ctr == null ? "—" : `${(t.ctr * 100).toFixed(2)}%`], ["CPC", money(t.cpcMinor, c.currency)], ["Conversions", String(t.conversions)], ["Cost / conv.", money(t.cpaMinor, c.currency)]] as const).map(([k, v]) => (
                      <div key={k}><dt className="text-xs text-[var(--text-subtle)]">{k}</dt><dd className="tabular font-display text-lg font-medium leading-tight">{v}</dd></div>
                    ))}
                  </dl>
                  <LineChart label="Spend per day" points={report.data!.series.map((s) => ({ date: s.date, value: s.spendMinor / 100 }))} format={(n) => `₹${n.toLocaleString("en-IN")}`} height={130} />
                </div>
              )}
              {report.data?.account?.capMinor != null && <p className={cn("mt-3 text-[13px]", report.data.account.level === "ok" ? "text-[var(--text-muted)]" : "text-[var(--warning)]")}>Ad account this month: {money(report.data.account.monthSpendMinor, c.currency)} of {money(report.data.account.capMinor, c.currency)} cap.</p>}
            </Card>
          </div>
        </div>
      </div>

      {picker && <MediaPicker workspaceId={workspaceId} kinds={["image"]} title="Ad image" onClose={() => setPicker(false)} onPick={(a) => { setCreative({ mediaAssetId: a[0]?.id ?? null }); setPicker(false); }} />}
      {confirm && <ConfirmDialog title={confirm.title} summary={confirm.summary} phrase={confirm.phrase} actionLabel={confirm.label} danger={confirm.danger} onClose={() => setConfirm(undefined)} onConfirm={async (t) => { await confirm.run(t); }} />}
    </div>
  );
}
