"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, CircleAlert, ClipboardCheck, Plug, Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Metric, PageHeader, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { DoorstepScene } from "@/components/art/Doorstep";
import { MugguTrack } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";
import { BrandTile } from "@/components/shell/BrandSwitcher";

type Brand = { id: string; name: string; kit_completeness?: number | null };
type Approval = { id: string; created_at: string; item: { id: string; title: string | null; type: string; channel: string | null } };
type Entry = { key: string; date: string; kind: string; state: string; title: string; channel: string | null; contentItemId?: string };
type Campaign = { id: string; name: string; status: string; starts_on: string | null; ends_on: string | null; topicCounts?: Record<string, number> };
type Account = { id: string; display_name: string | null; channel: string | null; status: string; enabled: boolean; settings?: { demo?: boolean } | null };
type Provider = { key: string; label: string; status: string };
type Overview = { social: { current: { posts: number; seen: number; interactions: number; engagementRate: number | null }; previous: { seen: number } } };
type Plan = { topics: Array<{ id: string; status: string; content_item_id: string | null }> };

const nf = new Intl.NumberFormat("en-IN");
const pct = (a: number | null) => (a == null ? "—" : `${(a * 100).toFixed(1)}%`);
const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const stateTone = (s: string) => (s === "published" ? "success" : s === "approved" || s === "scheduled" ? "info" : s === "changes_requested" || s === "failed" ? "warning" : "neutral") as "success" | "info" | "warning" | "neutral";

const More = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="group -my-2.5 inline-flex min-h-10 items-center gap-1 font-medium text-[var(--accent-ink)]">{children}<ArrowRight size={14} aria-hidden className="transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" /></Link>
);

