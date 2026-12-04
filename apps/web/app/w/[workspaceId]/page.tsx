"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Check, CircleAlert, ClipboardCheck, Plug, Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import { Card, CardHeader, EmptyState, Metric, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { Mascot } from "@/components/art/Doorstep";
import { MugguTrack } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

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
  const brief = useApi<{ data: Array<{ brief_date: string; headline: string }>; today: string }>(B && `${B}/briefs?limit=1`);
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

  const dateLine = now ? new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" }).format(now) : "\u00a0";

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-1 text-sm text-[var(--text-subtle)]">{dateLine}</p>
          <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-[36px]">
            {brand ? <>This week at <span className="hl">{brand.name}</span></> : ws.data ? ws.data.name : "Home"}
          </h1>
        </div>
        {brand && <Link href={`${bb}/calendar`} className={buttonClass("secondary")}><CalendarDays size={16} aria-hidden /> Calendar</Link>}
      </header>

      {!brands.data && (
        <div aria-busy="true" aria-label="Loading" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-[340px] rounded-[18px] lg:col-span-7" /><Skeleton className="h-[340px] rounded-[18px] lg:col-span-5" />
          <Skeleton className="h-40 rounded-[18px] lg:col-span-12" />
        </div>
      )}

      {brands.data && !brand && (
        <EmptyState art={<Spot name="door" />} title="Add your first brand" body="A brand holds its voice, colours, knowledge and campaigns. Start from its website or answer a few questions."
          action={<Link href={`${base}/brands`} className={buttonClass("primary")}>Add a brand</Link>} />
      )}

      {brand && brief.data && brief.data.data[0]?.brief_date === brief.data.today && (
        <Link href={`${bb}/brief`} className="group mb-5 flex items-center gap-3 rounded-[14px] bg-[var(--surface-2)] px-4 py-3 text-sm">
          <span className="shrink-0 font-medium">Today&apos;s brief</span>
          <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">{brief.data.data[0]!.headline}</span>
          <ArrowRight size={16} aria-hidden className="shrink-0 text-[var(--text-subtle)] transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

      {brand && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* the one comic panel on the page: what to do next */}
          <section className="panel p-6 sm:p-7 lg:col-span-7">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-[21px] font-semibold leading-tight">{actions.length ? (actions.length === 1 ? "One thing to do next" : `${Math.min(actions.length, 4)} things to do next`) : "You're all caught up"}</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">{actions.length ? "In the order that unblocks the most" : "New drafts and reviews will show up here"}</p>
              </div>
              <svg viewBox="0 0 140 110" aria-hidden className="-mr-2 -mt-3 hidden w-[150px] shrink-0 sm:block"><Mascot mood={actions.length ? "happy" : "calm"} /></svg>
            </div>
            {approvals.loading && cal.loading ? <div className="mt-5 space-y-2"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : actions.length > 0 && (
              <ol className="mt-4">
                {actions.slice(0, 4).map((a, i) => (
                  <li key={a.title} className="rise border-t border-[var(--border)]" style={{ "--i": i } as React.CSSProperties}>
                    <Link href={a.href} className="group flex min-h-[60px] items-center gap-3.5 py-3">
                      <span className={cn("tabular grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold shadow-[inset_0_0_0_1.5px_var(--ink)]", i === 0 && "bg-[var(--accent)] text-[var(--accent-fg)]")}>{i + 1}</span>
                      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{a.title}</span><span className="block truncate text-[13px] text-[var(--text-muted)]">{a.body}</span></span>
                      <ArrowRight size={17} aria-hidden className="shrink-0 text-[var(--text-subtle)] transition-transform duration-[var(--dur)] group-hover:translate-x-1 group-hover:text-[var(--text)]" />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div className="flex flex-col gap-5 lg:col-span-5">
            {/* reviews waiting */}
            <Card className="p-5">
              <CardHeader className="mb-2" title="Waiting for review" action={pending.length > 0 && <More href={`${bb}/review`}>See all</More>} />
              {approvals.loading ? <div className="space-y-3"><Skeleton className="h-9" /><Skeleton className="h-9" /></div> : pending.length === 0 ? (
                <p className="py-3 text-sm text-[var(--text-muted)]">Nothing waiting. Drafts sent for approval show up here.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {pending.slice(0, 4).map((a) => (
                    <li key={a.id}>
                      <Link href={`${bb}/review`} className="group flex min-h-11 items-center gap-3 py-2">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(a.item.channel) }} />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium group-hover:underline">{a.item.title ?? "Untitled"}</span>
                        <span className="shrink-0 text-xs text-[var(--text-subtle)]">{ago(a.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* performance */}
            <Card className="p-5">
              <CardHeader className="mb-3" title="Last 30 days" description={demo ? "Sample figures" : undefined} action={<More href={`${bb}/analytics`}>Insights</More>} />
              {overview.loading ? <Skeleton className="h-14" /> : !cur || cur.posts === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No results yet. Once posts go out on a connected channel, reach and engagement show here.</p>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  <Metric label="Posts" value={nf.format(cur.posts)} />
                  <Metric label="Reached" value={cur.seen >= 10000 ? `${(cur.seen / 1000).toFixed(1)}k` : nf.format(cur.seen)} hint={delta == null ? undefined : `${delta >= 0 ? "+" : "−"}${Math.abs(delta)}% vs last 30 days`} />
                  <Metric label="Engaged" value={pct(cur.engagementRate)} />
                </div>
              )}
            </Card>
          </div>

          {/* the week ahead */}
          <Card className="p-5 lg:col-span-8">
            <CardHeader className="mb-3" title="Coming up" description={now ? "The next seven days" : undefined} action={<More href={`${bb}/calendar`}>Calendar</More>} />
            {cal.loading || !now ? <Skeleton className="h-28" /> : entries.length === 0 ? (
              <EmptyState compact art={<Spot name="calendar" />} title="Nothing planned yet" body="Plan topics in a campaign, or schedule a finished draft from Studio."
                action={<Link href={`${bb}/campaigns`} className={buttonClass("secondary", "sm")}>Plan a campaign</Link>} />
            ) : (
              <>
                <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible">
                  {week.map(({ d, key, items }, i) => (
                    <li key={key} className={cn("flex min-h-28 w-28 shrink-0 snap-start flex-col gap-1.5 rounded-[12px] bg-[var(--surface)] p-2.5 sm:w-auto", i === 0 ? "shadow-[var(--panel-sm)]" : "shadow-[inset_0_0_0_1px_var(--border)]")}>
                      <div className="text-xs text-[var(--text-subtle)]">{i === 0 ? "Today" : d.toLocaleDateString(undefined, { weekday: "short" })}</div>
                      <div className="tabular -mt-1 font-display text-lg font-semibold">{d.getDate()}</div>
                      {items.slice(0, 2).map((e) => (
                        <Link key={e.key} href={e.contentItemId ? `${bb}/content/${e.contentItemId}` : `${bb}/planner`} title={`${e.title} · ${channelLabel(e.channel)} · ${e.state.replace("_", " ")}`}
                          className="flex items-start gap-1.5 text-xs leading-snug text-[var(--text-muted)] hover:text-[var(--text)]">
                          <span aria-hidden className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: channelDot(e.channel) }} />
                          <span className="line-clamp-2 min-w-0">{e.title}</span>
                        </Link>
                      ))}
                      {items.length > 2 && <Link href={`${bb}/calendar`} className="text-xs font-medium text-[var(--text-subtle)] hover:text-[var(--text)]">+{items.length - 2} more</Link>}
                    </li>
                  ))}
                </ol>
                {laterCount > 0 && <p className="mt-3 text-[13px] text-[var(--text-subtle)]">{laterCount} more the week after</p>}
              </>
            )}
          </Card>

          {/* the lead campaign */}
          <Card className="p-5 lg:col-span-4">
            <CardHeader className="mb-3" title={lead ? lead.name : "Campaigns"} description={lead ? `${lead.status === "active" ? "Running" : lead.status.replace("_", " ")}${lead.ends_on ? ` · until ${new Date(`${lead.ends_on}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}` : undefined}
              action={<More href={lead ? `${bb}/campaigns/${lead.id}` : `${bb}/campaigns`}>{lead ? "Open" : "All"}</More>} />
            {camps.loading ? <Skeleton className="h-20" /> : !lead ? (
              <div className="flex flex-col items-start gap-3"><p className="text-sm text-[var(--text-muted)]">A campaign plans a few weeks of posts around one goal, like a festival offer.</p><Link href={`${bb}/campaigns/new`} className={buttonClass("secondary", "sm")}>New campaign</Link></div>
            ) : (() => {
              const t = lead.topicCounts ?? {};
              const total = Object.entries(t).filter(([k]) => k !== "dropped").reduce((n, [, v]) => n + v, 0);
              const making = (t.in_production ?? 0) + (t.done ?? 0);
              const done = t.done ?? 0;
              const reached = total === 0 ? 0 : done > 0 ? 3 : making > 0 ? 2 : 1;
              return <MugguTrack stages={[{ label: "Planned", count: total }, { label: "Making", count: making }, { label: "Done", count: done }]} done={reached} />;
            })()}
          </Card>

          {/* set-up, one quiet line */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-[13px] text-[var(--text-muted)] lg:col-span-12">
            <span className="inline-flex items-center gap-1.5"><Sparkles size={14} aria-hidden />AI {aiOff ? <span className="text-[var(--warning)]">not set up</span> : "ready"}</span>
            <span className="inline-flex items-center gap-1.5"><Plug size={14} aria-hidden />{realAccounts.length ? `${realAccounts.length} channel${realAccounts.length > 1 ? "s" : ""} connected` : <span className="text-[var(--warning)]">no channel connected</span>}</span>
            <span className="tabular">{credits.data ? `${nf.format(Math.floor(credits.data.available))} credits` : ""}</span>
            <span className="ml-auto inline-flex items-center gap-3">
              <span role="status">{check === "started" ? <span className="inline-flex items-center gap-1 text-[var(--success)]"><Check size={14} aria-hidden />Check started; follow it in Activity</span> : check === "failed" ? <span className="text-[var(--danger)]">The check couldn&apos;t start</span> : null}</span>
              <button type="button" disabled={check === "running"} onClick={() => void runCheck()} className="-my-2 min-h-10 font-medium hover:text-[var(--text)] disabled:opacity-50">{check === "running" ? "Starting…" : "Run system check"}</button>
              <More href={`${base}/settings/integrations`}>Integrations</More>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
