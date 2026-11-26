/**
 * A job row can be left "running" for ever if its workflow is terminated, times out or the final
 * bookkeeping never runs — and its credit hold stays with it. This compares such rows with Temporal
 * (workflow id = job id) and closes the ones whose workflow is really gone.
 */
import { ledger, jobsRepo, type Db } from "@arcatic/database";
import { fromDbError, type JobStatus } from "@arcatic/core";

export type WorkflowState = "running" | "closed" | "missing";

const MIN_IDLE_MS = 10 * 60_000;
/** Queued rows may legitimately wait for a parent workflow to start them (campaign and repurpose batches). */
const QUEUED_GRACE_MS = 6 * 3600_000;

interface Row { id: string; status: JobStatus; credit_reservation_id: string | null; updated_at: string; created_at: string }

export async function reconcileStuckJobs(db: Db, workflowState: (jobId: string) => Promise<WorkflowState>, now = Date.now()): Promise<{ failed: number; cancelled: number }> {
  const res = await db.from("generation_jobs").select("id, status, credit_reservation_id, updated_at, created_at")
    .in("status", ["queued", "running", "cancelling"]).lte("updated_at", new Date(now - MIN_IDLE_MS).toISOString())
    .order("updated_at", { ascending: true }).limit(100);
  if (res.error) throw fromDbError(res.error);
  const out = { failed: 0, cancelled: 0 };
  for (const job of (res.data ?? []) as Row[]) {
    if (job.status === "queued" && now - Date.parse(job.created_at) < QUEUED_GRACE_MS) continue;
    const state = await workflowState(job.id);   // throws when Temporal is unreachable: then nothing is changed
    if (state === "running") continue;
    const status = job.status === "cancelling" ? "cancelled" : "failed";
    const error = { code: "upstream_error", message: "The job stopped unexpectedly. No credits were charged; you can run it again.", retryable: true };
    // only if the row hasn't moved since we read it
    const upd = await db.from("generation_jobs").update({ status, ...(status === "failed" && { error }) }).eq("id", job.id).eq("status", job.status).select("id");
    if (upd.error) throw fromDbError(upd.error);
    if (!(upd.data as unknown[] | null)?.length) continue;
    if (job.credit_reservation_id) {
      try {
        await ledger.release(db, job.credit_reservation_id, "job_lost");
      } catch (e) {
        // already settled (the work ran but its status was never written) or the database failed: don't claim it was free
        console.warn(JSON.stringify({ level: "warn", msg: "Could not release the hold of a lost job", jobId: job.id, error: String(e) }));
        if (status === "failed") {
          const fix = await db.from("generation_jobs").update({ error: { ...error, message: "The job stopped unexpectedly. Check your credit history before running it again.", retryable: false } }).eq("id", job.id);
          if (fix.error) throw fromDbError(fix.error);
        }
      }
    }
    await jobsRepo.event(db, job.id, "error", `Reconciled: workflow ${state}`, { previous: job.status });
    console.warn(JSON.stringify({ level: "warn", msg: "Closed a stuck job", jobId: job.id, was: job.status, now: status, workflow: state }));
    out[status]++;
  }
  return out;
}
