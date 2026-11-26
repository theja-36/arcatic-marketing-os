import { BRAND_RETENTION_DAYS, blocksDeletion, type SendMode } from "@arcatic/core";
import type { Db } from "@arcatic/database";

/**
 * Removes what people asked to delete: workspaces whose grace period has passed, and brands deleted
 * more than BRAND_RETENTION_DAYS ago. Files go first; rows are only removed once every file is gone,
 * so a storage failure is retried rather than leaving files nothing points to.
 * Nothing is removed unless the deployment sets DATA_PURGE_MODE=live.
 * Audit entries are kept (who did what, when) with their row contents and network details blanked.
 */
export interface PurgeResult { workspaces: number; brands: number; files: number; waiting: number; failed: number }

const PAGE = 1000;
const BLANK = { before: null, after: null, ip: null, user_agent: null };

type Res = { data: unknown; error: { message: string; code?: string } | null };
async function one<T>(q: PromiseLike<Res>): Promise<T> {
  const r = await q;
  if (r.error) throw new Error(`database ${r.error.code ?? "error"}`);
  return r.data as T;
}

async function listFiles(db: Db, bucket: string, prefix: string, out: string[]): Promise<void> {
  for (let offset = 0; ; offset += PAGE) {
    const r = await db.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (r.error) throw new Error(`could not list files in ${bucket}`);
    const entries = (r.data ?? []) as Array<{ name: string; id: string | null }>;
    for (const e of entries) {
      if (e.id === null) await listFiles(db, bucket, `${prefix}/${e.name}`, out);   // a folder
      else out.push(`${prefix}/${e.name}`);
    }
    if (entries.length < PAGE) return;
  }
}

async function removeFiles(db: Db, bucket: string, prefixes: string[], mode: SendMode): Promise<number> {
  const paths: string[] = [];
  for (const p of prefixes) await listFiles(db, bucket, p, paths);
  if (mode === "live") {
    for (let i = 0; i < paths.length; i += 100) {
      const r = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (r.error) throw new Error(`could not remove files from ${bucket}`);
    }
  }
  return paths.length;
}

export async function purgeDeleted(db: Db, mode: SendMode, now = new Date()): Promise<PurgeResult> {
  const res: PurgeResult = { workspaces: 0, brands: 0, files: 0, waiting: 0, failed: 0 };

  const due = await one<Array<{ id: string; workspace_id: string }>>(
    db.from("deletion_requests").select("id, workspace_id").is("purged_at", null).is("cancelled_at", null).lte("purge_after", now.toISOString()).limit(20));
  for (const req of due) {
    const ws = req.workspace_id;
    try {
      const sub = await one<{ plan_key: string; status: string } | null>(db.from("subscriptions").select("plan_key, status").eq("workspace_id", ws).maybeSingle());
      if (blocksDeletion(sub)) {
        res.waiting++;
        await one(db.from("deletion_requests").update({ last_error: "A paid plan is still active; cancel it first." }).eq("id", req.id));
        continue;
      }
      // claim it, so it can't be cancelled while files are being removed
      if (mode === "live") {
        const claimed = await one<unknown[]>(db.from("deletion_requests").update({ purge_started_at: now.toISOString() }).eq("id", req.id).is("cancelled_at", null).select("id"));
        if (!claimed.length) continue;
      }
      const services = await one<Array<{ id: string }>>(db.from("service_requests").select("id").eq("workspace_id", ws));
      res.files += await removeFiles(db, "media", [ws], mode);
      res.files += await removeFiles(db, "service-files", services.map((s) => s.id), mode);
      if (mode !== "live") { res.waiting++; continue; }
      await one(db.from("workspaces").delete().eq("id", ws));
      // after the delete: its triggers write audit rows holding the removed records
      await one(db.from("audit_logs").update(BLANK).eq("workspace_id", ws));
      await one(db.from("deletion_requests").update({ purged_at: now.toISOString(), last_error: null }).eq("id", req.id));
      res.workspaces++;
    } catch (e) {
      res.failed++;
      await db.from("deletion_requests").update({ last_error: e instanceof Error ? e.message.slice(0, 300) : "failed" }).eq("id", req.id);
    }
  }

  const cutoff = new Date(now.getTime() - BRAND_RETENTION_DAYS * 86_400_000).toISOString();
  const brands = await one<Array<{ id: string; workspace_id: string }>>(
    db.from("brands").select("id, workspace_id").lte("deleted_at", cutoff).limit(20));
  for (const b of brands) {
    try {
      const services = await one<Array<{ id: string }>>(db.from("service_requests").select("id").eq("workspace_id", b.workspace_id).eq("brand_id", b.id));
      res.files += await removeFiles(db, "media", [`${b.workspace_id}/${b.id}`], mode);
      res.files += await removeFiles(db, "service-files", services.map((s) => s.id), mode);
      if (mode !== "live") { res.waiting++; continue; }
      // these two have a brand id but no cascade
      await one(db.from("performance_metrics").delete().eq("workspace_id", b.workspace_id).eq("brand_id", b.id));
      await one(db.from("analytics_events").delete().eq("workspace_id", b.workspace_id).eq("brand_id", b.id));
      await one(db.from("brands").delete().eq("workspace_id", b.workspace_id).eq("id", b.id));
      for (const column of ["after->>brand_id", "before->>brand_id"]) await one(db.from("audit_logs").update(BLANK).eq("workspace_id", b.workspace_id).eq(column, b.id));
      await one(db.from("audit_logs").update(BLANK).eq("workspace_id", b.workspace_id).eq("entity_type", "brands").eq("entity_id", b.id));
      res.brands++;
    } catch (e) {
      res.failed++;
      console.warn(JSON.stringify({ level: "warn", msg: "Brand purge failed; it will be retried", brandId: b.id, error: e instanceof Error ? e.message : "failed" }));
    }
  }

  if (res.workspaces || res.brands || res.waiting || res.failed) console.log(JSON.stringify({ level: "info", msg: "data purge", mode, ...res }));
  return res;
}
