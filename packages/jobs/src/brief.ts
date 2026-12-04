import { BRIEF_TZ, composeBrief, fromDbError, zonedDate, zonedDayBounds, type Brief, type BriefFacts } from "@arcatic/core";
import type { Db } from "@arcatic/database";
import { brandAudience, createNotifier, type Notifier } from "./notifier.js";

/**
 * Daily brief: gathers a brand's facts from our own tables and composes the brief (core/brief).
 * Used by the API ("Refresh") and the worker (the schedule, which also tells the people who run the brand).
 */
const DAY = 86_400_000;
type Row = Record<string, any>;

async function q<T>(p: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const r = await p;
  if (r.error) throw fromDbError(r.error as never);
  return r.data as T;
}

export async function gatherBriefFacts(db: Db, a: { workspaceId: string; brandId: string; date?: string; now?: Date }): Promise<BriefFacts> {
  const now = a.now ?? new Date();
  const date = a.date ?? zonedDate(now);
  const { start, end } = zonedDayBounds(date);
  const iso = (d: Date) => d.toISOString();
  const scope = (x: any) => x.eq("workspace_id", a.workspaceId).eq("brand_id", a.brandId);   // eslint-disable-line @typescript-eslint/no-explicit-any

  const [brand, today, approvals, changes, failed, pub7, pubPrev7, next7, events, insights, comps, channels] = await Promise.all([
    q<Row>(db.from("brands").select("name, kit_completeness").eq("id", a.brandId).eq("workspace_id", a.workspaceId).single()),
    q<Row[]>(scope(db.from("schedules").select("publish_at, status, connected_account_id, content_items(title), connected_accounts(provider)")).gte("publish_at", iso(start)).lt("publish_at", iso(end)).neq("status", "cancelled").order("publish_at")),
    q<Row[]>(scope(db.from("approvals").select("id")).eq("status", "pending")),
    q<Row[]>(scope(db.from("content_items").select("id")).eq("status", "changes_requested")),
    q<Row[]>(scope(db.from("publishing_jobs").select("provider, content_items(title)")).eq("status", "failed").gte("updated_at", iso(new Date(now.getTime() - 2 * DAY))).order("updated_at", { ascending: false }).limit(5)),
    q<Row[]>(scope(db.from("publishing_jobs").select("id")).eq("status", "published").gte("published_at", iso(new Date(now.getTime() - 7 * DAY)))),
    q<Row[]>(scope(db.from("publishing_jobs").select("id")).eq("status", "published").gte("published_at", iso(new Date(now.getTime() - 14 * DAY))).lt("published_at", iso(new Date(now.getTime() - 7 * DAY)))),
    q<Row[]>(scope(db.from("schedules").select("id")).in("status", ["scheduled", "queued"]).gte("publish_at", iso(now)).lt("publish_at", iso(new Date(now.getTime() + 7 * DAY)))),
    q<Row[]>(db.from("seasonal_events").select("name, on_date, kind").or(`workspace_id.is.null,workspace_id.eq.${a.workspaceId}`).gte("on_date", date).lte("on_date", zonedDate(new Date(now.getTime() + 21 * DAY))).order("on_date").limit(8)),
    q<Row[]>(scope(db.from("insights").select("title, body")).eq("status", "new").order("created_at", { ascending: false }).limit(3)),
    q<Row[]>(scope(db.from("competitors").select("name, status, analyzed_at"))),
    q<Row[]>(db.from("publishing_connections").select("id").eq("workspace_id", a.workspaceId).eq("status", "active").limit(1)),
  ]);

  const dayNum = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
  const weekAgo = now.getTime() - 7 * DAY;
  return {
    brandName: brand.name, date, base: `/w/${a.workspaceId}/b/${a.brandId}`,
    today: today.map((s) => ({ at: s.publish_at, channel: s.connected_accounts?.provider ?? "", title: s.content_items?.title ?? "", status: s.status })),
    pendingApprovals: approvals.length, changesRequested: changes.length,
    failedPublishes: failed.map((j) => ({ title: j.content_items?.title ?? "Untitled post", channel: j.provider })),
    publishedLast7: pub7.length, publishedPrev7: pubPrev7.length, scheduledNext7: next7.length,
    upcoming: events.map((e) => ({ name: e.name, onDate: e.on_date, kind: e.kind, daysAway: dayNum(e.on_date) - dayNum(date) })),
    insights: insights.map((i) => ({ title: String(i.title).replace(/\.$/, ""), body: i.body })),
    competitors: {
      tracked: comps.length, analysed: comps.filter((c) => c.status === "ready").length,
      recentlyAnalysed: comps.filter((c) => c.analyzed_at && Date.parse(c.analyzed_at) >= weekAgo).map((c) => c.name),
    },
    hasConnectedChannel: channels.length > 0,
    kitScore: brand.kit_completeness ? Number(brand.kit_completeness) : null,
  };
}

