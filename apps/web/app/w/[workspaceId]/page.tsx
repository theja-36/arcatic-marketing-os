"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, CircleAlert, ClipboardCheck, Plug, Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Metric, PageHeader, ProgressBar, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type Brand = { id: string; name: string; kit_completeness?: number | null };
type Approval = { id: string; created_at: string; item: { id: string; title: string | null; type: string; channel: string | null } };
type Entry = { key: string; date: string; kind: string; state: string; title: string; channel: string | null; contentItemId?: string };
type Campaign = { id: string; name: string; status: string; starts_on: string | null; ends_on: string | null; topicCounts?: Record<string, number> };
type Account = { id: string; display_name: string | null; channel: string | null; status: string; enabled: boolean; settings?: { demo?: boolean } | null };
type Provider = { key: string; label: string; status: string };
type Overview = { social: { current: { posts: number; seen: number; interactions: number; engagementRate: number | null }; previous: { seen: number } } };
type Plan = { topics: Array<{ id: string; status: string; content_item_id: string | null }> };

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const nf = new Intl.NumberFormat();
const pct = (a: number | null) => (a == null ? "—" : `${(a * 100).toFixed(1)}%`);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("flex min-w-0 flex-col gap-3 p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}
const More = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex min-h-6 items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline">{children}<ArrowRight size={14} aria-hidden /></Link>
);
const Rows = () => <div className="flex flex-col gap-2"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>;

