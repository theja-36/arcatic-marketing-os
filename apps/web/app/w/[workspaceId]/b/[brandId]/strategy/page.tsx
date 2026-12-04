"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Check, CircleAlert, Plus, Sparkles, TriangleAlert, X } from "lucide-react";
import { CHANNELS, CONTENT_TYPES, StrategyPlanSchema, addDays, checkPlan, nextMonday, type StrategyPlan } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Select, Skeleton, Textarea, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { ProviderNotice } from "@/components/ProviderNotice";
import { JobProgress } from "@/components/plan/JobProgress";
import { RowsEditor } from "@/components/plan/RowsEditor";
import { Spot } from "@/components/art/Spots";
import { channelDot, channelLabel } from "@/lib/channels";

type StrategyRow = { id: string; title: string; status: string; starts_on: string; ends_on: string; revision: number; generation_job_id: string | null; activated_at: string | null };
type Strategy = StrategyRow & { plan: StrategyPlan | null; validation: { notes?: string[]; error?: string } | null; issues: string[] };
const uid = () => crypto.randomUUID().slice(0, 8);
const statusTone = (s: string) => (s === "active" ? "success" : s === "failed" ? "danger" : s === "generating" ? "accent" : "neutral");
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const soft = (tone: "danger" | "warning" | "success") => cn("flex items-start gap-2 rounded-[12px] px-3.5 py-2.5 text-sm",
  tone === "danger" ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : tone === "warning" ? "bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-[var(--warning)]" : "bg-[color-mix(in_srgb,var(--success)_11%,transparent)] text-[var(--success)]");

function NewStrategy({ base, defaultChannels, onStarted, onClose }: { base: string; defaultChannels: string[]; onStarted: (strategyId: string, jobId: string) => void; onClose: () => void }) {
  const [channels, setChannels] = useState<string[]>(defaultChannels);
  const [startsOn, setStartsOn] = useState(nextMonday(addDays(new Date().toISOString().slice(0, 10), 1)));
  const [weeks, setWeeks] = useState(13);
  const [goals, setGoals] = useState("");
  const [constraints, setConstraints] = useState("");
  const [focus, setFocus] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setChannels(defaultChannels), [defaultChannels]);
  const price = useAiPrice(useParams<{ workspaceId: string }>().workspaceId);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ strategy: { id: string }; job: { id: string } }>(`${base}/strategies`, {
        method: "POST", idempotencyKey: crypto.randomUUID(),
        body: JSON.stringify({ startsOn, weeks, channels, goals: goals.split("\n").map((g) => g.trim()).filter(Boolean), constraints: constraints || undefined, focus: focus || undefined }),
      });
      onStarted(r.strategy.id, r.job.id);
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits (a strategy uses about 10)." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="pop">
      <form onSubmit={go} className="grid gap-4 sm:grid-cols-2">
        <CardHeader className="mb-0 sm:col-span-2" title="New marketing strategy" description="Written from your Brand Kit, knowledge and goals. You can change every part before activating it."
          action={<Button type="button" variant="ghost" size="sm" onClick={onClose} aria-label="Close"><X size={16} aria-hidden /></Button>} />
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">Start (Monday)<Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">Length
          <Select className="font-normal" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
            <option value={4}>4 weeks</option><option value={8}>8 weeks</option><option value={13}>13 weeks (90 days)</option><option value={26}>26 weeks</option>
          </Select>
        </label>
        <div className="flex flex-col gap-2 sm:col-span-2"><span className="text-[13px] font-medium">Channels</span>
          <div className="flex flex-wrap gap-2">{CHANNELS.filter((c) => c !== "website").map((c) => {
            const on = channels.includes(c);
            return (
              <button type="button" key={c} aria-pressed={on} onClick={() => setChannels((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}
                className={cn("inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm transition-[background-color,color,box-shadow] duration-[var(--dur)]",
                  on ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:text-[var(--text)]")}>
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}
              </button>
            );
          })}</div>
        </div>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">Goals (optional, one per line)<Textarea className="font-normal" value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="Defaults to your onboarding goals" /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">Constraints<Textarea className="font-normal" value={constraints} onChange={(e) => setConstraints(e.target.value)} placeholder="Budget, team time, things to avoid" /></label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">Anything specific?<Input className="font-normal" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. launch the new lunch subscription in February" /></label>
        {err && <p role="alert" className={cn(soft("danger"), "sm:col-span-2")}><CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />{err}</p>}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={busy || !channels.length}><Sparkles size={16} aria-hidden />{busy ? "Starting…" : `Generate strategy (≈${price({ estimate: 10, max: 10 }).estimate} credits)`}</Button>
          {!channels.length && <span className="text-[13px] text-[var(--text-subtle)]">Choose at least one channel</span>}
        </div>
      </form>
    </Card>
  );
}

function Section({ title, children, hint, className }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <CardHeader title={title} description={hint} />
      {children}
    </Card>
  );
}

