"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarRange, Plug, Sparkles, Target } from "lucide-react";
import { CHANNELS, CONTENT_TYPES, canTransition, canReference, contentCost, mondayOf, postTime, reviewDueAt, sumEstimates, topicGenerationInput, type CampaignStatus, type ContentType } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, Input, Metric, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { CadenceGrid, Pipeline, STAGES, stageOf, type ItemLite } from "@/components/campaign/parts";
import { LoadFailed } from "@/components/LoadFailed";
import { ScheduleCampaign } from "@/components/campaign/ScheduleCampaign";
import { BulkRewrite } from "@/components/content/BulkRewrite";
import { ProviderNotice } from "@/components/ProviderNotice";
import { costLabel, shortCost } from "@/lib/credits";

type Topic = { id: string; title: string; angle: string | null; pillar: string | null; channel: string | null; content_type: string; planned_for: string | null; cta: string | null; notes: string | null; status: string; status_note: string | null; origin: string; content_item_id: string | null };
type Campaign = {
  id: string; name: string; goal: string | null; status: CampaignStatus; revision: number; starts_on: string | null; ends_on: string | null; channels: string[]; content_types: string[];
  frequency: Record<string, { perWeek: number }>; context: string | null; reference_source_ids: string[] | null; reference_media_ids: string[] | null;
  review_window_hours: number; generation_schedule: { mode: "immediate" | "scheduled" | "manual"; leadDays: number; maxPerDay: number };
  brief: { theme: string; keyMessage: string; offer: string; cta: string; audience: string; kpis: string[] };
  last_runner_event: { message: string; at: string } | null; next_generation_at: string | null;
  topics: Topic[]; runner: { paused: boolean; generated: number; inFlight: number; lastEvent: string } | null;
};
type Item = ItemLite & { title: string | null; type: string; updated_at: string; current: { validation_report: { passed?: boolean } | null } | null };

const topicTone = (s: string) => (s === "done" ? "success" : s === "approved" ? "accent" : s === "failed" || s === "blocked" ? "danger" : s === "in_production" ? "warning" : "neutral");
const itemTone = (s: string) => (s === "published" || s === "approved" ? "success" : s === "in_review" || s === "scheduled" ? "accent" : s === "changes_requested" || s === "failed" ? "warning" : "neutral");
const ACTIONS: Array<{ action: string; to: CampaignStatus; label: string; variant?: "primary" | "secondary" | "danger" | "ghost" }> = [
  { action: "start", to: "active", label: "Start", variant: "primary" },
  { action: "resume", to: "active", label: "Resume", variant: "primary" },
  { action: "pause", to: "paused", label: "Pause", variant: "secondary" },
  { action: "complete", to: "completed", label: "Mark complete", variant: "ghost" },
  { action: "cancel", to: "cancelled", label: "Cancel campaign", variant: "danger" },
];
const HAND_TYPES = ["social_post", "carousel", "story", "email", "blog", "x_thread", "newsletter", "short_video", "ad"];
const TABS = [["overview", "Overview"], ["topics", "Topics"], ["content", "Content"], ["settings", "Brief & settings"]] as const;
type Tab = (typeof TABS)[number][0];
const fmt = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "—");
const field = "rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60";

