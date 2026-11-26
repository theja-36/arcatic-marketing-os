/**
 * What each channel can actually give Arcatic: which metrics, and what is possible with comments.
 *
 * Sources (read 2026-11-19, local `postiz-app-main` checkout, `libraries/nestjs-libraries/src/integrations/social/*.provider.ts`):
 *  - metrics: the `analytics()` / `postAnalytics()` implementations of each provider. A provider without one gives NO metrics through Postiz.
 *  - replying: the optional `comment()` method (publishes a reply/comment as the connected account).
 *  - reading comments: Postiz has NO method that reads incoming comments. Arcatic has not built a direct provider integration either,
 *    so no channel can sync comments automatically today ("not_integrated"). Direct integrations also need each platform's app review
 *    and permissions, which cannot be assumed (docs/28 §3, G3).
 * Metric keys are Arcatic's normalised names (performance_metrics). "unsupported" means the adapter does not provide it, not that the value is zero.
 */
export const METRIC_KEYS = ["impressions", "reach", "video_views", "engagements", "likes", "comments", "shares", "saves", "clicks", "followers"] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export type ReplySupport = "via_postiz" | "unsupported";
export interface ChannelCapability {
  channel: string;
  label: string;
  /** metrics the adapter returns for the connected account */
  metrics: ReadonlyArray<MetricKey>;
  /** the adapter also has per-post metrics */
  postMetrics: boolean;
  /** how the provider names/limits what it returns, in plain words */
  metricNote: string;
  commentsRead: "not_integrated";
  reply: ReplySupport;
  commentsNote: string;
}

export const CHANNEL_CAPABILITIES: Readonly<Record<string, ChannelCapability>> = {
  instagram: { channel: "instagram", label: "Instagram", metrics: ["reach", "video_views", "likes", "comments", "shares", "saves", "followers"], postMetrics: true,
    metricNote: "Account reach and followers per day; likes, views, comments, shares, saves and replies as totals. No impressions or link clicks from this adapter.", commentsRead: "not_integrated", reply: "via_postiz", commentsNote: "Replies can be published as the connected account; incoming comments are not read yet." },
  facebook: { channel: "facebook", label: "Facebook", metrics: ["reach", "video_views", "engagements", "followers"], postMetrics: true,
    metricNote: "Page media views (unique and total), post engagements and daily follows. Per-post: reactions and clicks. The source notes Meta retired the older page impression/reach metrics (2026-06-15), so \"reach\" here means unique media views.", commentsRead: "not_integrated", reply: "via_postiz", commentsNote: "Replies can be published as the connected page; incoming comments are not read yet." },
  linkedin: { channel: "linkedin", label: "LinkedIn", metrics: ["engagements", "comments", "shares", "clicks", "followers"], postMetrics: true,
    metricNote: "Company pages only: organic and paid follower gains, clicks, comments, shares, engagement, page views. Personal profiles have no analytics through this adapter.", commentsRead: "not_integrated", reply: "via_postiz", commentsNote: "Replies can be published as the connected account; incoming comments are not read yet." },
  x: { channel: "x", label: "X", metrics: ["impressions", "likes", "comments", "shares", "saves"], postMetrics: true,
    metricNote: "Impressions, likes, replies, reposts, quotes and bookmarks. Followers are not returned.", commentsRead: "not_integrated", reply: "via_postiz", commentsNote: "Replies can be published; Buffer documents that automated reply suggestions and some reads are limited by X's API, so expect the same constraints." },
  threads: { channel: "threads", label: "Threads", metrics: ["video_views", "likes", "comments", "shares"], postMetrics: true,
    metricNote: "Views, likes, replies, reposts and quotes.", commentsRead: "not_integrated", reply: "via_postiz", commentsNote: "Replies can be published as the connected account; incoming comments are not read yet." },
  tiktok: { channel: "tiktok", label: "TikTok", metrics: ["video_views", "likes", "comments", "shares", "followers"], postMetrics: true,
    metricNote: "Views, likes, comments, shares, followers, following and video counts.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Postiz has no reply method for TikTok." },
  youtube: { channel: "youtube", label: "YouTube", metrics: ["video_views", "likes", "comments", "followers"], postMetrics: true,
    metricNote: "Views, likes, comments, watch time and view duration, subscribers gained/lost.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Postiz has no reply method for YouTube." },
  pinterest: { channel: "pinterest", label: "Pinterest", metrics: ["impressions", "engagements", "saves", "clicks"], postMetrics: true,
    metricNote: "Impressions, engagement, saves, pin clicks and outbound clicks.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Postiz has no reply method for Pinterest." },
  gbp: { channel: "gbp", label: "Google Business Profile", metrics: ["impressions", "clicks"], postMetrics: true,
    metricNote: "Map impressions (desktop/mobile), website clicks, call clicks and direction requests.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Reviews and Q&A are not handled; Postiz has no reply method for Google Business Profile." },
  wordpress: { channel: "wordpress", label: "WordPress / blog", metrics: [], postMetrics: false,
    metricNote: "No social metrics. Website visits come from Matomo when it is connected.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Blog comments are not handled." },
  email: { channel: "email", label: "Email (Mautic)", metrics: [], postMetrics: false,
    metricNote: "Send, open and click counts come from Mautic when it is connected, not from a social adapter.", commentsRead: "not_integrated", reply: "unsupported", commentsNote: "Email replies are not handled." },
};

