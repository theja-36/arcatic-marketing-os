"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarRange, Check, CircleAlert, ExternalLink, Pencil, PenLine, Plug, Plus, Sparkles, Target, Wand2 } from "lucide-react";
import { CHANNELS, CONTENT_TYPES, canTransition, canReference, contentCost, mondayOf, postTime, reviewDueAt, sumEstimates, topicGenerationInput, type CampaignStatus, type ContentType } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Input, Label, Metric, PageHeader, Select, Skeleton, Textarea, buttonClass, cn } from "@arcatic/ui";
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
import { Spot } from "@/components/art/Spots";
import { celebrate } from "@/components/art/Celebrate";
import { confirmAction } from "@/components/shell/Confirm";
import { channelDot, channelLabel } from "@/lib/channels";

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

const topicTone = (s: string) => (s === "done" ? "success" : s === "approved" ? "accent" : s === "failed" || s === "blocked" ? "danger" : s === "in_production" ? "info" : "neutral");
const itemTone = (s: string) => (s === "published" || s === "approved" ? "success" : s === "in_review" ? "accent" : s === "scheduled" ? "info" : s === "changes_requested" ? "warning" : s === "failed" ? "danger" : "neutral");
const campaignTone = (s: string) => (s === "active" ? "success" : s === "paused" ? "warning" : s === "cancelled" ? "danger" : s === "completed" ? "neutral" : "accent");
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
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
/** A dot in the channel's colour and its name. */
const Chan = ({ c }: { c: string | null }) => <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}</span>;
const softMsg = (err?: boolean) => cn("flex items-start gap-2 rounded-[12px] px-3.5 py-2.5 text-sm", err ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_11%,transparent)] text-[var(--success)]");
const pick = (on: boolean) => cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm transition-[background-color,color,box-shadow] duration-[var(--dur)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--ring)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55",
  on ? "bg-[var(--accent-soft)] font-medium text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:text-[var(--text)]");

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
  if (!data || !draft) {
    return (
      <div className="flex flex-col gap-5" aria-busy="true">
        <div className="flex flex-col gap-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-9 w-2/3 max-w-md" /><Skeleton className="h-4 w-80 max-w-full" /></div>
        <Skeleton className="h-10 w-80 max-w-full" />
        <Skeleton className="h-28 rounded-[16px]" />
        <div className="grid gap-5 lg:grid-cols-12"><Skeleton className="h-56 rounded-[16px] lg:col-span-8" /><Skeleton className="h-56 rounded-[16px] lg:col-span-4" /></div>
      </div>
    );
  }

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
          <Badge tone={campaignTone(data.status)}>{sentence(data.status)}</Badge>
          {canEdit && ACTIONS.filter((a) => canTransition(data.status, a.to) && !(a.action === "start" && data.status === "paused") && !(a.action === "resume" && data.status !== "paused")).map((a) => (
            <Button key={a.action} variant={a.variant} disabled={(a.action === "start" || a.action === "resume") && aiOff && draft.generation_schedule.mode !== "manual"} title={(a.action === "start" || a.action === "resume") && aiOff && draft.generation_schedule.mode !== "manual" ? "Starting launches the draft scheduler, which needs an AI model. Switch drafting to manual in Brief & settings, or set up a model." : undefined}
              onClick={async () => {
                if (a.action === "cancel" && !(await confirmAction({ title: "Cancel this campaign?", body: "Drafts in progress stop and unused topics are dropped.", confirm: "Cancel campaign", cancel: "Keep it", tone: "danger" }))) return;
                void run(async () => { await api(`${base}/campaigns/${campaignId}/${a.action}`, { method: "POST" }); if (a.action === "start" || a.action === "resume") celebrate(); }, `Campaign ${a.to}.`);
              }}>{a.label}</Button>
          ))}
        </>} />

      <div className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-[var(--border)] px-1" role="tablist" aria-label="Campaign sections">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("relative inline-flex h-11 items-center whitespace-nowrap px-3 text-sm font-medium transition-colors duration-[var(--dur)]",
              tab === k ? "text-[var(--text)] after:absolute after:inset-x-3 after:bottom-[-1px] after:h-[2px] after:rounded-full after:bg-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
            {label}
            {k === "topics" && <span className="tabular ml-1.5 rounded-full bg-[var(--surface-2)] px-1.5 text-xs text-[var(--text-muted)]">{total}</span>}
            {k === "content" && itemsRes.data && <span className="tabular ml-1.5 rounded-full bg-[var(--surface-2)] px-1.5 text-xs text-[var(--text-muted)]">{itemsRes.data.data.length}</span>}
          </button>
        ))}
      </div>
      {msg && <p role="status" className={cn(softMsg(msg.err), "mb-5")}>{msg.err ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}</p>}

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="min-w-0 lg:col-span-12">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <Metric label="Planned topics" value={total} hint={days ? `over ${days} days` : undefined} />
              <Metric label="With a draft" value={`${drafted}/${total}`} hint={total ? `${Math.round((drafted / total) * 100)}% drafted` : undefined} />
              <Metric label="Approved or later" value={approvedPlus} hint={inReview ? `${inReview} in review` : undefined} />
              <Metric label="Published" value={counts.published ?? 0} hint={noChannel ? "no channel connected" : undefined} />
            </div>
          </Card>

          <Card className="flex min-w-0 flex-col gap-4 lg:col-span-8">
            <CardHeader className="mb-0" title="Pipeline" description={total ? `Where each of the ${total} topic${total === 1 ? "" : "s"} stands, from planned to published` : undefined} />
            {total === 0 ? (
              <EmptyState compact art={<Spot name="kites" />} title="No topics yet" body="Add topics in the Topics tab, or plan weeks from Strategy."
                action={canEdit && !closed ? <Button variant="secondary" size="sm" onClick={() => { setTab("topics"); setAdding(true); }}><Plus size={14} aria-hidden />Add topic</Button> : undefined} />
            ) : <Pipeline counts={counts} total={total} />}
            {total > 0 && (() => {
              const next = live.filter((t) => ["planned", "drafting"].includes(stageOf(t, items)) && t.planned_for).sort((a, b) => (a.planned_for ?? "").localeCompare(b.planned_for ?? "")).slice(0, 4);
              return next.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4">
                  <h3 className="mb-2 text-[13px] font-medium text-[var(--text-subtle)]">Next up</h3>
                  <ul className="flex flex-col gap-1">
                    {next.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-sm transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                        <span className="tabular w-14 shrink-0 text-[13px] text-[var(--text-muted)]">{fmt(t.planned_for)}</span>
                        <span className="min-w-0 flex-1 truncate">{t.title}</span>
                        <span className="hidden text-[13px] text-[var(--text-muted)] sm:inline-flex"><Chan c={t.channel} /></span>
                        <button type="button" className="inline-flex min-h-6 items-center text-[13px] font-medium text-[var(--accent-ink)] hover:underline" onClick={() => setTab("topics")}>{t.content_item_id ? "Continue" : "Start"}</button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {(counts.attention ?? 0) > 0 && <p className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />{counts.attention} topic(s) failed or are blocked. Open Topics to retry.</p>}
          </Card>

          <Card className="flex min-w-0 flex-col lg:col-span-4">
            <CardHeader title="What needs attention" />
            {blockers.length === 0 ? (
              <p className="flex items-center gap-2.5 rounded-[12px] bg-[var(--bg)] p-3 text-sm text-[var(--text-muted)]">
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--success)_13%,transparent)] text-[var(--success)]"><Check size={16} /></span>
                Nothing blocking this campaign.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {blockers.map((b, i) => (
                  <li key={b.title} className={cn("flex gap-3 rounded-[12px] bg-[var(--bg)] p-3 text-sm", i < 6 && "rise")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[var(--surface-3)] text-[var(--text-muted)]">{b.icon}</span>
                    <div className="min-w-0"><p className="font-medium">{b.title}</p><p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{b.body}{b.href && <> <Link href={b.href} className="font-medium text-[var(--accent-ink)] hover:underline">{b.cta}</Link></>}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canEdit && !closed && (
            <div className="min-w-0 lg:col-span-12">
              <ScheduleCampaign workspaceId={workspaceId} brandId={brandId} reviewWindowHours={data.review_window_hours} topics={data.topics}
                items={itemsRes.data?.data ?? []} onScheduled={() => { void reload(); void itemsRes.reload(); void queued.reload(); }} />
            </div>
          )}

          <Card className="min-w-0 lg:col-span-7">
            <CardHeader title="Cadence" description="Topics planned each week against each channel's target" />
            <CadenceGrid channels={data.channels} frequency={data.frequency ?? {}} topics={data.topics} startsOn={data.starts_on} endsOn={data.ends_on} />
          </Card>

          <Card className="flex min-w-0 flex-col lg:col-span-5">
            <CardHeader title="Brief" action={<button type="button" onClick={() => setTab("settings")} className="inline-flex min-h-6 items-center gap-1 font-medium text-[var(--accent-ink)] hover:underline"><Pencil size={13} aria-hidden />Edit brief</button>} />
            <dl className="flex flex-col gap-3 text-sm">
              {([["Theme", data.brief.theme], ["Key message", data.brief.keyMessage], ["Audience", data.brief.audience], ["Offer", data.brief.offer], ["Call to action", data.brief.cta]] as const).map(([k, v]) => (
                <div key={k}><dt className="text-[13px] text-[var(--text-subtle)]">{k}</dt><dd className={cn("mt-0.5 leading-relaxed", !v && "text-[var(--text-subtle)]")}>{v || "Not set"}</dd></div>
              ))}
              {(data.brief.kpis ?? []).length > 0 && <div><dt className="text-[13px] text-[var(--text-subtle)]">KPIs</dt><dd className="mt-1.5 flex flex-wrap gap-1.5">{data.brief.kpis.map((k) => <Badge key={k}>{k}</Badge>)}</dd></div>}
            </dl>
          </Card>
        </div>
      )}

      {tab === "topics" && (
        <div className="flex flex-col gap-5">
          {canEdit && !closed && <ProviderNotice workspaceId={workspaceId} need="ai" what="Generating drafts from topics" />}
          {canEdit && !closed && (
            <div className="flex flex-wrap items-center gap-2">
              {selected.size > 0 && (<>
                <span className="tabular mr-1 text-sm text-[var(--text-muted)]">{selected.size} selected</span>
                <Button variant="secondary" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "approve" }) }).then(() => setSelected(new Set())), "Approved.")}>Approve {selected.size}</Button>
                <Button variant="ghost" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "reset" }) }).then(() => setSelected(new Set())), "Ready to retry.")}>Retry</Button>
                <Button variant="ghost" onClick={() => run(() => api(`${base}/campaigns/${campaignId}/topics/bulk`, { method: "POST", body: JSON.stringify({ ids: [...selected], action: "drop" }) }).then(() => setSelected(new Set())), "Dropped.")}>Drop</Button>
              </>)}
              <Button variant={adding ? "ghost" : "secondary"} className="ml-auto" onClick={() => setAdding((x) => !x)}>{!adding && <Plus size={16} aria-hidden />}{adding ? "Close" : "Add topic"}</Button>
            </div>
          )}
          {adding && <Card className="pop"><CardHeader title="New topic" description="One post, email or article in this campaign" /><TopicForm channels={data.channels.length ? data.channels : [...CHANNELS]} onSubmit={(t) => run(() => api(`${base}/campaigns/${campaignId}/topics`, { method: "POST", body: JSON.stringify(t) }).then(() => setAdding(false)), "Topic added.")} /></Card>}
          {!closed && undrafted.length > 0 && <p className="text-sm text-[var(--text-muted)]">Drafting the {undrafted.length} topic{undrafted.length === 1 ? "" : "s"} without a draft with AI would use {costLabel(sumEstimates(undrafted.map(priceOf)))}. Writing them by hand uses none.</p>}
          {weeks.length === 0 && <EmptyState art={<Spot name="kites" />} title="No topics yet" body="Topics are the individual posts, emails and articles in this campaign. Plan weeks from Strategy or add one here." action={canEdit && !closed ? <Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden />Add topic</Button> : undefined} />}
          {weeks.map(([week, topics]) => (
            <section key={week} className="flex flex-col gap-2">
              <h3 className="flex items-baseline gap-2 font-display text-[15px] font-medium">{week === "unscheduled" ? "Unscheduled" : `Week of ${fmt(week)}`}<span className="tabular font-sans text-[13px] font-normal text-[var(--text-subtle)]">{topics.length} topic{topics.length === 1 ? "" : "s"}</span></h3>
              <Card className="divide-y divide-[var(--border)] p-0">
                {topics.map((t) => {
                  const it = t.content_item_id ? items.get(t.content_item_id) : undefined;
                  return editing === t.id ? (
                    <div key={t.id} className="bg-[var(--bg)] p-4 first:rounded-t-[16px] last:rounded-b-[16px] sm:p-5"><TopicForm initial={t} channels={data.channels.length ? data.channels : [...CHANNELS]} onCancel={() => setEditing(undefined)} onSubmit={(v) => run(() => api(`${base}/topics/${t.id}`, { method: "PATCH", body: JSON.stringify(v) }).then(() => setEditing(undefined)), "Saved.")} /></div>
                  ) : (
                    <div key={t.id} className={cn("flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:gap-3", selected.has(t.id) && "bg-[var(--accent-soft)]", t.status === "dropped" && "opacity-60")}>
                      {canEdit && !closed && <input type="checkbox" className="mt-1" aria-label={`Select ${t.title}`} checked={selected.has(t.id)} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(t.id); else n.delete(t.id); return n; })} />}
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{t.title}</span>
                          <Badge tone={topicTone(t.status)}>{t.status.replace("_", " ")}</Badge>
                          {it && <Badge tone={itemTone(it.status)}>draft: {it.status.replace("_", " ")}</Badge>}
                        </div>
                        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--text-muted)]"><Chan c={t.channel} /><span aria-hidden>·</span>{t.content_type.replace("_", " ")}{t.planned_for && <><span aria-hidden>·</span><span className="tabular">{fmt(t.planned_for)}</span></>}</p>
                        {t.angle && <p className="text-sm text-[var(--text-muted)]">{t.angle}</p>}
                        {(() => {
                          const due = approveBy(t);
                          if (!due) return null;
                          return due <= new Date()
                            ? <p className="text-[13px] text-[var(--warning)]">Not approved, and its {data.review_window_hours}-hour review window has started.</p>
                            : <p className="text-[13px] text-[var(--text-subtle)]">Approve by {due.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</p>;
                        })()}
                        {t.status_note && <p className={cn("text-[13px]", t.status === "blocked" || t.status === "failed" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{t.status_note}</p>}
                      </div>
                      {canEdit && !closed && (
                        <div className="flex shrink-0 flex-wrap gap-1">
                          {["idea", "approved", "failed", "blocked"].includes(t.status) && <Button variant="ghost" size="sm" onClick={() => setEditing(t.id)}>Edit</Button>}
                          {t.content_item_id && <Link href={`${bb}/content/${t.content_item_id}`} className={cn(buttonClass("ghost", "sm"), "text-[var(--accent-ink)] hover:text-[var(--accent-ink)]")}><ExternalLink size={14} aria-hidden />Open draft</Link>}
                          {!t.content_item_id && ["idea", "approved", "failed", "blocked"].includes(t.status) && HAND_TYPES.includes(t.content_type) && (
                            <Button variant="secondary" size="sm" onClick={() => run(async () => { const r = await api<{ id: string }>(`${base}/content/draft`, { method: "POST", body: JSON.stringify({ type: t.content_type, channel: t.channel ?? undefined, title: t.title, topicId: t.id }) }); router.push(`${bb}/content/${r.id}`); }, "Draft created.")}><PenLine size={14} aria-hidden />Write by hand</Button>
                          )}
                          {["approved", "done", "failed"].includes(t.status) && (() => {
                            // a finished draft is rewritten block by block, keeping what a person wrote
                            const rewrite = !!t.content_item_id && t.status === "done";
                            const locked = !!it && ["approved", "scheduled", "published", "archived"].includes(it.status);
                            const unsupported = rewrite ? null : whyNot(t);
                            const price = unsupported ? null : aiPrice(contentCost(t.content_type as ContentType, { mode: rewrite ? "regenerate" : "create" }));
                            return (
                              <Button variant="soft" size="sm" disabled={aiOff || locked || !!unsupported}
                                title={unsupported ?? (locked ? `The draft is ${it!.status}. Open it if you want to change it.` : aiOff ? "Needs an AI model (Settings → AI)" : `Uses ${costLabel(price!)}`)}
                                onClick={() => run(() => api(rewrite ? `${base}/content/${t.content_item_id}/regenerate` : `${base}/topics/${t.id}/generate`, { method: "POST", idempotencyKey: crypto.randomUUID(), ...(rewrite && { body: "{}" }) }), rewrite ? "Rewriting the draft…" : "Generating a draft…")}>
                                <Wand2 size={14} aria-hidden />{t.content_item_id ? "Regenerate" : "Generate now"}{price && ` · ${shortCost(price)}`}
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
          <div className="flex justify-end"><Button variant="secondary" onClick={() => setRewriting(itemsRes.data!.data.map((i) => i.id))}><Wand2 size={16} aria-hidden />Rewrite campaign drafts…</Button></div>
        )}
        {rewriting && <BulkRewrite workspaceId={workspaceId} brandId={brandId} ids={rewriting} title="Rewrite campaign drafts" onClose={() => { setRewriting(undefined); void itemsRes.reload(); }} />}
        {itemsRes.loading ? <Card className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></Card> : (itemsRes.data?.data ?? []).length === 0 ? (
          <EmptyState art={<Spot name="notebook" />} title="No drafts yet" body="Drafts made from this campaign's topics show up here with their review status and checklist result."
            action={total > 0 ? <Button variant="secondary" onClick={() => setTab("topics")}>Open topics</Button> : undefined} />
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-[var(--border)]">
              {(itemsRes.data?.data ?? []).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3.5">
                  <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                    <Link href={`${bb}/content/${i.id}`} className="truncate font-medium hover:underline">{i.title ?? "Untitled"}</Link>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--text-muted)]">{i.type.replace("_", " ")}<span aria-hidden>·</span>{i.channel ? <Chan c={i.channel} /> : "no channel"}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={itemTone(items.get(i.id)?.status ?? i.status)}>{(items.get(i.id)?.status ?? i.status).replace("_", " ")}</Badge>
                    {i.current?.validation_report && <Badge tone={i.current.validation_report.passed ? "success" : "warning"}>{i.current.validation_report.passed ? "checklist passed" : "needs fixes"}</Badge>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
        </div>
      )}

      {tab === "settings" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-7">
            <CardHeader className="mb-0 sm:col-span-2" title="Brief and audience" description="What every draft in this campaign works from" />
            <label className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">Name<Input disabled={off} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            {([["theme", "Theme"], ["keyMessage", "Key message"]] as const).map(([k, label]) => (
              <label key={k} className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">{label}<Textarea disabled={off} className="min-h-20 font-normal" value={draft.brief[k]} onChange={(e) => setBrief(k, e.target.value)} /></label>
            ))}
            {([["audience", "Audience"], ["offer", "Offer"], ["cta", "Call to action"]] as const).map(([k, label]) => <label key={k} className="flex flex-col gap-1.5 text-[13px] font-medium">{label}<Input disabled={off} maxLength={300} value={draft.brief[k]} onChange={(e) => setBrief(k, e.target.value)} /></label>)}
            {!off && !!kit.data?.kit.audiences?.length && (
              <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-2">
                <span className="text-[13px] text-[var(--text-muted)]">Use a Brand Kit audience:</span>
                {kit.data.kit.audiences.filter((a) => a.status !== "rejected").map((a) => (
                  <Button key={a.value.name} variant="soft" size="sm" onClick={() => setBrief("audience", [a.value.name, a.value.description].filter(Boolean).join(": ").slice(0, 300))}>{a.value.name}</Button>
                ))}
              </div>
            )}
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Goal<Input disabled={off} value={draft.goal ?? ""} onChange={(e) => setDraft({ ...draft, goal: e.target.value })} /></label>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">KPIs <span className="font-normal text-[var(--text-subtle)]">comma separated; these are targets you track, not measured results</span><Input disabled={off} value={kpiText} onChange={(e) => setKpiText(e.target.value)} /></label>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">Extra context for drafts <span className="font-normal text-[var(--text-subtle)]">anything writers (people or AI) should know</span><Textarea disabled={off} className="min-h-24 font-normal" value={draft.context ?? ""} maxLength={4000} onChange={(e) => setDraft({ ...draft, context: e.target.value })} /></label>
          </Card>

          <Card className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-5">
            <CardHeader className="mb-0 sm:col-span-2" title="Channels and cadence" />
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Starts<Input type="date" disabled={off} value={draft.starts_on ?? ""} onChange={(e) => setDraft({ ...draft, starts_on: e.target.value || null })} /></label>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Ends<Input type="date" disabled={off} value={draft.ends_on ?? ""} onChange={(e) => setDraft({ ...draft, ends_on: e.target.value || null })} /></label>
            <div className="flex flex-col gap-2 sm:col-span-2"><span className="text-[13px] font-medium">Channels</span>
              <div className="flex flex-wrap gap-2">{CHANNELS.filter((c) => c !== "website").map((c) => (
                <label key={c} className={pick(draft.channels.includes(c))}>
                  <input type="checkbox" className="sr-only" disabled={off} checked={draft.channels.includes(c)} onChange={(e) => setDraft({ ...draft, channels: e.target.checked ? [...draft.channels, c] : draft.channels.filter((x) => x !== c) })} />
                  <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelLabel(c)}</label>
              ))}</div>
            </div>
            {draft.channels.length > 0 && (
              <div className="flex flex-col gap-2 sm:col-span-2"><span className="text-[13px] font-medium">Posts per week</span>
                <ul className="flex flex-col divide-y divide-[var(--border)] rounded-[12px] bg-[var(--bg)] px-3">{draft.channels.map((c) => (
                  <li key={c}><label className="flex items-center justify-between gap-3 py-2 text-sm"><Chan c={c} /><Input type="number" min={0} max={50} disabled={off} className="tabular w-20" value={draft.frequency?.[c]?.perWeek ?? 0} onChange={(e) => setDraft({ ...draft, frequency: { ...(draft.frequency ?? {}), [c]: { perWeek: Number(e.target.value) } } })} /></label></li>
                ))}</ul>
              </div>
            )}
          </Card>

          <Card className="grid content-start gap-3 lg:col-span-6">
            <CardHeader className="mb-0" title="Knowledge references" description="Sources writers should draw on for this campaign. Drafts cite them; nothing else is invented." />
            <div className="flex flex-wrap gap-2">
              {(sources.data?.data ?? []).map((s) => {
                const on = (draft.reference_source_ids ?? []).includes(s.id);
                return (
                  <label key={s.id} className={pick(on)}>
                    <input type="checkbox" className="sr-only" disabled={off} checked={on} onChange={(e) => setDraft({ ...draft, reference_source_ids: e.target.checked ? [...(draft.reference_source_ids ?? []), s.id] : (draft.reference_source_ids ?? []).filter((x) => x !== s.id) })} />{on && <Check size={14} aria-hidden />}{s.title}</label>
                );
              })}
              {sources.data && sources.data.data.length === 0 && <p className="text-sm text-[var(--text-muted)]">No knowledge sources yet. <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`${bb}/knowledge`}>Add one</Link>.</p>}
            </div>
          </Card>

          <Card className="grid content-start gap-3 lg:col-span-6">
            <CardHeader className="mb-0" title="Reference images and video" description="Up to 4 files that AI drafting looks at: images (under 5 MB) and one video (under 100 MB), which it sees as a few still frames without the sound. They are not attached to posts." />
            <div className="flex flex-wrap gap-2">
              {[...(images.data?.data ?? []), ...(videos.data?.data ?? [])].filter((a) => canReference(a, brandId)).map((a) => {
                const chosen = draft.reference_media_ids ?? [];
                const on = chosen.includes(a.id);
                const secondVideo = a.kind === "video" && !on && (videos.data?.data ?? []).some((v) => chosen.includes(v.id));
                return (
                  <label key={a.id} className={pick(on)}>
                    <input type="checkbox" className="sr-only" disabled={off || secondVideo || (!on && chosen.length >= 4)} checked={on} onChange={(e) => setDraft({ ...draft, reference_media_ids: e.target.checked ? [...chosen, a.id] : chosen.filter((x) => x !== a.id) })} />{on && <Check size={14} aria-hidden />}{a.title ?? "Untitled file"}{a.kind === "video" && " (video)"}</label>
                );
              })}
              {images.data?.data.length === 0 && videos.data?.data.length === 0 && <p className="text-sm text-[var(--text-muted)]">No images or videos in the library yet. <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/media`}>Add one</Link>.</p>}
            </div>
          </Card>

          <Card className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-12 lg:grid-cols-3">
            <CardHeader className="mb-0 sm:col-span-2 lg:col-span-3" title="Drafting and review" description="When drafts are written and how long before a post it should be approved" />
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Draft generation
              <Select disabled={off} className="font-normal" value={draft.generation_schedule.mode} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, mode: e.target.value as never } })}>
                <option value="scheduled">Before each post&apos;s date</option><option value="immediate">As soon as topics are approved</option><option value="manual">Only when I click Generate</option>
              </Select>
              {aiOff && <span className="font-normal text-[var(--text-subtle)]">Automatic drafting needs an AI model; &ldquo;Only when I click&rdquo; and writing by hand work without one.</span>}
            </label>
            <div className="flex flex-col gap-1.5 text-[13px] font-medium"><Label className="mb-0">Days ahead / max per day</Label>
              <div className="flex gap-2">
                <Input type="number" min={0} max={30} disabled={off} className="tabular" value={draft.generation_schedule.leadDays} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, leadDays: Number(e.target.value) } })} aria-label="Lead days" />
                <Input type="number" min={1} max={50} disabled={off} className="tabular" value={draft.generation_schedule.maxPerDay} onChange={(e) => setDraft({ ...draft, generation_schedule: { ...draft.generation_schedule, maxPerDay: Number(e.target.value) } })} aria-label="Max per day" />
              </div>
            </div>
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Review window (hours)<Input type="number" min={0} max={336} disabled={off} className="tabular" value={draft.review_window_hours} onChange={(e) => setDraft({ ...draft, review_window_hours: Number(e.target.value) })} /><span className="font-normal text-[var(--text-subtle)]">How long before a post goes out it should be approved. People who can approve get a notification when that time starts (planned and active campaigns). 0 turns this off.</span></label>
          </Card>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-3 text-sm lg:col-span-12">
              <Button variant="secondary" disabled={dirty} title={dirty ? "Save your changes first" : undefined} onClick={useAsDefaults}>Use these settings for new campaigns</Button>
              <span className="text-[13px] text-[var(--text-muted)]">Channels, formats, rhythm, length, review window and drafting.</span>
            </div>
          )}
          {canEdit && !closed && dirty && (
            <div className="pop sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 rounded-[16px] bg-[var(--surface)] p-3 pl-4 shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-3)] lg:col-span-12">
              <span className="mr-auto inline-flex items-center gap-2 text-sm font-medium"><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--accent)]" />Unsaved changes</span>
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
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...t, angle: text(t.angle), cta: text(t.cta), notes: text(t.notes), plannedFor: t.plannedFor || undefined }); }}>
      <Input required placeholder="Topic title" value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} aria-label="Title" className="sm:col-span-2" />
      <Textarea placeholder="Angle: what the post says and why it matters" className="min-h-20 sm:col-span-2" value={t.angle} onChange={(e) => setT({ ...t, angle: e.target.value })} aria-label="Angle" />
      <Select value={t.channel} onChange={(e) => setT({ ...t, channel: e.target.value })} aria-label="Channel">{channels.map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}</Select>
      <Select value={t.contentType} onChange={(e) => setT({ ...t, contentType: e.target.value })} aria-label="Format">{CONTENT_TYPES.map((c) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}</Select>
      <Input type="date" required={!initial || !!initial.planned_for} value={t.plannedFor} onChange={(e) => setT({ ...t, plannedFor: e.target.value })} aria-label="Date" />
      <Input placeholder="CTA (optional)" value={t.cta} onChange={(e) => setT({ ...t, cta: e.target.value })} aria-label="CTA" />
      <div className="flex gap-2 pt-1 sm:col-span-2"><Button type="submit">Save</Button>{onCancel && <Button variant="ghost" type="button" onClick={onCancel}>Cancel</Button>}</div>
    </form>
  );
}