export default function CampaignPage() {
  const { workspaceId, brandId, campaignId } = useParams<{ workspaceId: string; brandId: string; campaignId: string }>();
  const router = useRouter();
  const W = `/workspaces/${workspaceId}`;
  const base = `${W}/brands/${brandId}`;
  const bb = `/w/${workspaceId}/b/${brandId}`;
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`${W}/providers`);
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const accounts = useApi<{ data: Array<{ enabled: boolean; status: string; settings?: { demo?: boolean } | null }> }>(`${W}/connected-accounts`);
  const noChannel = !!accounts.data && !accounts.data.data.some((a) => a.enabled && a.status === "active" && !a.settings?.demo);
  const { data, reload, error } = useApi<Campaign>(`${base}/campaigns/${campaignId}`);
  const aiPrice = useAiPrice(workspaceId);
  const itemsRes = useApi<{ data: Item[] }>(`${base}/content?campaignId=${campaignId}&limit=100`);
  const sources = useApi<{ data: Array<{ id: string; title: string; status: string }> }>(`${base}/sources`);
  const ws = useApi<{ role: string }>(W);
  const kit = useApi<{ kit: { audiences?: Array<{ status?: string; value: { name: string; description?: string } }> } }>(`${base}/kit`);
  type RefFile = { id: string; title: string | null; kind: string; status: string; brand_id: string | null; bytes: number | null };
  const images = useApi<{ data: RefFile[] }>(`${W}/media?kind=image&limit=60`);
  const videos = useApi<{ data: RefFile[] }>(`${W}/media?kind=video&limit=60`);
  const canEdit = ["owner", "admin", "editor"].includes(ws.data?.role ?? "");
  const [tab, setTab] = useState<Tab>("overview");
  const [draft, setDraft] = useState<Campaign>();
  const [kpiText, setKpiText] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [rewriting, setRewriting] = useState<string[]>();

  useEffect(() => { if (data) { setDraft(data); setKpiText((data.brief.kpis ?? []).join(", ")); } }, [data]);
  useEffect(() => {
    const ch = supabase().channel(`campaign:${campaignId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "campaign_topics", filter: `campaign_id=eq.${campaignId}` }, () => { void reload(); void itemsRes.reload(); })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${campaignId}` }, () => void reload())
      .subscribe();
    return () => void supabase().removeChannel(ch);
  }, [campaignId, reload]);  // eslint-disable-line react-hooks/exhaustive-deps

  // a draft's own status stays "approved" once it is queued; the queue is what says it is scheduled
  const queued = useApi<{ data: Array<{ content_item_id: string }> }>(`${base}/schedules?status=scheduled`);
  const items = useMemo(() => {
    const waiting = new Set((queued.data?.data ?? []).map((s) => s.content_item_id));
    return new Map((itemsRes.data?.data ?? []).map((i) => [i.id, (i.status === "approved" && waiting.has(i.id) ? { ...i, status: "scheduled" } : i) as ItemLite]));
  }, [itemsRes.data, queued.data]);
  const live = (data?.topics ?? []).filter((t) => t.status !== "dropped");
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of live) { const k = stageOf(t, items); c[k] = (c[k] ?? 0) + 1; }
    return c;
  }, [live, items]);
  const weeks = useMemo(() => {
    const m = new Map<string, Topic[]>();
    for (const t of data?.topics ?? []) { const k = t.planned_for ? mondayOf(t.planned_for) : "unscheduled"; m.set(k, [...(m.get(k) ?? []), t]); }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data?.topics]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); setMsg({ text: ok }); await reload(); await itemsRes.reload(); }
    catch (e) { setMsg({ err: true, text: e instanceof ApiError && e.code === "conflict" ? e.message : (e as Error).message }); }
  };

  if (error) return <LoadFailed what="This campaign" message={error} />;
  if (!data || !draft) return <div className="flex flex-col gap-3"><Skeleton className="h-8 w-1/3" /><Skeleton className="h-32" /><Skeleton className="h-48" /></div>;

  const closed = data.status === "completed" || data.status === "cancelled";
  const dirty = JSON.stringify({ ...draft, topics: [], runner: null }) !== JSON.stringify({ ...data, topics: [], runner: null }) || kpiText !== (data.brief.kpis ?? []).join(", ");
  const total = live.length;
  const drafted = live.filter((t) => t.content_item_id).length;
  const approvedPlus = (counts.approved ?? 0) + (counts.scheduled ?? 0) + (counts.published ?? 0);
  const noDraft = live.filter((t) => !t.content_item_id && ["idea", "approved", "failed", "blocked"].includes(t.status)).length;
  const inReview = counts.review ?? 0;
  const days = data.starts_on && data.ends_on ? Math.max(1, Math.round((Date.parse(data.ends_on) - Date.parse(data.starts_on)) / 86_400_000) + 1) : null;
  const dayNo = data.starts_on && days ? Math.min(days, Math.max(0, Math.round((Date.now() - Date.parse(data.starts_on)) / 86_400_000) + 1)) : null;

  async function saveSettings() {
    const kpis = kpiText.split(",").map((s) => s.trim()).filter(Boolean);
    await run(() => api(`${base}/campaigns/${campaignId}`, { method: "PATCH", body: JSON.stringify({
      revision: data!.revision, name: draft!.name, goal: draft!.goal, startsOn: draft!.starts_on, endsOn: draft!.ends_on, channels: draft!.channels, contentTypes: draft!.content_types,
      frequency: Object.fromEntries(draft!.channels.map((c) => [c, { perWeek: draft!.frequency?.[c]?.perWeek ?? 0 }])), context: draft!.context ?? null,
      referenceSourceIds: draft!.reference_source_ids ?? [], referenceMediaIds: draft!.reference_media_ids ?? [], reviewWindowHours: draft!.review_window_hours, generationSchedule: draft!.generation_schedule, brief: { ...draft!.brief, kpis },
    }) }), "Saved.");
  }
  /** When a topic's post still needs approval, the moment the campaign's review window starts (assuming a 10:00 post). */
  const approveBy = (t: Topic) => {
    if (closed || !data.review_window_hours || !t.planned_for || t.status === "dropped") return null;
    const status = t.content_item_id ? items.get(t.content_item_id)?.status : undefined;
    if (status === "approved" || status === "scheduled" || status === "published") return null;
    return reviewDueAt(postTime(t.planned_for, "10:00"), data.review_window_hours);
  };
  const late = live.filter((t) => { const due = approveBy(t); return due && due <= new Date() && t.planned_for! >= new Date().toISOString().slice(0, 10); }).length;

  // only topics a model can draft are priced; the others say why when tried
  const whyNot = (t: Topic) => { const g = topicGenerationInput(t, {}, "en"); return "unsupported" in g ? g.unsupported : null; };
  const priceOf = (t: Topic) => aiPrice(contentCost(t.content_type as ContentType));
  const undrafted = live.filter((t) => !t.content_item_id && ["idea", "approved", "failed", "blocked"].includes(t.status) && !whyNot(t));

  /** The saved settings, as the starting point of this brand's next campaigns. */
  async function useAsDefaults() {
    const channels = data!.channels.filter((c) => c !== "website");
    await run(() => api(`${base}/campaign-defaults`, { method: "PUT", body: JSON.stringify({
      weeks: Math.min(26, Math.max(1, Math.ceil((days ?? 28) / 7))), channels,
      contentTypes: data!.content_types.length ? data!.content_types : ["social_post"],
      frequency: Object.fromEntries(channels.map((c) => [c, { perWeek: Math.min(14, Math.max(1, data!.frequency?.[c]?.perWeek ?? 1)) }])),
      reviewWindowHours: data!.review_window_hours, generationSchedule: data!.generation_schedule,
    }) }), "New campaigns for this brand now start with these channels, formats, rhythm, length, review window and drafting settings.");
  }

  const setBrief = (k: keyof Campaign["brief"], v: string) => setDraft({ ...draft, brief: { ...draft.brief, [k]: v } });
  const off = !canEdit || closed;

  const blockers: Array<{ icon: React.ReactNode; title: string; body: string; href?: string; cta?: string }> = [];
  if (noDraft) blockers.push({ icon: <Target size={16} />, title: `${noDraft} topic${noDraft > 1 ? "s have" : " has"} no draft`, body: aiOff ? "Write them by hand from the Topics tab; AI drafting needs a configured model." : "Generate or write drafts from the Topics tab.", href: undefined });
  if (aiOff) blockers.push({ icon: <Sparkles size={16} />, title: "AI drafting is not set up", body: "The scheduler can't generate drafts for this campaign until a model is configured.", href: `/w/${workspaceId}/settings/ai`, cta: "See set-up" });
  if (noChannel) blockers.push({ icon: <Plug size={16} />, title: "No social channel is connected", body: "Drafts can be planned, approved and exported; delivery to a network needs a connected channel.", href: `/w/${workspaceId}/settings/channels`, cta: "Channel settings" });
  if (late) blockers.push({ icon: <CalendarRange size={16} />, title: `${late} post${late > 1 ? "s are" : " is"} inside the review window without approval`, body: `This campaign asks for approval ${data.review_window_hours} hours before a post goes out.`, href: `${bb}/review`, cta: "Open review" });
  if (inReview) blockers.push({ icon: <ArrowRight size={16} />, title: `${inReview} draft${inReview > 1 ? "s" : ""} waiting for review`, body: "Reviewers can approve from the Review inbox.", href: `${bb}/review`, cta: "Open review" });

  return (
    <div>
      <PageHeader
        eyebrow={`Campaign · ${fmt(data.starts_on)} – ${fmt(data.ends_on)}${dayNo ? ` · day ${dayNo} of ${days}` : ""}`}
        title={data.name}
        description={data.goal ?? undefined}
        actions={<>
          <Badge tone={data.status === "active" ? "success" : data.status === "paused" ? "warning" : data.status === "cancelled" ? "danger" : "accent"}>{data.status}</Badge>
          {canEdit && ACTIONS.filter((a) => canTransition(data.status, a.to) && !(a.action === "start" && data.status === "paused") && !(a.action === "resume" && data.status !== "paused")).map((a) => (
            <Button key={a.action} variant={a.variant} disabled={(a.action === "start" || a.action === "resume") && aiOff && draft.generation_schedule.mode !== "manual"} title={(a.action === "start" || a.action === "resume") && aiOff && draft.generation_schedule.mode !== "manual" ? "Starting launches the draft scheduler, which needs an AI model. Switch drafting to manual in Brief & settings, or set up a model." : undefined}
              onClick={() => { if (a.action !== "cancel" || confirm("Cancel this campaign? Drafts in progress stop and unused topics are dropped.")) void run(() => api(`${base}/campaigns/${campaignId}/${a.action}`, { method: "POST" }), `Campaign ${a.to}.`); }}>{a.label}</Button>
          ))}
        </>} />

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-[var(--border)]" role="tablist" aria-label="Campaign sections">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("relative whitespace-nowrap px-3 py-2.5 text-sm", tab === k ? "font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
            {label}{k === "topics" && <span className="tabular ml-1.5 text-xs text-[var(--text-subtle)]">{total}</span>}{k === "content" && itemsRes.data && <span className="tabular ml-1.5 text-xs text-[var(--text-subtle)]">{itemsRes.data.data.length}</span>}
          </button>
        ))}
      </div>
      {msg && <p role="status" className={cn("mb-4 rounded-[var(--radius-sm)] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]")}>{msg.text}</p>}

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="min-w-0 lg:col-span-3">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <Metric label="Planned topics" value={total} hint={days ? `over ${days} days` : undefined} />
              <Metric label="With a draft" value={`${drafted}/${total}`} hint={total ? `${Math.round((drafted / total) * 100)}% drafted` : undefined} />
              <Metric label="Approved or later" value={approvedPlus} hint={inReview ? `${inReview} in review` : undefined} />
              <Metric label="Published" value={counts.published ?? 0} hint={noChannel ? "no channel connected" : undefined} />
            </div>
          </Card>

          <Card className="flex min-w-0 flex-col gap-3 lg:col-span-2">
            <h2 className="font-display text-lg font-semibold">Pipeline</h2>
            {total === 0 ? <p className="text-sm text-[var(--text-muted)]">No topics yet. Add topics in the Topics tab, or plan weeks from Strategy.</p> : <Pipeline counts={counts} total={total} />}
            {total > 0 && (() => {
              const next = live.filter((t) => ["planned", "drafting"].includes(stageOf(t, items)) && t.planned_for).sort((a, b) => (a.planned_for ?? "").localeCompare(b.planned_for ?? "")).slice(0, 4);
              return next.length > 0 && (
                <div className="border-t border-[var(--border)] pt-3">
                  <p className="eyebrow mb-2">Next up</p>
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {next.map((t) => (
                      <li key={t.id} className="flex items-center gap-2"><span className="tabular w-14 shrink-0 text-[13px] text-[var(--text-muted)]">{fmt(t.planned_for)}</span><span className="min-w-0 flex-1 truncate">{t.title}</span><span className="text-xs capitalize text-[var(--text-muted)]">{t.channel}</span>
                        <button type="button" className="text-xs font-medium text-[var(--accent)] hover:underline" onClick={() => setTab("topics")}>{t.content_item_id ? "Continue" : "Start"}</button></li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {(counts.attention ?? 0) > 0 && <p className="text-sm text-[var(--danger)]">{counts.attention} topic(s) failed or are blocked. Open Topics to retry.</p>}
          </Card>

          <Card className="flex min-w-0 flex-col gap-3">
            <h2 className="font-display text-lg font-semibold">What needs attention</h2>
            {blockers.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nothing blocking this campaign.</p> : (
              <ul className="flex flex-col gap-3">
                {blockers.map((b) => (
                  <li key={b.title} className="flex gap-2.5 text-sm"><span aria-hidden className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] text-[var(--text-muted)]">{b.icon}</span>
                    <div><p className="font-semibold">{b.title}</p><p className="text-[13px] text-[var(--text-muted)]">{b.body}{b.href && <> <Link href={b.href} className="font-medium text-[var(--accent)] hover:underline">{b.cta}</Link></>}</p></div></li>
                ))}
              </ul>
            )}
          </Card>

          {canEdit && !closed && (
            <div className="min-w-0 lg:col-span-3">
              <ScheduleCampaign workspaceId={workspaceId} brandId={brandId} reviewWindowHours={data.review_window_hours} topics={data.topics}
                items={itemsRes.data?.data ?? []} onScheduled={() => { void reload(); void itemsRes.reload(); void queued.reload(); }} />
            </div>
          )}

          <Card className="min-w-0 lg:col-span-2">
            <div className="mb-3 flex items-center gap-2"><CalendarRange size={18} aria-hidden className="text-[var(--text-muted)]" /><h2 className="font-display text-lg font-semibold">Cadence</h2></div>
            <CadenceGrid channels={data.channels} frequency={data.frequency ?? {}} topics={data.topics} startsOn={data.starts_on} endsOn={data.ends_on} />
          </Card>

          <Card className="flex min-w-0 flex-col gap-3">
            <h2 className="font-display text-lg font-semibold">Brief</h2>
            <dl className="flex flex-col gap-2.5 text-sm">
              {([["Theme", data.brief.theme], ["Key message", data.brief.keyMessage], ["Audience", data.brief.audience], ["Offer", data.brief.offer], ["Call to action", data.brief.cta]] as const).map(([k, v]) => (
                <div key={k}><dt className="eyebrow">{k}</dt><dd className={cn(!v && "text-[var(--text-subtle)]")}>{v || "Not set"}</dd></div>
              ))}
              {(data.brief.kpis ?? []).length > 0 && <div><dt className="eyebrow">KPIs</dt><dd className="mt-1 flex flex-wrap gap-1.5">{data.brief.kpis.map((k) => <Badge key={k}>{k}</Badge>)}</dd></div>}
            </dl>
            <button type="button" onClick={() => setTab("settings")} className="self-start text-sm font-medium text-[var(--accent)] hover:underline">Edit brief</button>
          </Card>
        </div>
      )}

      {tab === "topics" && (
        <div className="flex flex-col gap-4">
          {canEdit && !closed && <ProviderNotice workspaceId={workspaceId} need="ai" what="Generating drafts from topics" />}
          {canEdit && !closed && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {selected.size > 0 && (<>
                <Button variant="secondary" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "approve" }) }).then(() => setSelected(new Set())), "Approved.")}>Approve {selected.size}</Button>
                <Button variant="ghost" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "reset" }) }).then(() => setSelected(new Set())), "Ready to retry.")}>Retry</Button>
                <Button variant="ghost" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "drop" }) }).then(() => setSelected(new Set())), "Dropped.")}>Drop</Button>
              </>)}
              <Button variant="secondary" onClick={() => setAdding((x) => !x)}>{adding ? "Close" : "Add topic"}</Button>
            </div>
          )}
          {adding && <Card><TopicForm channels={data.channels.length ? data.channels : [...CHANNELS]} onSubmit={(t) => run(() => api(`${base}/campaigns/${campaignId}/topics`, { method: "POST", body: JSON.stringify(t) }).then(() => setAdding(false)), "Topic added.")} /></Card>}
          {!closed && undrafted.length > 0 && <p className="text-sm text-[var(--text-muted)]">Drafting the {undrafted.length} topic{undrafted.length === 1 ? "" : "s"} without a draft with AI would use {costLabel(sumEstimates(undrafted.map(priceOf)))}. Writing them by hand uses none.</p>}
          {weeks.length === 0 && <EmptyState title="No topics yet" body="Topics are the individual posts, emails and articles in this campaign. Plan weeks from Strategy or add one here." action={canEdit && !closed ? <Button onClick={() => setAdding(true)}>Add topic</Button> : undefined} />}
          {weeks.map(([week, topics]) => (
            <section key={week} className="flex flex-col gap-2">
              <h3 className="eyebrow">{week === "unscheduled" ? "Unscheduled" : `Week of ${fmt(week)}`}</h3>
              <Card className="divide-y divide-[var(--border)] p-0">
                {topics.map((t) => {
                  const it = t.content_item_id ? items.get(t.content_item_id) : undefined;
                  return editing === t.id ? (
                    <div key={t.id} className="p-4"><TopicForm initial={t} channels={data.channels.length ? data.channels : [...CHANNELS]} onCancel={() => setEditing(undefined)} onSubmit={(v) => run(() => api(`${base}/topics/${t.id}`, { method: "PATCH", body: JSON.stringify(v) }).then(() => setEditing(undefined)), "Saved.")} /></div>
                  ) : (
                    <div key={t.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-3">
                      {canEdit && !closed && <input type="checkbox" className="mt-1 accent-[var(--accent)]" aria-label={`Select ${t.title}`} checked={selected.has(t.id)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(t.id); else n.delete(t.id); return n; })} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{t.title}</span>
                          <Badge tone={topicTone(t.status)}>{t.status.replace("_", " ")}</Badge>
                          {it && <Badge tone={itemTone(it.status)}>draft: {it.status.replace("_", " ")}</Badge>}
                          <span className="text-xs capitalize text-[var(--text-muted)]">{t.channel} · {t.content_type.replace("_", " ")}{t.planned_for ? ` · ${fmt(t.planned_for)}` : ""}</span>
                        </div>
                        {t.angle && <p className="text-sm text-[var(--text-muted)]">{t.angle}</p>}
                        {(() => {
                          const due = approveBy(t);
                          if (!due) return null;
                          return due <= new Date()
                            ? <p className="text-xs text-[var(--warning)]">Not approved, and its {data.review_window_hours}-hour review window has started.</p>
                            : <p className="text-xs text-[var(--text-muted)]">Approve by {due.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</p>;
                        })()}
                        {t.status_note && <p className={cn("text-xs", t.status === "blocked" || t.status === "failed" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{t.status_note}</p>}
                      </div>
                      {canEdit && !closed && (
                        <div className="flex shrink-0 gap-1">
                          {["idea", "approved", "failed", "blocked"].includes(t.status) && <Button variant="ghost" className="h-8 px-2 text-xs" onClick={() => setEditing(t.id)}>Edit</Button>}
                          {t.content_item_id && <Link href={`${bb}/content/${t.content_item_id}`} className="inline-flex h-8 items-center rounded-[var(--radius-sm)] px-2 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-2)]">Open draft</Link>}
                          {!t.content_item_id && ["idea", "approved", "failed", "blocked"].includes(t.status) && HAND_TYPES.includes(t.content_type) && (
                            <Button variant="secondary" className="h-8 px-2 text-xs" onClick={() => run(async () => { const r = await api<{ id: string }>(`${base}/content/draft`, { method: "POST", body: JSON.stringify({ type: t.content_type, channel: t.channel ?? undefined, title: t.title, topicId: t.id }) }); router.push(`${bb}/content/${r.id}`); }, "Draft created.")}>Write by hand</Button>
                          )}
                          {["approved", "done", "failed"].includes(t.status) && (() => {
                            // a finished draft is rewritten block by block, keeping what a person wrote
                            const rewrite = !!t.content_item_id && t.status === "done";
                            const locked = !!it && ["approved", "scheduled", "published", "archived"].includes(it.status);
                            const unsupported = rewrite ? null : whyNot(t);
                            const price = unsupported ? null : aiPrice(contentCost(t.content_type as ContentType, { mode: rewrite ? "regenerate" : "create" }));
                            return (
                              <Button variant="ghost" className="h-8 px-2 text-xs" disabled={aiOff || locked || !!unsupported}
                                title={unsupported ?? (locked ? `The draft is ${it!.status}. Open it if you want to change it.` : aiOff ? "Needs an AI model (Settings → AI)" : `Uses ${costLabel(price!)}`)}
                                onClick={() => run(() => api(rewrite ? `${base}/content/${t.content_item_id}/regenerate` : `${base}/topics/${t.id}/generate`, { method: "POST", idempotencyKey: crypto.randomUUID(), ...(rewrite && { body: "{}" }) }), rewrite ? "Rewriting the draft…" : "Generating a draft…")}>
                                {t.content_item_id ? "Regenerate" : "Generate now"}{price && ` · ${shortCost(price)}`}
                              </Button>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
      )}

      {tab === "content" && (
        <div className="flex flex-col gap-4">
        {canEdit && !closed && !rewriting && (itemsRes.data?.data.length ?? 0) > 0 && (
          <div className="flex justify-end"><Button variant="secondary" onClick={() => setRewriting(itemsRes.data!.data.map((i) => i.id))}>Rewrite campaign drafts…</Button></div>
        )}
        {rewriting && <BulkRewrite workspaceId={workspaceId} brandId={brandId} ids={rewriting} title="Rewrite campaign drafts" onClose={() => { setRewriting(undefined); void itemsRes.reload(); }} />}
        <Card className="p-0">
          {itemsRes.loading ? <div className="flex flex-col gap-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : (itemsRes.data?.data ?? []).length === 0 ? (
            <div className="p-6"><EmptyState title="No drafts yet" body="Drafts made from this campaign's topics show up here with their review status and checklist result." /></div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {(itemsRes.data?.data ?? []).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                  <Link href={`${bb}/content/${i.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{i.title ?? "Untitled"}</Link>
                  <span className="text-xs capitalize text-[var(--text-muted)]">{i.type.replace("_", " ")} · {i.channel ?? "no channel"}</span>
                  <Badge tone={itemTone(items.get(i.id)?.status ?? i.status)}>{(items.get(i.id)?.status ?? i.status).replace("_", " ")}</Badge>
                  {i.current?.validation_report && <Badge tone={i.current.validation_report.passed ? "success" : "warning"}>{i.current.validation_report.passed ? "checklist passed" : "needs fixes"}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        </div>
      )}

      {tab === "settings" && (
        <div className="flex flex-col gap-4">
          <Card className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-display text-lg font-semibold sm:col-span-2">Brief and audience</h2>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">Name<Input disabled={off} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            {([["theme", "Theme"], ["keyMessage", "Key message"]] as const).map(([k, label]) => (
              <label key={k} className="flex flex-col gap-1 text-sm sm:col-span-2">{label}<textarea disabled={off} className={cn(field, "min-h-16 py-2")} value={draft.brief[k]} onChange={(e) => setBrief(k, e.target.value)} /></label>
            ))}
            {([["audience", "Audience"], ["offer", "Offer"], ["cta", "Call to action"]] as const).map(([k, label]) => <label key={k} className="flex flex-col gap-1 text-sm">{label}<Input disabled={off} maxLength={300} value={draft.brief[k]} onChange={(e) => setBrief(k, e.target.value)} /></label>)}
            {!off && !!kit.data?.kit.audiences?.length && (
              <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-2">
                <span className="text-[var(--text-muted)]">Use a Brand Kit audience:</span>
                {kit.data.kit.audiences.filter((a) => a.status !== "rejected").map((a) => (
                  <Button key={a.value.name} variant="secondary" className="h-8 px-3 text-xs" onClick={() => setBrief("audience", [a.value.name, a.value.description].filter(Boolean).join(": ").slice(0, 300))}>{a.value.name}</Button>
                ))}
              </div>
            )}
            <label className="flex flex-col gap-1 text-sm">Goal<Input disabled={off} value={draft.goal ?? ""} onChange={(e) => setDraft({ ...draft, goal: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">KPIs <span className="text-xs text-[var(--text-subtle)]">comma separated; these are targets you track, not measured results</span><Input disabled={off} value={kpiText} onChange={(e) => setKpiText(e.target.value)} /></label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">Extra context for drafts <span className="text-xs text-[var(--text-subtle)]">anything writers (people or AI) should know</span><textarea disabled={off} className={cn(field, "min-h-20 py-2")} value={draft.context ?? ""} maxLength={4000} onChange={(e) => setDraft({ ...draft, context: e.target.value })} /></label>
          </Card>

          <Card className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-display text-lg font-semibold sm:col-span-2">Channels and cadence</h2>
            <label className="flex flex-col gap-1 text-sm">Starts<Input type="date" disabled={off} value={draft.starts_on ?? ""} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value || null })} /></label>
            <label className="flex flex-col gap-1 text-sm">Ends<Input type="date" disabled={off} value={draft.ends_on ?? ""} onChange={(e) => setDraft({ ...draft, ends_on: e.target.value || null })} /></label>
            <div className="flex flex-col gap-2 text-sm sm:col-span-2">Channels
              <div className="flex flex-wrap gap-2">{CHANNELS.filter((c) => c !== "website").map((c) => (
                <label key={c} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--accent)] capitalize", draft.channels.includes(c) ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border)] bg-[var(--surface)]")}>
                  <input type="checkbox" className="sr-only" disabled={off} checked={draft.channels.includes(c)} onChange={(e) => setDraft({ ...draft, channels: e.target.checked ? [...draft.channels, c] : draft.channels.filter((x) => x !== c) })} />{c}</label>
              ))}</div>
            </div>
            {draft.channels.length > 0 && (
              <div className="flex flex-col gap-2 text-sm sm:col-span-2">Posts per week
                <div className="flex flex-wrap gap-3">{draft.channels.map((c) => (
                  <label key={c} className="flex items-center gap-2 capitalize">{c}<Input type="number" min={0} max={50} disabled={off} className="w-20" value={draft.frequency?.[c]?.perWeek ?? 0} onChange={(e) => setDraft({ ...draft, frequency: { ...(draft.frequency ?? {}), [c]: { perWeek: Number(e.target.value) } } })} /></label>
                ))}</div>
              </div>
            )}
          </Card>

          <Card className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-display text-lg font-semibold sm:col-span-2">Knowledge references</h2>
            <p className="text-sm text-[var(--text-muted)] sm:col-span-2">Sources writers should draw on for this campaign. Drafts cite them; nothing else is invented.</p>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {(sources.data?.data ?? []).map((s) => {
                const on = (draft.reference_source_ids ?? []).includes(s.id);
                return (
                  <label key={s.id} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--accent)] text-sm", on ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border)] bg-[var(--surface)]")}>
                    <input type="checkbox" className="sr-only" disabled={off} checked={on} onChange={(e) => setDraft({ ...draft, reference_source_ids: e.target.checked ? [...(draft.reference_source_ids ?? []), s.id] : (draft.reference_source_ids ?? []).filter((x) => x !== s.id) })} />{s.title}</label>
                );
              })}
              {sources.data && sources.data.data.length === 0 && <p className="text-sm text-[var(--text-muted)]">No knowledge sources yet. <Link className="text-[var(--accent)] hover:underline" href={`${bb}/knowledge`}>Add one</Link>.</p>}
            </div>
          </Card>

          <Card className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-display text-lg font-semibold sm:col-span-2">Reference images and video</h2>
            <p className="text-sm text-[var(--text-muted)] sm:col-span-2">Up to 4 files that AI drafting looks at: images (under 5 MB) and one video (under 100 MB), which it sees as a few still frames without the sound. They are not attached to posts.</p>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {[...(images.data?.data ?? []), ...(videos.data?.data ?? [])].filter((a) => canReference(a, brandId)).map((a) => {
                const chosen = draft.reference_media_ids ?? [];
                const on = chosen.includes(a.id);
                const secondVideo = a.kind === "video" && !on && (videos.data?.data ?? []).some((v) => chosen.includes(v.id));
                return (
                  <label key={a.id} className={cn("flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--accent)] text-sm", on ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--border)] bg-[var(--surface)]")}>
                    <input type="checkbox" className="sr-only" disabled={off || secondVideo || (!on && chosen.length >= 4)} checked={on} onChange={(e) => setDraft({ ...draft, reference_media_ids: e.target.checked ? [...chosen, a.id] : chosen.filter((x) => x !== a.id) })} />{a.title ?? "Untitled file"}{a.kind === "video" && " (video)"}</label>
                );
              })}
              {images.data?.data.length === 0 && videos.data?.data.length === 0 && <p className="text-sm text-[var(--text-muted)]">No images or videos in the library yet. <Link className="text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/media`}>Add one</Link>.</p>}
            </div>
          </Card>

          <Card className="grid gap-3 sm:grid-cols-2">
            <h2 className="font-display text-lg font-semibold sm:col-span-2">Drafting and review</h2>
            <label className="flex flex-col gap-1 text-sm">Draft generation
              <select disabled={off} className={cn(field, "h-9")} value={draft.generation_schedule.mode} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, mode: e.target.value as never } })}>
                <option value="scheduled">Before each post&apos;s date</option><option value="immediate">As soon as topics are approved</option><option value="manual">Only when I click Generate</option>
              </select>
              {aiOff && <span className="text-xs text-[var(--text-subtle)]">Automatic drafting needs an AI model; &ldquo;Only when I click&rdquo; and writing by hand work without one.</span>}
            </label>
            <label className="flex flex-col gap-1 text-sm">Days ahead / max per day
              <div className="flex gap-2">
                <Input type="number" min={0} max={30} disabled={off} value={draft.generation_schedule.leadDays} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, leadDays: Number(e.target.value) } })} aria-label="Lead days" />
                <Input type="number" min={1} max={50} disabled={off} value={draft.generation_schedule.maxPerDay} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, maxPerDay: Number(e.target.value) } })} aria-label="Max per day" />
              </div>
            </label>
            <label className="flex flex-col gap-1 text-sm">Review window (hours)<Input type="number" min={0} max={336} disabled={off} value={draft.review_window_hours} onChange={(e) => setDraft({ ...draft, review_window_hours: Number(e.target.value) })} /><span className="text-xs text-[var(--text-subtle)]">How long before a post goes out it should be approved. People who can approve get a notification when that time starts (planned and active campaigns). 0 turns this off.</span></label>
          </Card>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Button variant="secondary" disabled={dirty} title={dirty ? "Save your changes first" : undefined} onClick={useAsDefaults}>Use these settings for new campaigns</Button>
              <span className="text-[var(--text-muted)]">Channels, formats, rhythm, length, review window and drafting.</span>
            </div>
          )}
          {canEdit && !closed && dirty && (
            <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-2)]">
              <span className="mr-auto text-sm">Unsaved changes</span>
              <Button variant="ghost" onClick={() => { setDraft(data); setKpiText((data.brief.kpis ?? []).join(", ")); }}>Discard</Button>
              <Button onClick={saveSettings}>Save</Button>
            </div>
          )}
        </div>
      )}
      {/* referenced to keep stage labels in the bundle for assistive summaries */}
      <span className="sr-only">{STAGES.map((s) => s.label).join(", ")}</span>
    </div>
  );
}