export const capabilityFor = (channel: string): ChannelCapability | undefined => CHANNEL_CAPABILITIES[channel];

export type MetricState =
  | { state: "value"; value: number }
  | { state: "zero" }                 // the source is connected, synced, supports it, and the value really is 0
  | { state: "no_data_yet" }          // supported and connected but nothing has been collected for the period
  | { state: "unsupported" }          // the adapter does not provide this metric
  | { state: "needs_reconnect" }      // the account exists but its permission/token needs renewing
  | { state: "no_source" };           // no (real) account connected for this channel

export interface AccountLite { status: string; enabled: boolean; last_synced_at: string | null; settings?: { demo?: boolean } | null }

/**
 * One cell of the analytics table. The point of this function is to keep four different situations apart:
 * "not provided", "no permission", "no data yet" and a genuine zero. Never collapse them into a bare 0.
 */
export function metricState(channel: string, metric: MetricKey, value: number | null | undefined, accounts: AccountLite[], opts: { sample?: boolean } = {}): MetricState {
  const cap = capabilityFor(channel);
  if (!cap || !cap.metrics.includes(metric)) return { state: "unsupported" };
  const usable = accounts.filter((a) => a.enabled);
  if (!usable.length && !opts.sample) return { state: "no_source" };
  if (!opts.sample && usable.every((a) => a.status === "refresh_needed" || a.status === "error")) return { state: "needs_reconnect" };
  if (value == null) return { state: "no_data_yet" };
  if (value === 0) return opts.sample || usable.some((a) => a.last_synced_at) ? { state: "zero" } : { state: "no_data_yet" };
  return { state: "value", value };
}

export const STATE_LABEL: Record<MetricState["state"], string> = {
  value: "", zero: "0", no_data_yet: "No data yet", unsupported: "Not provided", needs_reconnect: "Reconnect needed", no_source: "Not connected",
};
export const STATE_EXPLANATION: Record<Exclude<MetricState["state"], "value">, string> = {
  zero: "Collected and genuinely zero for this period.",
  no_data_yet: "The channel supports this metric, but nothing has been collected for the period yet.",
  unsupported: "This channel's adapter does not provide this metric, so it is never shown as zero.",
  needs_reconnect: "The connected account needs its permission or token renewed before metrics can be collected.",
  no_source: "No channel is connected, so there is nothing to measure.",
};
