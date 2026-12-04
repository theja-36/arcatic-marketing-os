"use client";
import { CHANNEL_CAPABILITIES, STATE_EXPLANATION, STATE_LABEL, metricState, type AccountLite, type MetricKey, type MetricState } from "@arcatic/core";
import { Card, CardHeader, cn } from "@arcatic/ui";
import { channelDot } from "@/lib/channels";

export type ChannelRow = { channel: string; current: { posts: number; seen: number; interactions: number; clicks: number; engagementRate: number | null } };
type Acc = AccountLite & { channel: string | null };

const nf = new Intl.NumberFormat();
/** Which normalised metrics make up each column. A column is "provided" when the channel's adapter gives at least one of them. */
const COLS: Array<{ key: "seen" | "interactions" | "clicks"; label: string; metrics: MetricKey[] }> = [
  { key: "seen", label: "Seen", metrics: ["impressions", "reach", "video_views"] },
  { key: "interactions", label: "Interactions", metrics: ["engagements", "likes", "comments", "shares", "saves"] },
  { key: "clicks", label: "Link clicks", metrics: ["clicks"] },
];

export function colState(channel: string, col: (typeof COLS)[number], value: number | null | undefined, accounts: Acc[], sample: boolean): MetricState {
  const cap = CHANNEL_CAPABILITIES[channel];
  if (!cap || !col.metrics.some((m) => cap.metrics.includes(m))) return { state: "unsupported" };
  return metricState(channel, col.metrics.find((m) => cap.metrics.includes(m))!, value, accounts.filter((a) => a.channel === channel), { sample });
}

export function StateCell({ s, className }: { s: MetricState; className?: string }) {
  if (s.state === "value") return <span className={cn("tabular", className)}>{nf.format(s.value)}</span>;
  const tone = s.state === "zero" ? "text-[var(--text)]" : s.state === "needs_reconnect" ? "text-[var(--warning)]" : "text-[var(--text-subtle)]";
  return <span className={cn("tabular", s.state !== "zero" && "text-[13px]", tone, className)} title={s.state === "zero" ? STATE_EXPLANATION.zero : STATE_EXPLANATION[s.state]}>{s.state === "zero" ? "0" : STATE_LABEL[s.state]}</span>;
}

/** Per channel: for every figure, either the number, a real zero, or the reason there isn't one. Zero is never used as a placeholder. */
export function Availability({ rows, accounts, sample }: { rows: ChannelRow[]; accounts: Acc[]; sample: boolean }) {
  const channels = [...new Set([...rows.map((r) => r.channel), ...accounts.filter((a) => a.channel && !a.settings?.demo).map((a) => a.channel!)])];
  if (!channels.length) return null;
  return (
    <Card>
      <CardHeader title="What each channel can report"
        description={<>Same period, per channel. “Not provided” means the channel&apos;s adapter doesn&apos;t supply that figure; it is not a zero. “No data yet” means supported but nothing collected.{sample && " Values here are sample data."}</>} />
      <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-[13px] text-[var(--text-subtle)]">
              <th className="pb-2 font-normal">Channel</th><th className="pb-2 text-right font-normal">Posts</th>
              {COLS.map((c) => <th key={c.key} className="pb-2 text-right font-normal">{c.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {channels.map((ch) => {
              const row = rows.find((r) => r.channel === ch);
              return (
                <tr key={ch} className="transition-colors duration-[var(--dur)] hover:bg-[var(--bg)]">
                  <td className="py-2.5 pr-3 font-medium"><span className="inline-flex items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(ch) }} /><span className="capitalize">{CHANNEL_CAPABILITIES[ch]?.label ?? ch}</span></span></td>
                  <td className="tabular py-2.5 text-right">{row ? row.current.posts : <span className="text-[var(--text-subtle)]">—</span>}</td>
                  {COLS.map((c) => <td key={c.key} className="py-2.5 pl-3 text-right"><StateCell s={colState(ch, c, row ? row.current[c.key] : null, accounts, sample)} /></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