function Editor({ base, workspaceId, strategy, canEdit, onSaved }: { base: string; workspaceId: string; strategy: Strategy; canEdit: boolean; onSaved: () => void }) {
  const { brandId } = useParams<{ brandId: string }>();
  const [plan, setPlan] = useState<StrategyPlan>(strategy.plan!);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [weekStart, setWeekStart] = useState(strategy.plan!.weeks.find((w) => w.weekStart >= nextMonday(new Date().toISOString().slice(0, 10)))?.weekStart ?? strategy.plan!.weeks[0]?.weekStart ?? "");
  const [weeksToPlan, setWeeksToPlan] = useState(1);
  const [autoApprove, setAutoApprove] = useState(false);
  const [planJob, setPlanJob] = useState<string>();
  // activating a strategy creates its campaigns, so only briefs without one can still be set up step by step
  const campaigns = useApi<{ data: Array<{ strategy_id: string | null; plan_key: string | null }> }>(`${base}/campaigns`);
  const open = campaigns.data ? (strategy.plan?.campaigns ?? []).filter((c) => !campaigns.data!.data.some((x) => x.strategy_id === strategy.id && x.plan_key === c.key)) : [];
  useEffect(() => { setPlan(strategy.plan!); setDirty(false); }, [strategy.revision, strategy.plan]);
  const update = <K extends keyof StrategyPlan>(k: K, v: StrategyPlan[K]) => { setPlan((p) => ({ ...p, [k]: v })); setDirty(true); };
  const issues = useMemo(() => checkPlan(plan, { startsOn: strategy.starts_on, endsOn: strategy.ends_on }), [plan, strategy.starts_on, strategy.ends_on]);
  const channelsInPlan = useMemo(() => [...new Set(plan.channelMix.map((m) => m.channel))], [plan.channelMix]);
  const ro = !canEdit;
  const share = plan.pillars.reduce((s, p) => s + Number(p.share || 0), 0);

  async function save() {
    try {
      const parsed = StrategyPlanSchema.parse(plan);
      const r = await api<{ revision: number; warnings: string[] }>(`${base}/strategies/${strategy.id}/plan`, { method: "PUT", body: JSON.stringify({ revision: strategy.revision, plan: parsed }) });
      setMsg({ text: `Saved (revision ${r.revision}).${r.warnings.length ? ` Note: ${r.warnings.join(" ")}` : ""}` });
      setDirty(false);
      onSaved();
    } catch (e) {
      const details = e instanceof ApiError && Array.isArray(e.details) ? ` ${(e.details as Array<{ message: string }>).map((d) => d.message).join(" ")}` : "";
      setMsg({ err: true, text: e instanceof ApiError && e.code === "conflict" ? "Someone else saved this strategy. Reload to see their changes." : `${(e as Error).message}${details}` });
    }
  }
  async function activate() {
    try {
      const r = await api<{ campaigns: { created: number; kept: number } }>(`${base}/strategies/${strategy.id}/activate`, { method: "POST" });
      setMsg({ text: `Strategy is active. ${r.campaigns.created} campaign(s) created${r.campaigns.kept ? `, ${r.campaigns.kept} kept as you edited them` : ""}.` });
      onSaved();
      void campaigns.reload();
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    }
  }
  const price = useAiPrice(workspaceId);
  const planPrice = price({ estimate: weeksToPlan, max: weeksToPlan }).estimate;
  async function planWeeks() {
    try {
      const r = await api<{ job: { id: string } }>(`${base}/strategies/${strategy.id}/weekly-plan`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ weekStart, weeks: weeksToPlan, autoApprove }) });
      setPlanJob(r.job.id);
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {strategy.validation?.notes?.length ? (
        <div className={cn(soft("warning"), "flex-col gap-1")}>
          <p className="flex items-center gap-2 font-medium"><TriangleAlert size={16} aria-hidden />Adjusted automatically</p>
          <ul className="list-disc pl-11 text-[var(--text)]">{strategy.validation.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Section title="Summary & positioning" className="lg:col-span-7">
          <div className="flex flex-col gap-3">
            <Textarea disabled={ro} className="min-h-28" value={plan.summary} onChange={(e) => update("summary", e.target.value)} aria-label="Summary" />
            <Textarea disabled={ro} className="min-h-20" value={plan.positioning} onChange={(e) => update("positioning", e.target.value)} aria-label="Positioning" />
          </div>
        </Section>
        <Section title="Goals" className="lg:col-span-5">
          <RowsEditor readOnly={ro} rows={plan.goals} onChange={(v) => update("goals", v)} newRow={() => ({ id: uid(), goal: "", metric: "", target: "", timeframe: "" })}
            columns={[{ key: "goal", label: "Goal" }, { key: "metric", label: "Metric" }, { key: "target", label: "Target" }, { key: "timeframe", label: "Timeframe" }]} />
        </Section>
        <Section title="Audiences" className="lg:col-span-5">
          <RowsEditor readOnly={ro} rows={plan.audiences} onChange={(v) => update("audiences", v)} newRow={() => ({ id: uid(), name: "", insight: "", message: "" })}
            columns={[{ key: "name", label: "Audience" }, { key: "insight", label: "Insight", type: "textarea" }, { key: "message", label: "What we tell them", type: "textarea" }]} />
        </Section>
        <Section title="Content pillars" className="lg:col-span-7" hint={`Shares should add up to 100% (now ${share}%).`}>
          <RowsEditor readOnly={ro} rows={plan.pillars} onChange={(v) => update("pillars", v)} newRow={() => ({ id: uid(), name: "", description: "", share: 0, exampleTopics: [] })}
            columns={[{ key: "name", label: "Pillar" }, { key: "share", label: "Share %", type: "number" }, { key: "description", label: "Description", type: "textarea" }, { key: "exampleTopics", label: "Example topics", type: "list" }]} />
        </Section>
        <Section title="Channel mix & frequency" className="lg:col-span-7">
          <RowsEditor readOnly={ro} rows={plan.channelMix} onChange={(v) => update("channelMix", v)} newRow={() => ({ channel: "instagram", role: "", postsPerWeek: 1, contentTypes: ["social_post" as const] })}
            columns={[{ key: "channel", label: "Channel", type: "select", options: CHANNELS }, { key: "postsPerWeek", label: "Posts / week", type: "number" }, { key: "role", label: "Role", type: "textarea" }, { key: "contentTypes", label: "Content types", type: "multiselect", options: CONTENT_TYPES }]} />
        </Section>
        <Section title="Offers & CTAs" className="lg:col-span-5">
          <RowsEditor readOnly={ro} rows={plan.offers} onChange={(v) => update("offers", v)} newRow={() => ({ id: uid(), offer: "", cta: "", timing: "" })}
            columns={[{ key: "offer", label: "Offer" }, { key: "cta", label: "Call to action" }, { key: "timing", label: "When" }]} />
        </Section>
        <Section title="Campaigns" className="lg:col-span-12" hint="Activating the strategy turns these into campaigns you can run.">
          <RowsEditor readOnly={ro} rows={plan.campaigns} onChange={(v) => update("campaigns", v)}
            newRow={() => ({ key: `campaign-${uid()}`, name: "", theme: "", goal: "", startsOn: strategy.starts_on, endsOn: strategy.ends_on, audience: "", keyMessage: "", offer: "", cta: "", channels: channelsInPlan, contentTypes: ["social_post" as const], pillar: "", kpis: [] as string[] })}
            columns={[
              { key: "name", label: "Name" }, { key: "goal", label: "Goal" }, { key: "startsOn", label: "Starts", type: "date" }, { key: "endsOn", label: "Ends", type: "date" },
              { key: "theme", label: "Theme", type: "textarea" }, { key: "keyMessage", label: "Key message", type: "textarea" }, { key: "audience", label: "Audience" }, { key: "pillar", label: "Pillar" },
              { key: "offer", label: "Offer" }, { key: "cta", label: "CTA" }, { key: "channels", label: "Channels", type: "multiselect", options: channelsInPlan },
              { key: "contentTypes", label: "Content types", type: "multiselect", options: CONTENT_TYPES }, { key: "kpis", label: "KPIs", type: "list" },
            ]} />
          {canEdit && !dirty && open.length > 0 && (
            <p className="mt-4 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-muted)]">Or set one up step by step, choosing its dates and posts:{" "}
              {open.map((c, i) => (
                <span key={c.key}>{i > 0 && " · "}<Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/campaigns/new?strategy=${strategy.id}&key=${c.key}`}>{c.name || c.key}</Link></span>
              ))}
            </p>
          )}
        </Section>
        <Section title="Week by week" className="lg:col-span-12">
          <RowsEditor readOnly={ro} rows={plan.weeks} onChange={(v) => update("weeks", v)}
            columns={[{ key: "weekStart", label: "Week of" }, { key: "theme", label: "Theme" }, { key: "focus", label: "Focus", type: "textarea" }, { key: "campaigns", label: "Campaigns", type: "multiselect", options: plan.campaigns.map((c) => c.key) }]} />
        </Section>
        <Section title="Success metrics" className="lg:col-span-7">
          <RowsEditor readOnly={ro} rows={plan.metrics} onChange={(v) => update("metrics", v)} newRow={() => ({ metric: "", target: "", howMeasured: "" })}
            columns={[{ key: "metric", label: "Metric" }, { key: "target", label: "Target" }, { key: "howMeasured", label: "How we measure it" }]} />
        </Section>
        <Section title="Assumptions" className="lg:col-span-5" hint="One per line">
          <Textarea disabled={ro} className="min-h-28" value={plan.assumptions.join("\n")} onChange={(e) => update("assumptions", e.target.value.split("\n").filter((x) => x.trim()))} aria-label="Assumptions" />
        </Section>
        {plan.moments.length > 0 && (
          <Section title="Seasonal moments used" className="lg:col-span-12">
            <div className="flex flex-wrap gap-2">{plan.moments.map((m) => <Badge key={m.name + m.date}>{m.name} · {m.date}</Badge>)}</div>
          </Section>
        )}

        {strategy.status === "active" && canEdit && (
          <Card className="flex min-w-0 flex-col gap-4 lg:col-span-12">
            <CardHeader className="mb-0" title="Plan topics" description="Arcatic decides the posting slots from your channel mix and campaign dates, then writes a topic for each. Existing topics are never duplicated." />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Select className="w-auto max-w-full" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} aria-label="Week">
                {plan.weeks.map((w) => <option key={w.weekStart} value={w.weekStart}>Week of {w.weekStart}{w.theme ? ` — ${w.theme}` : ""}</option>)}
              </Select>
              <Select className="w-auto" value={weeksToPlan} onChange={(e) => setWeeksToPlan(Number(e.target.value))} aria-label="Weeks">
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} week{n > 1 ? "s" : ""}</option>)}
              </Select>
              <label className="flex min-h-10 cursor-pointer items-center gap-2"><input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} />Approve topics automatically</label>
              <Button onClick={planWeeks} disabled={!!planJob}><Sparkles size={16} aria-hidden />Plan {weeksToPlan} week{weeksToPlan > 1 ? "s" : ""} (≈{planPrice} credit{planPrice === 1 ? "" : "s"})</Button>
            </div>
            {planJob && <JobProgress workspaceId={workspaceId} jobId={planJob} label="Planning topics" onDone={(j) => {
              setPlanJob(undefined);
              const out = j.output as { created?: number; flagged?: number } | null;
              setMsg(j.status === "succeeded" ? { text: `${out?.created ?? 0} topic(s) added${out?.flagged ? `, ${out.flagged} flagged for review` : ""}. See Campaigns or Planner.` } : { err: true, text: j.error?.message ?? "Planning failed." });
            }} />}
          </Card>
        )}
      </div>

      {(issues.length > 0 || msg) && (
        <div className="flex flex-col gap-2">
          {issues.map((i) => <p key={i} className={soft("warning")}><TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />{i}</p>)}
          {msg && <p role="status" className={soft(msg.err ? "danger" : "success")}>{msg.err ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}</p>}
        </div>
      )}
      {canEdit && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 rounded-[16px] bg-[var(--surface)] p-3 pl-4 shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-3)]">
          <span className="mr-auto inline-flex items-center gap-2 text-sm text-[var(--text-muted)]">
            {dirty ? <><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--accent)]" /><span className="font-medium text-[var(--text)]">Unsaved changes</span></> : `Revision ${strategy.revision}`}
          </span>
          {dirty && <Button variant="ghost" onClick={() => { setPlan(strategy.plan!); setDirty(false); }}>Discard</Button>}
          <Button variant={dirty ? "primary" : "secondary"} onClick={save} disabled={!dirty}>Save</Button>
          {strategy.status !== "active" && <Button onClick={activate} disabled={dirty}>Activate strategy</Button>}
        </div>
      )}
    </div>
  );
}

export default function StrategyPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const list = useApi<{ data: StrategyRow[] }>(`${base}/strategies`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const onboarding = useApi<{ answers: { channels?: string[] } }>(`${base}/onboarding`);
  const canEdit = ["owner", "admin", "editor"].includes(ws.data?.role ?? "");
  const selectedId = search.get("s") ?? list.data?.data.find((s) => s.status === "active")?.id ?? list.data?.data[0]?.id;
  const selected = useApi<Strategy>(selectedId ? `${base}/strategies/${selectedId}` : null);
  const [creating, setCreating] = useState(false);
  const [job, setJob] = useState<string>();
  const defaultChannels = useMemo(() => (onboarding.data?.answers.channels ?? []).filter((c) => c !== "website"), [onboarding.data]);
  const strategies = list.data?.data ?? [];
  // failed attempts stay out of the way unless asked for (or one of them is open)
  const [showFailed, setShowFailed] = useState(false);
  const failedCount = strategies.filter((s) => s.status === "failed").length;
  const shown = showFailed ? strategies : strategies.filter((s) => s.status !== "failed" || s.id === selectedId);
  const hiddenFailed = strategies.length - shown.length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Plan" title="Strategy" description="The plan for the coming weeks: goals, audiences, pillars, channels and the campaigns that carry them."
        art={<Spot name="map" />}
        actions={canEdit && strategies.length > 0 && <Button variant={creating ? "ghost" : "secondary"} onClick={() => setCreating((x) => !x)}>{!creating && <Plus size={16} aria-hidden />}{creating ? "Close" : "New strategy"}</Button>} />
      <ProviderNotice workspaceId={workspaceId} need="ai" what="Writing a strategy or planning topics" />
      {list.loading && !list.data && <div className="flex flex-wrap gap-2" aria-busy="true"><Skeleton className="h-14 w-56 rounded-[12px]" /><Skeleton className="h-14 w-56 rounded-[12px]" /></div>}
      {strategies.length > 0 && (
        <div className="flex flex-wrap items-stretch gap-2" role="group" aria-label="Strategies">
          {shown.map((s) => {
            const on = s.id === selectedId;
            return (
              <button key={s.id} type="button" aria-current={on ? "true" : undefined} onClick={() => router.push(`?s=${s.id}`)}
                className={cn("flex min-w-0 max-w-full flex-col items-start gap-1 rounded-[12px] px-3.5 py-2.5 text-left transition-[background-color,box-shadow] duration-[var(--dur)]",
                  on ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-1)]" : "bg-[var(--surface-2)] hover:bg-[var(--surface)] hover:shadow-[inset_0_0_0_1px_var(--border-strong)]")}>
                <span className="flex max-w-full items-center gap-2"><span className="truncate text-sm font-medium">{s.title}</span><Badge tone={statusTone(s.status)}>{sentence(s.status)}</Badge></span>
                <span className="tabular text-xs text-[var(--text-subtle)]">{short(s.starts_on)} – {short(s.ends_on)}</span>
              </button>
            );
          })}
          {(hiddenFailed > 0 || (showFailed && failedCount > 0)) && (
            <button type="button" onClick={() => setShowFailed((x) => !x)} aria-expanded={showFailed}
              className="self-center rounded-[10px] px-3 py-2 text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
              {showFailed ? "Hide failed attempts" : `${hiddenFailed} failed attempt${hiddenFailed === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      )}
      {creating && <NewStrategy base={base} defaultChannels={defaultChannels} onClose={() => setCreating(false)} onStarted={(sid, jid) => { setCreating(false); setJob(jid); router.push(`?s=${sid}`); void list.reload(); }} />}
      {job && <JobProgress workspaceId={workspaceId} jobId={job} label="Writing your strategy" onDone={() => { setJob(undefined); void list.reload(); void selected.reload(); }} />}
      {list.data?.data.length === 0 && !creating && (
        <EmptyState art={<Spot name="map" />} title="No strategy yet" body="Generate a 90-day plan from your Brand Kit, knowledge and goals. You can edit every part of it before activating."
          action={canEdit ? <Button onClick={() => setCreating(true)}><Sparkles size={16} aria-hidden />New strategy</Button> : undefined} />
      )}
      {selected.data?.status === "failed" && <p role="alert" className={soft("danger")}><CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />This strategy couldn&apos;t be generated: {selected.data.validation?.error ?? "unknown error"}.</p>}
      {selected.data?.status === "generating" && !job && selected.data.generation_job_id && <JobProgress workspaceId={workspaceId} jobId={selected.data.generation_job_id} label="Writing your strategy" onDone={() => { void selected.reload(); void list.reload(); }} />}
      {selectedId && selected.loading && !selected.data && <div className="grid gap-5 lg:grid-cols-12" aria-busy="true"><Skeleton className="h-48 rounded-[16px] lg:col-span-7" /><Skeleton className="h-48 rounded-[16px] lg:col-span-5" /></div>}
      {selected.data?.plan && <Editor key={selected.data.id} base={base} workspaceId={workspaceId} strategy={selected.data} canEdit={canEdit} onSaved={() => { void selected.reload(); void list.reload(); }} />}
    </div>
  );
}