function TopicForm({ initial, channels, onSubmit, onCancel }: { initial?: Partial<Topic>; channels: readonly string[]; onSubmit: (t: Record<string, unknown>) => void; onCancel?: () => void }) {
  const [t, setT] = useState({
    title: initial?.title ?? "", angle: initial?.angle ?? "", channel: initial?.channel ?? channels[0] ?? "instagram", contentType: initial?.content_type ?? "social_post",
    // a topic being edited may have no date; saving it mustn't give it today's
    plannedFor: initial ? initial.planned_for ?? "" : new Date().toISOString().slice(0, 10), cta: initial?.cta ?? "", notes: initial?.notes ?? "",
  });
  // on an edit an emptied box is sent as empty (leaving it out would keep the old words)
  const text = (v: string) => (initial ? v : v || undefined);
  return (
    <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...t, angle: text(t.angle), cta: text(t.cta), notes: text(t.notes), plannedFor: t.plannedFor || undefined }); }}>
      <Input required placeholder="Topic title" value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} aria-label="Title" className="sm:col-span-2" />
      <textarea placeholder="Angle: what the post says and why it matters" className={cn(field, "min-h-16 py-2 sm:col-span-2")} value={t.angle} onChange={(e) => setT({ ...t, angle: e.target.value })} aria-label="Angle" />
      <select className={cn(field, "h-9")} value={t.channel} onChange={(e) => setT({ ...t, channel: e.target.value })} aria-label="Channel">{channels.map((c) => <option key={c}>{c}</option>)}</select>
      <select className={cn(field, "h-9")} value={t.contentType} onChange={(e) => setT({ ...t, contentType: e.target.value })} aria-label="Format">{CONTENT_TYPES.map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}</select>
      <Input type="date" required={!initial || !!initial.planned_for} value={t.plannedFor} onChange={(e) => setT({ ...t, plannedFor: e.target.value })} aria-label="Date" />
      <Input placeholder="CTA (optional)" value={t.cta} onChange={(e) => setT({ ...t, cta: e.target.value })} aria-label="CTA" />
      <div className="flex gap-2 sm:col-span-2"><Button type="submit">Save</Button>{onCancel && <Button variant="ghost" type="button" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}