export default function Home() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const W = `/workspaces/${workspaceId}`;
  const ws = useApi<{ name: string; role: string; settings?: { demo?: boolean } | null }>(W);
  const brands = useApi<{ data: Brand[] }>(`${W}/brands`);
  const [stored, setStored] = useState<string | null>(null);
  useEffect(() => { try { setStored(localStorage.getItem(`arcatic:brand:${workspaceId}`)); } catch { /* ignore */ } }, [workspaceId]);
  const list = brands.data?.data ?? [];
  const brand = list.find((b) => b.id === stored) ?? list[0];
  const brandIndex = brand ? list.indexOf(brand) : 0;
  const B = brand ? `${W}/brands/${brand.id}` : null;
  const base = `/w/${workspaceId}`;
  const bb = brand ? `${base}/b/${brand.id}` : base;

  // date-only window, computed once: a changing timestamp would re-trigger every query on each render
  const { from, to } = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return { from: d.toISOString(), to: new Date(d.getTime() + 14 * 86_400_000).toISOString() }; }, []);
  // dates are locale- and clock-dependent: render them after mount to avoid a server/client hydration mismatch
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
  const [check, setCheck] = useState<"idle" | "running" | "started" | "failed">("idle");

  const demo = !!ws.data?.settings?.demo;
  const pending = approvals.data?.data ?? [];
  // calendar dates are either plain days or instants; compare both as the viewer's local day
  const dayOf = (e: Entry) => (e.date.length === 10 ? e.date : new Date(e.date).toLocaleDateString("en-CA"));
  const today = new Date(from).toLocaleDateString("en-CA");
  const entries = (cal.data?.entries ?? []).filter((e) => dayOf(e) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const realAccounts = (accounts.data?.data ?? []).filter((a) => !a.settings?.demo && a.enabled && a.status === "active");
  const noDraft = (plan.data?.topics ?? []).filter((t) => !t.content_item_id && ["idea", "approved"].includes(t.status)).length;
  const changes = (cal.data?.entries ?? []).filter((e) => e.state === "changes_requested").length;

  const actions: Array<{ icon: React.ReactNode; tone: "accent" | "warning" | "neutral"; title: string; body: string; href: string; cta: string }> = [];
  if (pending.length) actions.push({ icon: <ClipboardCheck />, tone: "accent", title: `Review ${pending.length} draft${pending.length > 1 ? "s" : ""}`, body: "Approve or send back with a comment so the schedule can move.", href: `${bb}/review`, cta: "Review" });
  if (changes) actions.push({ icon: <TriangleAlert />, tone: "warning", title: `${changes} draft${changes > 1 ? "s need" : " needs"} changes`, body: "A reviewer asked for edits before this can be approved.", href: `${bb}/content`, cta: "Open" });
  if (noDraft) actions.push({ icon: <Wand2 />, tone: "neutral", title: `Write ${noDraft} planned topic${noDraft > 1 ? "s" : ""}`, body: aiOff ? "Write them by hand in Studio, or connect an AI model to draft them." : "Draft them from the plan or write them yourself.", href: `${bb}/planner`, cta: "Planner" });
  if (aiOff) actions.push({ icon: <Sparkles />, tone: "neutral", title: "Connect an AI model", body: "Drafting, strategy and website analysis stay off until one is set up. Nothing is faked meanwhile.", href: `${base}/settings/ai`, cta: "Set up" });
  if (accounts.data && !realAccounts.length) actions.push({ icon: <Plug />, tone: "neutral", title: "Connect a social channel", body: "Planning and checks work already; posting needs a connected account.", href: `${base}/settings/channels`, cta: "Connect" });
  if (brand?.kit_completeness != null && brand.kit_completeness < 100) actions.push({ icon: <CircleAlert />, tone: "neutral", title: `Finish the Brand Kit (${brand.kit_completeness}%)`, body: "A fuller kit makes every draft sound more like you.", href: `${bb}/kit`, cta: "Brand Kit" });

  // the next seven days, each with what is planned or scheduled on it
  const week = useMemo(() => {
    if (!now) return [];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return { d, key, items: entries.filter((e) => dayOf(e) === key) };
    });
  }, [now, entries]);
  const laterCount = entries.length - week.reduce((n, d) => n + d.items.length, 0);

  const cur = overview.data?.social.current;
  const prevSeen = overview.data?.social.previous.seen ?? 0;
  const delta = cur && prevSeen > 0 ? Math.round(((cur.seen - prevSeen) / prevSeen) * 100) : null;
  const campaigns = camps.data?.data ?? [];
  const lead = campaigns.find((c) => c.status === "active") ?? campaigns[0];

  const runCheck = async () => {
    setCheck("running");
    try { await api(`${W}/jobs/self-test`, { method: "POST", body: JSON.stringify({ steps: 3 }), idempotencyKey: crypto.randomUUID() }); setCheck("started"); }
    catch { setCheck("failed"); }
  };

  return (
    <div>
      <PageHeader
        eyebrow={now ? new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now) : undefined}
        title={brand ? `This week at ${brand.name}` : ws.data ? ws.data.name : "Home"}
        actions={brand && <Link href={`${bb}/calendar`} className={buttonClass("secondary")}><CalendarDays size={16} aria-hidden /> Open calendar</Link>}
      />

      {!brands.data && (
        <div aria-busy="true" aria-label="Loading" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-[320px] rounded-[16px] lg:col-span-12" />
          <Skeleton className="h-56 rounded-[16px] lg:col-span-8" /><Skeleton className="h-56 rounded-[16px] lg:col-span-4" />
        </div>
      )}

      {brands.data && !brand && (
        <EmptyState art={<Spot name="door" />} title="Add your first brand" body="A brand holds its voice, colours, knowledge and campaigns. Start from its website or answer a few questions."
          action={<Link href={`${base}/brands`} className={buttonClass("primary")}>Add a brand</Link>} />
      )}

      {brand && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* what to do next, beside the doorstep */}
          <Card className="overflow-hidden p-0 lg:col-span-12">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
              <div className="p-6 sm:p-8">
                <h2 className="font-display text-[22px] font-medium leading-tight">{actions.length ? (actions.length === 1 ? "One thing to do next" : `${Math.min(actions.length, 4)} things to do next`) : "You're all caught up"}</h2>
                <p className="mt-1.5 max-w-md text-[15px] text-[var(--text-muted)]">{actions.length ? "In order of what unblocks the most. Each one opens the right place." : "Nothing is waiting on you. New drafts and reviews will show up here."}</p>
                {approvals.loading && cal.loading ? <div className="mt-5 space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div> : actions.length > 0 && (
                  <ul className="mt-5 flex flex-col gap-2">
                    {actions.slice(0, 4).map((a, i) => (
                      <li key={a.title} className="rise" style={{ "--i": i } as React.CSSProperties}>
                        <Link href={a.href} className="group flex items-center gap-3.5 rounded-[12px] bg-[var(--bg)] p-3 pr-4 transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-[10px] [&_svg]:size-[18px]",
                            a.tone === "accent" ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : a.tone === "warning" ? "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]" : "bg-[var(--surface-3)] text-[var(--text-muted)]")}>{a.icon}</span>
                          <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{a.title}</span><span className="block truncate text-[13px] text-[var(--text-muted)]">{a.body}</span></span>
                          <span className="hidden shrink-0 items-center gap-1 text-[13px] font-medium text-[var(--accent-ink)] sm:inline-flex">{a.cta}<ArrowRight size={14} aria-hidden className="transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" /></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <DoorstepScene className="h-[240px] w-full lg:h-full lg:min-h-[320px]" />
            </div>
          </Card>

          {/* the week ahead */}
          <Card className="lg:col-span-8">
            <CardHeader title="Coming up" description={now ? "The next seven days" : undefined} action={<More href={`${bb}/calendar`}>Calendar</More>} />
            {cal.loading || !now ? <Skeleton className="h-40" /> : entries.length === 0 ? (
              <EmptyState compact art={<Spot name="calendar" />} title="Nothing planned for the next two weeks" body="Plan topics in a campaign, or schedule a finished draft from Studio."
                action={<Link href={`${bb}/campaigns`} className={buttonClass("secondary", "sm")}>Plan a campaign</Link>} />
            ) : (
              <>
                <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible">
                  {week.map(({ d, key, items }, i) => (
                    <li key={key} className={cn("flex min-h-36 w-32 shrink-0 snap-start flex-col gap-1.5 rounded-[12px] p-2.5 sm:w-auto", i === 0 ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--bg)]")}>
                      <div className="flex items-baseline justify-between text-xs text-[var(--text-subtle)]">
                        <span>{i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" })}</span>
                        <span className={cn("tabular font-display text-lg font-medium", i === 0 ? "text-[var(--accent-ink)]" : "text-[var(--text)]")}>{d.getDate()}</span>
                      </div>
                      {items.slice(0, 3).map((e) => (
                        <Link key={e.key} href={e.contentItemId ? `${bb}/content/${e.contentItemId}` : `${bb}/planner`} title={`${e.title} · ${channelLabel(e.channel)} · ${e.state.replace("_", " ")}`}
                          className="flex gap-1.5 rounded-[8px] bg-[var(--surface)] px-2 py-1.5 text-xs leading-snug shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-[var(--surface-2)]">
                          <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: channelDot(e.channel) }} />
                          <span className="line-clamp-3 min-w-0">{e.title}</span>
                        </Link>
                      ))}
                      {items.length > 3 && <Link href={`${bb}/calendar`} className="px-1 text-xs text-[var(--text-subtle)] hover:text-[var(--text)]">+{items.length - 3} more</Link>}
                    </li>
                  ))}
                </ol>
                {laterCount > 0 && <p className="mt-3 text-[13px] text-[var(--text-subtle)]">{laterCount} more in the following week</p>}
              </>
            )}
          </Card>

          {/* reviews waiting */}
          <Card className="lg:col-span-4">
            <CardHeader title="Waiting for review" action={pending.length > 0 && <More href={`${bb}/review`}>Review all</More>} />
            {approvals.loading ? <div className="space-y-3"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : pending.length === 0 ? (
              <EmptyState compact art={<Spot name="stamp" />} title="Nothing waiting" body="Drafts sent for approval show up here." />
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {pending.slice(0, 4).map((a, i) => (
                  <li key={a.id}>
                    <Link href={`${bb}/review`} className="group flex items-center gap-3 py-3 first:pt-0">
                      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-white" style={{ background: ["var(--accent)", "var(--art-door)", "var(--art-leaf)", "var(--art-clay)"][i % 4] }}>
                        <ClipboardCheck size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium group-hover:underline">{a.item.title ?? "Untitled"}</span>
                        <span className="block truncate text-xs text-[var(--text-subtle)]">{a.item.type.replace(/_/g, " ")} · {channelLabel(a.item.channel)} · {ago(a.created_at)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* campaigns: the lead one drawn as a muggu line */}
          <Card className="lg:col-span-5">
            <CardHeader title={lead ? lead.name : "Campaigns"} description={lead ? `${lead.status === "active" ? "Running" : lead.status.replace("_", " ")}${lead.ends_on ? ` · until ${new Date(`${lead.ends_on}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}` : undefined}
              action={<More href={lead ? `${bb}/campaigns/${lead.id}` : `${bb}/campaigns`}>{lead ? "Open" : "All"}</More>} />
            {camps.loading ? <Skeleton className="h-24" /> : !lead ? (
              <EmptyState compact art={<Spot name="kites" />} title="No campaigns yet" body="A campaign plans a few weeks of posts around one goal, like a festival offer."
                action={<Link href={`${bb}/campaigns/new`} className={buttonClass("secondary", "sm")}>New campaign</Link>} />
            ) : (() => {
              const t = lead.topicCounts ?? {};
              const total = Object.entries(t).filter(([k]) => k !== "dropped").reduce((s, [, v]) => s + v, 0);
              const making = (t.in_production ?? 0) + (t.done ?? 0);
              const done = t.done ?? 0;
              const stages = [{ label: "Planned", count: total }, { label: "In production", count: making }, { label: "Done", count: done }];
              const reached = total === 0 ? 0 : done > 0 ? 3 : making > 0 ? 2 : 1;
              return (
                <>
                  <MugguTrack stages={stages} done={reached} />
                  {campaigns.length > 1 && (
                    <ul className="mt-5 space-y-1 border-t border-[var(--border)] pt-3">
                      {campaigns.filter((c) => c.id !== lead.id).slice(0, 3).map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                          <Link href={`${bb}/campaigns/${c.id}`} className="truncate hover:underline">{c.name}</Link>
                          <Badge tone={c.status === "active" ? "success" : "neutral"}>{c.status.replace("_", " ")}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              );
            })()}
          </Card>

          {/* performance */}
          <Card className="lg:col-span-7">
            <CardHeader title="Last 30 days" description={demo ? "Sample figures in this demo workspace" : undefined} action={<More href={`${bb}/analytics`}>Insights</More>} />
            {overview.loading ? <Skeleton className="h-20" /> : !cur || cur.posts === 0 ? (
              <EmptyState compact art={<Spot name="plant" />} title="No results yet" body="Once a channel is connected and posts go out, reach and engagement appear here. Zero here means no data, not poor results." />
            ) : (
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                <Metric label="Posts" value={nf.format(cur.posts)} sample={demo} />
                <Metric label="People reached" value={nf.format(cur.seen)} sample={demo} hint={delta == null ? undefined : `${delta >= 0 ? "+" : "−"}${Math.abs(delta)}% vs previous 30 days`} />
                <Metric label="Interactions" value={nf.format(cur.interactions)} sample={demo} />
                <Metric label="Engagement rate" value={pct(cur.engagementRate)} sample={demo} />
              </div>
            )}
          </Card>

          {/* channels and readiness */}
          <Card className="lg:col-span-12">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
              <div className="flex items-center gap-3">
                <BrandTile name={brand.name} index={brandIndex} size={40} />
                <div><p className="font-display text-[17px] font-medium leading-tight">Set-up</p><p className="text-[13px] text-[var(--text-muted)]">What {brand.name} can do right now</p></div>
              </div>
              <ul className="flex flex-1 flex-wrap gap-2 text-[13px]">
                <li className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--bg)] px-3 py-2"><Sparkles size={15} aria-hidden className="text-[var(--text-subtle)]" />AI model <Badge tone={aiOff ? "warning" : "success"}>{aiOff ? "not set up" : "ready"}</Badge></li>
                <li className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--bg)] px-3 py-2"><Plug size={15} aria-hidden className="text-[var(--text-subtle)]" />Channels <Badge tone={realAccounts.length ? "success" : "warning"}>{realAccounts.length ? `${realAccounts.length} connected` : "none yet"}</Badge></li>
                {(accounts.data?.data ?? []).filter((a) => a.settings?.demo).slice(0, 3).map((a) => (
                  <li key={a.id} className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--bg)] px-3 py-2"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(a.channel) }} />{a.display_name ?? channelLabel(a.channel)} <Badge>demo history</Badge></li>
                ))}
                <li className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--bg)] px-3 py-2">Credits <span className="tabular font-medium">{credits.data ? nf.format(Math.round(credits.data.available)) : "—"}</span></li>
              </ul>
              <div className="flex items-center gap-2">
                <span role="status" className="text-[13px] text-[var(--text-muted)]">
                  {check === "started" ? <span className="inline-flex items-center gap-1 text-[var(--success)]"><Check size={14} aria-hidden />Check started; follow it in Activity</span> : check === "failed" ? <span className="text-[var(--danger)]">The check couldn&apos;t start</span> : null}
                </span>
                <Button variant="ghost" size="sm" disabled={check === "running"} onClick={() => void runCheck()}>{check === "running" ? "Starting…" : "Run system check"}</Button>
                <More href={`${base}/settings/integrations`}>Integrations</More>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