/** Builds and stores (or replaces) the brief for one brand and day. */
export async function generateBrief(db: Db, a: { workspaceId: string; brandId: string; date?: string; now?: Date; source: "schedule" | "user"; userId?: string | null }) {
  const facts = await gatherBriefFacts(db, a);
  const brief = composeBrief(facts);
  const row = await q<Row>(db.from("daily_briefs").upsert({
    workspace_id: a.workspaceId, brand_id: a.brandId, brief_date: facts.date, headline: brief.headline, sections: brief.sections, stats: brief.stats,
    source: a.source, generated_by: a.userId ?? null,
  }, { onConflict: "brand_id,brief_date" }).select("id, brief_date, headline, sections, stats, source, created_at, updated_at").single());
  return { row, brief, facts };
}

export function createBriefActivities(deps: { db: Db; notifier?: Notifier; appUrl?: string; now?: () => Date }) {
  const { db } = deps;
  const notifier = deps.notifier ?? createNotifier({ db, appUrl: deps.appUrl });
  return {
    /** Brands that should get a brief: active, not deleted, brief not switched off. */
    async listBriefBrands(): Promise<Array<{ workspaceId: string; brandId: string }>> {
      const brands = await q<Row[]>(db.from("brands").select("id, workspace_id").eq("status", "active").is("deleted_at", null).limit(5000));
      const off = await q<Row[]>(db.from("brief_settings").select("brand_id").eq("enabled", false));
      const skip = new Set(off.map((o) => o.brand_id));
      return brands.filter((b) => !skip.has(b.id)).map((b) => ({ workspaceId: b.workspace_id, brandId: b.id }));
    },
    /** Builds today's brief and tells the owners and admins once. One brand failing never stops the rest. */
    async buildBrief(a: { workspaceId: string; brandId: string }): Promise<{ ok: boolean; notified: number }> {
      try {
        const { row, brief, facts } = await generateBrief(db, { ...a, now: deps.now?.(), source: "schedule" });
        const cfg = (await q<Row | null>(db.from("brief_settings").select("send_email").eq("brand_id", a.brandId).maybeSingle())) ?? {};
        const admins = await q<Row[]>(db.from("workspace_members").select("user_id").eq("workspace_id", a.workspaceId).eq("status", "active").in("role", ["owner", "admin"]));
        // only those who can open this brand's brief: a brand-restricted admin of another brand gets nothing
        const allowed = new Set((await brandAudience(db, [a.workspaceId], [a.brandId], "analytics.read"))(a.workspaceId, a.brandId));
        const members = admins.filter((m) => allowed.has(m.user_id));
        const link = `${facts.base}/brief`;
        const text = [`${facts.brandName}: ${brief.headline}`, ...brief.sections.flatMap((s) => [`\n${s.title}`, ...s.items.map((i) => `- ${i.text}`)]), `\nOpen it: ${deps.appUrl ?? ""}${link}`].join("\n");
        const reports = await notifier.send(members.map((m) => ({
          to: { userId: m.user_id, audience: "customer" as const, workspaceId: a.workspaceId },
          dedupeKey: `brief:${a.brandId}:${row.brief_date}`,
          notice: { kind: "daily_brief", title: `${facts.brandName}: ${brief.headline}`.slice(0, 200), body: brief.sections[0]?.items[0]?.text ?? "", link, pushLink: link, email: cfg.send_email ? { subject: `Your brief for ${facts.brandName}, ${row.brief_date}`, text } : null },
        })));
        return { ok: true, notified: reports.length };
      } catch (e) {
        console.warn(JSON.stringify({ level: "warn", msg: "daily brief failed", brandId: a.brandId, error: String((e as Error).message ?? e) }));
        return { ok: false, notified: 0 };
      }
    },
  };
}
export type BriefActivities = ReturnType<typeof createBriefActivities>;
export { BRIEF_TZ };
export type { Brief };
