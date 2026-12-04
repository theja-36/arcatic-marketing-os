"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Database, ExternalLink, FlaskConical, Megaphone, RefreshCw } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { Spot } from "@/components/art/Spots";
import { Availability, colState, StateCell } from "@/components/analytics/Availability";
import { LineChart } from "@/components/analytics/LineChart";
import { Stat, money, pctFmt } from "@/components/analytics/Stat";

type Social = { posts: number; seen: number; interactions: number; clicks: number; engagementRate: number | null };
type Email = { emails: number; sends: number; delivered: number; opens: number; clicks: number; openRate: number | null; clickRate: number | null };
type Ad = { spendMinor: number; impressions: number; clicks: number; conversions: number; conversionValueMinor: number; currency: string | null };
type Post = { scheduleId: string; contentItemId: string; title: string | null; channel: string; engagementRate: number; seen: number; vsChannel: number | null; url: string | null };
type Trend = { metric: string; current: number; previous: number; change: number | null; direction: string; significant: boolean };
type Overview = {
  social: { current: Social; previous: Social; byChannel: Array<{ channel: string; current: Social; previous: Social }> };
  email: { current: Email; previous: Email };
  website: { current: { visits: number; visitors: number; conversions: number; bounceRate: number | null }; previous: { visits: number; conversions: number } } | null;
  ads: Array<{ source: string; current: Ad; previous: Ad }>;
  followers: Array<{ accountId: string; start: number | null; end: number | null; change: number | null }>;
  series: Array<{ date: string; posts: number; seen: number; interactions: number; visits: number; adSpendMinor: number }>;
  trends: Trend[]; top: Post[]; bottom: Post[]; ranked: number; notes: string[];
};
type Row = { key: string; label: string; posts: number; seen: number; interactions: number; clicks: number | null; engagementRate: number | null; email?: Email; website?: { visits: number; conversions: number } };
const BY = [["channel", "Channel"], ["campaign", "Campaign"], ["topic", "Topic"], ["content", "Content item"], ["content_type", "Content type"], ["date", "Publish date"]] as const;
const PERIODS = [["7d", "7 days"], ["30d", "30 days"], ["365d", "Year"]] as const;
const VS = { "7d": "previous 7 days", "30d": "previous 30 days", "365d": "previous year" } as const;
const link = "font-medium text-[var(--accent-ink)] hover:underline";