export default function Home() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const W = `/workspaces/${workspaceId}`;
  const ws = useApi<{ name: string; role: string; settings?: { demo?: boolean } | null }>(W);
  const brands = useApi<{ data: Brand[] }>(`${W}/brands`);
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => { try { setStored(localStorage.getItem(`arcatic:brand:${workspaceId}`)); } catch { /* ignore */ } }, [workspaceId]);
  const list = brands.data?.data ?? [];
  const brand = list.find((b) => b.id === stored) ?? list[0];
  const B = brand ? `${W}/brands/${brand.id}` : null;
  const base = `/w/${workspaceId}`;
  const bb = brand ? `${base}/b/${brand.id}` : base;

  // date-only window, computed once: a changing timestamp would re-trigger every query on each render
  const { from, to } = useMemo(() => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return { from: d.toISOString(), to: new Date(d.getTime() + 14 * 86_400_000).toISOString() }; }, []);
  // date/greeting are locale- and clock-dependent: render them after mount to avoid a server/client hydration mismatch
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const approvals = useApi<{ data: Approval[] }>(B && `${B}/approvals`);
  const cal = useApi<{ entries: Entry[]; unscheduled: Entry[] }>(B && `${B}/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  const camps = useApi<{ data: Campaign[] }>(B && `${B}/campaigns`);
  const plan = useApi<Plan>(B && `${B}/plan?from=${from.slice(0, 10)}&to=${to.slice(0, 10)}`);
  const accounts = useApi<{ data: Account[] }>(`${W}/connected-accounts`);
  const providers = useApi<{ data: Provider[] }>(`${W}/providers`);
  const overview = useApi<Overview>(B && `${B}/analytics/overview?period=30d`);
  const credits = useApi<{ available: number; held: number }>(`${W}/credits`);
  const [testing, setTesting] = useState(false);

  const demo = !!ws.data?.settings?.demo;
  const pending = approvals.data?.data ?? [];
  const upcoming = (cal.data?.entries ?? []).filter((e) => e.date.slice(0, 10) >= from.slice(0, 10)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 7);
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const realAccounts = (accounts.data?.data ?? []).filter((a) => !a.settings?.demo && a.enabled && a.status === "active");
  const noDraft = (plan.data?.topics ?? []).filter((t) => !t.content_item_id && ["idea", "approved"].includes(t.status)).length;
  const changes = (cal.data?.entries ?? []).filter((e) => e.state === "changes_requested").length;

  const actions: Array<{ icon: React.ReactNode; tone: "accent" | "warning" | "neutral"; title: string; body: string; href: string; cta: string }> = [];
  if (pending.length) actions.push({ icon: <ClipboardCheck size={18} />, tone: "accent", title: `${pending.length} draft${pending.length > 1 ? "s" : ""} waiting for review`, body: "Approve or send back with a comment so the schedule can move.", href: `${bb}/review`, cta: "Open review" });
  if (changes) actions.push({ icon: <TriangleAlert size={18} />, tone: "warning", title: `${changes} draft${changes > 1 ? "s need" : " needs"} changes`, body: "A reviewer asked for edits before this can be approved.", href: `${bb}/content`, cta: "Open content" });
  if (noDraft) actions.push({ icon: <Wand2 size={18} />, tone: "neutral", title: `${noDraft} planned topic${noDraft > 1 ? "s have" : " has"} no draft yet`, body: aiOff ? "Write them by hand in Studio, or connect an AI model to generate drafts." : "Generate drafts from the plan or write them yourself.", href: `${bb}/planner`, cta: "Open planner" });
  if (aiOff) actions.push({ icon: <Sparkles size={18} />, tone: "neutral", title: "AI generation is not set up", body: "Drafting, strategy and website analysis stay off until an AI model is configured. Nothing is faked in the meantime.", href: `${base}/settings/integrations`, cta: "See set-up" });
  if (accounts.data && !realAccounts.length) actions.push({ icon: <Plug size={18} />, tone: "neutral", title: "No social channel is connected", body: "Scheduling and validation work internally; delivery to a network needs a connected channel.", href: `${base}/settings/channels`, cta: "Channel settings" });
  if (brand?.kit_completeness != null && brand.kit_completeness < 100) actions.push({ icon: <CircleAlert size={18} />, tone: "neutral", title: `Brand Kit is ${brand.kit_completeness}% complete`, body: "A fuller kit makes every draft sound more like you.", href: `${bb}/kit`, cta: "Open Brand Kit" });

  const cur = overview.data?.social.current;
  const prevSeen = overview.data?.social.previous.seen ?? 0;
  const delta = cur && prevSeen > 0 ? Math.round(((cur.seen - prevSeen) / prevSeen) * 100) : null;

  return (
    <div>
      <PageHeader
        eyebrow={now ? new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now) : undefined}
        title={now ? greeting() : "Welcome back"}
        description={brand ? <>Here is where <strong className="font-semibold text-[var(--text)]">{brand.name}</strong> stands today.</> : "Add a brand to get started."}
        actions={brand && <><Link href={`${bb}/calendar`}><Button variant="secondary"><CalendarClock size={16} aria-hidden /> Calendar</Button></Link><Link href={`${bb}/create`}><Button><Wand2 size={16} aria-hidden /> Create content</Button></Link></>}
      />

      {brands.data && !brand && (
        <EmptyState title="Add your first brand" body="A brand holds its voice, visuals, knowledge and campaigns. Start with its website or answer a few questions." action={<Link href={`${base}/brands`}><Button>Add brand</Button></Link>} />
      )}

      {brand && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Panel title="Next best actions" className="lg:col-span-2" action={actions.length ? <Badge tone="accent">{actions.length}</Badge> : undefined}>
            {approvals.loading && cal.loading ? <Rows /> : actions.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-[var(--text-muted)]"><CheckCircle2 size={18} className="text-[var(--success)]" aria-hidden /> You&apos;re all caught up.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {actions.slice(0, 5).map((a) => (
                  <li key={a.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", a.tone === "accent" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : a.tone === "warning" ? "bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]" : "bg-[var(--surface-2)] text-[var(--text-muted)]")}>{a.icon}</span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{a.title}</p><p className="text-[13px] text-[var(--text-muted)]">{a.body}</p></div>
                    <Link href={a.href} className="shrink-0 pt-1 text-sm font-medium text-[var(--accent)] hover:underline">{a.cta}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Needs your review" action={<More href={`${bb}/review`}>Review</More>}>
            {approvals.loading ? <Rows /> : pending.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nothing waiting. Drafts submitted for approval show up here.</p> : (
              <ul className="flex flex-col gap-2">
                {pending.slice(0, 4).map((a) => (
                  <li key={a.id}><Link href={`${bb}/review`} className="block rounded-[var(--radius-sm)] border border-[var(--border)] p-3 transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]">
                    <p className="truncate text-sm font-medium">{a.item.title ?? "Untitled"}</p>
                    <p className="mt-0.5 text-xs capitalize text-[var(--text-muted)]">{a.item.type.replace("_", " ")} · {a.item.channel ?? "no channel"}</p>
                  </Link></li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Coming up" className="lg:col-span-2" action={<More href={`${bb}/calendar`}>Calendar</More>}>
            {cal.loading ? <Rows /> : upcoming.length === 0 ? (
              <EmptyState title="Nothing planned for the next 14 days" body="Add topics in a campaign or schedule a draft from Studio." action={<Link href={`${bb}/campaigns`}><Button variant="secondary">Open campaigns</Button></Link>} />
            ) : (
              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {upcoming.map((e) => (
                  <li key={e.key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <span className="tabular w-24 shrink-0 text-[13px] font-medium text-[var(--text-muted)]">{dayFmt.format(new Date(e.date.length === 10 ? `${e.date}T12:00:00` : e.date))}</span>
                    <Link href={e.contentItemId ? `${bb}/content/${e.contentItemId}` : `${bb}/planner`} className="min-w-0 flex-1 truncate text-sm hover:underline">{e.title}</Link>
                    <span className="hidden text-xs capitalize text-[var(--text-muted)] sm:inline">{e.channel ?? ""}</span>
                    <Badge tone={e.state === "published" ? "success" : e.state === "approved" || e.state === "scheduled" ? "accent" : e.state === "changes_requested" || e.state === "failed" ? "warning" : "neutral"}>{e.state.replace("_", " ")}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Campaigns" action={<More href={`${bb}/campaigns`}>All</More>}>
            {camps.loading ? <Rows /> : (camps.data?.data ?? []).length === 0 ? <p className="text-sm text-[var(--text-muted)]">No campaigns yet.</p> : (
              <ul className="flex flex-col gap-4">
                {(camps.data?.data ?? []).slice(0, 3).map((c) => {
                  const t = c.topicCounts ?? {};
                  const total = Object.entries(t).filter(([k]) => k !== "dropped").reduce((s, [, v]) => s + v, 0);
                  const done = (t.done ?? 0) + (t.in_production ?? 0);
                  return (
                    <li key={c.id}>
                      <div className="mb-1 flex items-center justify-between gap-2"><Link href={`${bb}/campaigns/${c.id}`} className="truncate text-sm font-medium hover:underline">{c.name}</Link><Badge tone={c.status === "active" ? "success" : "neutral"}>{c.status}</Badge></div>
                      <ProgressBar value={total ? (done / total) * 100 : 0} />
                      <p className="mt-1 text-xs text-[var(--text-muted)]">{done} of {total} topics in production or done</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Performance · last 30 days" className="lg:col-span-2" action={<More href={`${bb}/analytics`}>Insights</More>}>
            {overview.loading ? <Rows /> : !cur || cur.posts === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No published posts with metrics in this period. Connect a channel and analytics source to see results; zero here means no data, not poor performance.</p>
            ) : (
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                <Metric label="Posts" value={nf.format(cur.posts)} sample={demo} />
                <Metric label="People reached" value={nf.format(cur.seen)} sample={demo} hint={delta == null ? undefined : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}% vs previous period`} />
                <Metric label="Interactions" value={nf.format(cur.interactions)} sample={demo} />
                <Metric label="Engagement rate" value={pct(cur.engagementRate)} sample={demo} />
              </div>
            )}
            {demo && <p className="text-xs text-[var(--text-subtle)]">Sample figures from the demo fixture. They are not from a real account and nothing here is attributed to a real campaign.</p>}
          </Panel>

          <Panel title="Channels & readiness">
            <ul className="flex flex-col gap-2 text-sm">
              {(accounts.data?.data ?? []).length === 0 && !accounts.loading && <li className="text-[var(--text-muted)]">No channels connected.</li>}
              {(accounts.data?.data ?? []).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{a.display_name ?? a.channel}</span><Badge tone={a.settings?.demo ? "neutral" : a.status === "active" ? "success" : "warning"}>{a.settings?.demo ? "demo history" : a.status}</Badge></li>
              ))}
              <li className="mt-1 border-t border-[var(--border)] pt-2 text-[13px] text-[var(--text-muted)]">
                AI model: <strong className={aiOff ? "text-[var(--warning)]" : "text-[var(--success)]"}>{aiOff ? "not set up" : "ready"}</strong> · Credits: <span className="tabular">{credits.data ? nf.format(Math.round(credits.data.available)) : "—"}</span>
              </li>
            </ul>
            <div className="flex items-center gap-2">
              <More href={`${base}/settings/integrations`}>Integrations</More>
              <Button variant="ghost" className="ml-auto h-8 px-2 text-xs" disabled={testing} onClick={async () => { setTesting(true); try { await api(`${W}/jobs/self-test`, { method: "POST", body: JSON.stringify({ steps: 3 }), idempotencyKey: crypto.randomUUID() }); } finally { setTesting(false); } }}>{testing ? "Running…" : "Run system check"}</Button>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
