import type { Db } from "@arcatic/database";
import { fromDbError } from "@arcatic/core";

/**
 * Operator view of background work: what is waiting, what is stuck and what failed recently
 * (the dead letters). Ids, kinds and error codes only; no customer content.
 * `healthy: false` with `alerts` is what an external monitor should watch.
 */
const STUCK_AFTER_MS = 30 * 60_000;
const LIMIT = 100;
type Err = { code?: unknown } | string | null | undefined;
const code = (e: Err) => (e && typeof e === "object" && typeof e.code === "string" ? e.code : e ? "error" : null);

export async function queueHealth(db: Db, now = Date.now()) {
  const idle = new Date(now - STUCK_AFTER_MS).toISOString();
  const day = new Date(now - 86_400_000).toISOString();
  async function rows<T>(q: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T[]> {
    const r = await q;
    if (r.error) throw fromDbError(r.error);
    return (r.data ?? []) as T[];
  }
  type Job = { id: string; workspace_id: string; kind: string; status: string; updated_at: string; error: Err };
  type Publish = { id: string; workspace_id: string; provider: string; status: string; updated_at: string; error: Err; attempts: number };
  type Deletion = { id: string; workspace_id: string; purge_after: string; last_error: string | null };
  const cols = "id, workspace_id, kind, status, updated_at, error";
  const [stuck, failed, publishFailed, deletions] = await Promise.all([
    rows<Job>(db.from("generation_jobs").select(cols).in("status", ["queued", "running", "cancelling"]).lte("updated_at", idle).order("updated_at", { ascending: true }).limit(LIMIT)),
    rows<Job>(db.from("generation_jobs").select(cols).eq("status", "failed").gte("updated_at", day).order("updated_at", { ascending: false }).limit(LIMIT)),
    rows<Publish>(db.from("publishing_jobs").select("id, workspace_id, provider, status, updated_at, error, attempts").eq("status", "failed").gte("updated_at", day).order("updated_at", { ascending: false }).limit(LIMIT)),
    rows<Deletion>(db.from("deletion_requests").select("id, workspace_id, purge_after, last_error").is("purged_at", null).is("cancelled_at", null).lte("purge_after", new Date(now - 86_400_000).toISOString()).limit(LIMIT)),
  ]);
  const job = (j: Job) => ({ id: j.id, workspaceId: j.workspace_id, kind: j.kind, status: j.status, since: j.updated_at, errorCode: code(j.error) });
  const alerts: string[] = [];
  if (stuck.length) alerts.push(`${stuck.length} job(s) have not moved for 30 minutes`);
  if (failed.length >= 10) alerts.push(`${failed.length} jobs failed in the last 24 hours`);
  if (publishFailed.length) alerts.push(`${publishFailed.length} publish(es) failed in the last 24 hours`);
  if (deletions.length) alerts.push(`${deletions.length} deletion(s) are more than a day overdue`);
  return {
    healthy: alerts.length === 0, alerts, truncatedAt: LIMIT,
    stuck: stuck.map(job), failed: failed.map(job),
    publishFailed: publishFailed.map((p) => ({ id: p.id, workspaceId: p.workspace_id, provider: p.provider, since: p.updated_at, attempts: p.attempts, errorCode: code(p.error) })),
    overdueDeletions: deletions.map((d) => ({ id: d.id, workspaceId: d.workspace_id, due: d.purge_after, reason: d.last_error })),
  };
}