export default function AnalyticsPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const bb = `/w/${workspaceId}/b/${brandId}`;
  const [period, setPeriod] = useState<"7d" | "30d" | "365d">("30d");
  const [by, setBy] = useState<(typeof BY)[number][0]>("channel");
  const o = useApi<Overview>(`${base}/analytics/overview?period=${period}`);
  const b = useApi<{ data: Row[] }>(`${base}/analytics/breakdown?period=${period}&by=${by}`);
  const runs = useApi<{ data: Array<{ source: string; status: string; rows_written: number; error: string | null; started_at: string }> }>(`/workspaces/${workspaceId}/analytics/sync-runs`);
  const ws = useApi<{ settings?: { demo?: boolean } | null }>(`/workspaces/${workspaceId}`);
  const accts = useApi<{ data: Array<{ channel: string | null; status: string; enabled: boolean; last_synced_at: string | null; settings?: { demo?: boolean } | null }> }>(`/workspaces/${workspaceId}/connected-accounts`);
  const [msg, setMsg] = useState("");
  const d = o.data;
  const demo = !!ws.data?.settings?.demo;
  const accounts = accts.data?.data ?? [];
  const realAccounts = accounts.filter((a) => !a.settings?.demo && a.enabled);
  const lastRun = runs.data?.data[0];
  // figures collected earlier stay after a channel is disconnected
  const collected = !!d && (d.social.current.posts + d.email.current.emails > 0 || !!d.website || d.ads.length > 0 || d.followers.length > 0);
  const counted = d?.followers.filter((f) => f.end != null) ?? [];
  const gained = counted.reduce((s, f) => s + (f.change ?? 0), 0);
  const vs = VS[period];
  // the previous period has the same number of days, so its daily average is an honest reference line
  const prevAvg = d && d.series.length && d.social.previous.seen > 0 ? d.social.previous.seen / d.series.length : null;

  return (
    <div>
      <PageHeader eyebrow="Insights" title="Analytics" description="Results from your published posts, website, email and ads. Every figure says where it came from, and what's missing says why."
        actions={<Button variant="secondary" onClick={() => api(`/workspaces/${workspaceId}/analytics/sync`, { method: "POST" }).then(() => setMsg("Sync requested. It runs at most once an hour; refresh in a minute.")).catch((e) => setMsg((e as Error).message))}><RefreshCw size={16} aria-hidden />Sync now</Button>} />

      <div className="flex flex-col gap-5">
        <div role="status" className={cn("flex items-start gap-3 rounded-[14px] p-4 text-sm leading-relaxed",
          demo ? "bg-[color-mix(in_srgb,var(--art-marigold)_14%,var(--surface))] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--art-marigold)_35%,transparent)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border)]")}>
          <span aria-hidden className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-[10px]", demo ? "bg-[var(--surface)] text-[var(--accent-2)]" : "bg-[var(--surface-2)] text-[var(--text-muted)]")}>
            {demo ? <FlaskConical size={17} /> : <Database size={17} />}
          </span>
          <p className="min-w-0 self-center">
            {demo ? <><strong className="font-medium">Sample data.</strong> These figures come from a demo fixture attached to a disabled sample account. They are not from a real channel and are not attributed to any real campaign.</>
              : realAccounts.length ? <><strong className="font-medium">{realAccounts.length} connected channel{realAccounts.length > 1 ? "s" : ""}.</strong> Figures come from the last sync{lastRun ? ` (${new Date(lastRun.started_at).toLocaleString()})` : ", which hasn't run yet"}.</>
              : !accts.data ? <>Checking which channels are connected…</>
              : collected ? <><strong className="font-medium">No channel is connected now.</strong> Figures below were collected earlier or come from other sources; nothing new arrives from a social or email channel until one is connected.</>
              : <><strong className="font-medium">No channel is connected.</strong> There is nothing to measure yet, so empty figures below mean “not connected”, not zero.</>}{" "}
            <Link className={link} href={`${bb}/community`}>What each channel can report</Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex gap-1 rounded-[12px] bg-[var(--surface-2)] p-1" role="group" aria-label="Period">
            {PERIODS.map(([p, l]) => (
              <button key={p} type="button" onClick={() => setPeriod(p)} aria-pressed={period === p}
                className={cn("inline-flex h-8 items-center rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)]",
                  period === p ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{l}</button>
            ))}
          </div>
          <span className="ml-auto text-[13px] text-[var(--text-subtle)]">{lastRun ? `Last sync ${new Date(lastRun.started_at).toLocaleString()}` : "Not synced yet"}</span>
        </div>
        {msg && <p className="rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-sm" role="status">{msg}</p>}
        {o.error && <p role="alert" className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] px-3 py-2 text-sm text-[var(--danger)]">{o.error}</p>}

        {!d && o.loading && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12" aria-busy="true">
            <Card className="lg:col-span-12"><div className="grid grid-cols-2 gap-6 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-8 w-20" /><Skeleton className="h-3 w-32" /></div>)}</div></Card>
            <Card className="lg:col-span-8"><Skeleton className="mb-4 h-5 w-40" /><Skeleton className="h-56" /></Card>
            <Card className="lg:col-span-4"><Skeleton className="mb-4 h-5 w-32" /><Skeleton className="h-40" /></Card>
          </div>
        )}

        {d && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* the figures, compact: number, label, change vs the previous period */}
            <Card className="rise lg:col-span-12">
              <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
                <Stat label="Posts published" value={d.social.current.posts} previous={d.social.previous.posts} vs={vs} sample={demo} />
                <Stat label="Seen (impressions / views)" value={d.social.current.seen} previous={d.social.previous.seen} vs={vs} sample={demo} />
                <Stat label="Interactions" value={d.social.current.interactions} previous={d.social.previous.interactions} vs={vs} sample={demo} />
                <Stat label="Engagement rate" value={d.social.current.engagementRate} previous={d.social.previous.engagementRate} format={pctFmt} vs={vs} sample={demo} />
                {counted.length > 0 && <Stat label="Followers" value={counted.reduce((s, f) => s + f.end!, 0)} hint={`${gained > 0 ? "+" : ""}${gained.toLocaleString("en-IN")} in this period`} sample={demo} />}
                {d.website && <>
                  <Stat label="Website visits" value={d.website.current.visits} previous={d.website.previous.visits} vs={vs} />
                  <Stat label="Website conversions" value={d.website.current.conversions} previous={d.website.previous.conversions} vs={vs} />
                </>}
                {d.email.current.emails > 0 && <>
                  <Stat label="Email open rate" value={d.email.current.openRate} previous={d.email.previous.openRate} format={pctFmt} hint={`${d.email.current.delivered.toLocaleString("en-IN")} delivered`} vs={vs} />
                  <Stat label="Email click rate" value={d.email.current.clickRate} previous={d.email.previous.clickRate} format={pctFmt} vs={vs} />
                </>}
                {d.ads.map((a) => <Stat key={a.source} label={`${a.source === "google_ads" ? "Google Ads" : "Meta ads"} spend`} value={a.current.spendMinor} previous={a.previous.spendMinor} format={(n) => money(n, a.current.currency)} hint={`${a.current.conversions} conversions`} invert vs={vs} />)}
              </div>
            </Card>

            {/* the one main chart */}
            <Card className="rise lg:col-span-8" style={{ "--i": 1 } as React.CSSProperties}>
              <CardHeader title="Seen per day" description="By publish date" />
              <LineChart label="Seen" height={240} points={d.series.map((s) => ({ date: s.date, value: s.seen }))}
                previous={prevAvg != null ? { label: `Daily average, ${vs}`, values: d.series.map(() => Math.round(prevAvg)) } : undefined} />
            </Card>

            <div className="flex flex-col gap-5 lg:col-span-4">
              <Card className="rise" style={{ "--i": 2 } as React.CSSProperties}>
                {d.website ? <><CardHeader title="Website visits per day" /><LineChart label="Visits" height={140} points={d.series.map((s) => ({ date: s.date, value: s.visits }))} /></>
                  : <><CardHeader title="Interactions per day" /><LineChart label="Interactions" height={140} points={d.series.map((s) => ({ date: s.date, value: s.interactions }))} /></>}
              </Card>
              {d.trends.some((t) => t.significant) && (
                <Card className="rise" style={{ "--i": 3 } as React.CSSProperties}>
                  <CardHeader title="Trends" />
                  <ul className="flex flex-col gap-3">
                    {d.trends.filter((t) => t.significant).map((t) => (
                      <li key={t.metric} className="flex gap-3 text-sm leading-relaxed">
                        <span aria-hidden className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[8px]", t.direction === "up" ? "bg-[color-mix(in_srgb,var(--success)_13%,transparent)] text-[var(--success)]" : "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]")}>
                          {t.direction === "up" ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                        </span>
                        <p>{t.metric === "seen" ? "Reach of posts" : "Website visits"} {t.direction} {Math.abs(Math.round((t.change ?? 0) * 100))}% vs the previous period <span className="tabular text-[var(--text-muted)]">({t.current.toLocaleString("en-IN")} vs {t.previous.toLocaleString("en-IN")})</span>.</p>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>

            <div className="lg:col-span-12"><Availability rows={d.social.byChannel} accounts={accounts} sample={demo} /></div>

            {([["Top posts", d.top, "lg:col-span-7"], ["Underperformers", d.bottom, "lg:col-span-5"]] as const).map(([title, list, span]) => (
              <Card key={title} className={span}>
                <CardHeader title={title} description={title === "Top posts" ? "Engagement compared with the channel's typical post" : "Posts that fell below their channel's typical post"} />
                {list.length === 0 ? <p className="rounded-[12px] bg-[var(--bg)] px-4 py-5 text-[13px] leading-relaxed text-[var(--text-muted)]">{d.ranked < 3 ? "Needs at least 3 posts per channel that are 2+ days old with audience figures." : "Nothing stands out from the channel's typical post."}</p> : (
                  <ul className="divide-y divide-[var(--border)]">
                    {list.map((p) => (
                      <li key={p.scheduleId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(p.channel) }} />
                        <span className="min-w-0 flex-1">
                          <Link href={`${bb}/content/${p.contentItemId}`} className="block truncate font-medium hover:underline">{p.title ?? "Untitled"}</Link>
                          <span className="block text-xs text-[var(--text-subtle)]">{channelLabel(p.channel)}{p.vsChannel != null && <> · {p.vsChannel.toFixed(1)}× typical</>}</span>
                        </span>
                        <span className="tabular font-display text-[17px] font-medium">{pctFmt(p.engagementRate)}</span>
                        <span className="flex items-center gap-3 text-[13px]">
                          {p.url && <a href={p.url} target="_blank" rel="noreferrer" className={cn(link, "inline-flex items-center gap-1")}>View<ExternalLink size={12} aria-hidden /></a>}
                          {title === "Top posts" && <Link href={`${bb}/ads?promote=${p.contentItemId}`} className={cn(link, "inline-flex items-center gap-1")} title="Turn this post into a paid ad (draft; nothing spends without approval)"><Megaphone size={13} aria-hidden />Promote</Link>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}

            <Card className="lg:col-span-12">
              <CardHeader title="Breakdown" description="The same period, grouped your way"
                action={<select className="field field-sm w-auto" value={by} onChange={(e) => setBy(e.target.value as typeof by)} aria-label="Break down by">
                  {BY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>} />
              {b.loading && !b.data ? <div className="space-y-2"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
                : b.data?.data.length === 0 ? <EmptyState compact art={<Spot name="plant" />} title="No published posts in this period" body="Publish from a content item; figures arrive with the next sync." /> : (
                <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead><tr className="text-left text-[13px] text-[var(--text-subtle)]"><th className="pb-2 font-normal">{BY.find((x) => x[0] === by)![1]}</th><th className="pb-2 text-right font-normal">Posts</th><th className="pb-2 text-right font-normal">Seen</th><th className="pb-2 text-right font-normal">Interactions</th><th className="pb-2 text-right font-normal">Engagement</th><th className="pb-2 text-right font-normal">Clicks</th>{by === "campaign" && <th className="pb-2 text-right font-normal">Site visits / conv.</th>}</tr></thead>
                    <tbody className="border-t border-[var(--border)]">{b.data?.data.map((r) => {
                      // a row of emails only has no post figures: dashes, never zeros
                      const none = !r.posts && !!r.email;
                      return (
                      <tr key={r.key} className="border-b border-[var(--border)] transition-colors duration-[var(--dur)] last:border-b-0 hover:bg-[var(--bg)]">
                        <td className="max-w-64 truncate py-2.5 pr-3">
                          {by === "channel" && <span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: channelDot(r.key) }} />}
                          {by === "content" && r.key !== "none" ? <Link className="hover:underline" href={`${bb}/content/${r.key}`}>{r.label}</Link> : r.label}
                          {r.email && <span className="block whitespace-normal text-xs text-[var(--text-subtle)]">{r.email.emails} email{r.email.emails === 1 ? "" : "s"}: {r.email.delivered.toLocaleString("en-IN")} delivered, {r.email.openRate == null ? "—" : pctFmt(r.email.openRate)} opened, {r.email.clickRate == null ? "—" : pctFmt(r.email.clickRate)} clicked</span>}</td>
                        <td className="tabular py-2.5 text-right">{none ? "—" : r.posts}</td><td className="tabular py-2.5 text-right">{none ? "—" : r.seen.toLocaleString("en-IN")}</td>
                        <td className="tabular py-2.5 text-right">{none ? "—" : r.interactions.toLocaleString("en-IN")}</td><td className="tabular py-2.5 text-right">{r.engagementRate == null ? "—" : pctFmt(r.engagementRate)}</td>
                        <td className="py-2.5 pl-3 text-right">{none ? "—" : by === "channel" ? <StateCell s={colState(r.key, { key: "clicks", label: "", metrics: ["clicks"] }, r.clicks, accounts.map((a) => ({ ...a, channel: a.channel })), demo)} /> : <span className="tabular" title={r.clicks == null ? "No link clicks were reported for these posts" : undefined}>{r.clicks == null ? "—" : r.clicks.toLocaleString("en-IN")}</span>}</td>
                        {by === "campaign" && <td className="tabular py-2.5 text-right">{r.website ? `${r.website.visits} / ${r.website.conversions}` : "—"}</td>}
                      </tr>
                      );
                    })}</tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="flex flex-col gap-1.5 text-[13px] text-[var(--text-subtle)] lg:col-span-12">
              {d.notes.map((n) => <p key={n}>{n}</p>)}
              {runs.data?.data.filter((r) => r.status === "failed").slice(0, 3).map((r, i) => <p key={i} className="text-[var(--danger)]">Last {r.source} sync failed: {r.error}</p>)}
              <p>Sources are set up in Settings → Channels (social, email, Matomo, Google Analytics, Google Ads, Meta). <Link className={cn(link, "-my-2.5 inline-flex items-center gap-1 py-2.5")} href={`${bb}/insights`}>See insights and learning<ArrowRight size={13} aria-hidden /></Link></p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
