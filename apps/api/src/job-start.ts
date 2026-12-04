import { randomUUID } from "node:crypto";
import { AppError, fromDbError, type Estimate } from "@arcatic/core";
import { ledger } from "@arcatic/database";
import type { JobStarter } from "@arcatic/jobs";
import { aiCreditCost, byoConnected } from "@arcatic/jobs/ai-settings";
import type { Context } from "hono";
import type { ApiDeps, AppEnv } from "./types.js";
import { assertCanSpend } from "./routes/billing.js";
import { providerRows, requiredProvider } from "./providers.js";
import { DEFAULT_LIMITS, enforce } from "./middleware/rate-limit.js";

type JobRow = { id: string; kind: string; status: string };

/**
 * How long a job's credit hold lives. It must outlast the workflow: billing maintenance expires an
 * old hold, an expired hold can't be settled, and the finished work would then end "failed" and free.
 * Worst-case run time per kind (Temporal startToClose × attempts in jobs/workflows), plus slack for a
 * backed-up queue. A long TTL costs nothing for lost jobs: reconcileStuckJobs releases their holds.
 */
const QUEUE_SLACK_HOURS = 6;
const RUN_HOURS: Array<[prefix: string, hours: number]> = [
  ["ingest.media", 14],   // transcription 4 h × 3 attempts, then indexing and the summary
  ["ingest.crawl", 14],   // ≤ 2 h polling the crawl, then up to 200 pages indexed 4 at a time
  ["render.", 4],         // renderer 90 min × 2 attempts
  ["generate.image", 4], ["generate.product_photo", 4],   // GPU 60 min × 3 attempts
  ["repurpose", 3], ["brand.extract", 3],
];
export function holdTtlSeconds(kind: string): number {
  const run = RUN_HOURS.find(([p]) => kind.startsWith(p))?.[1] ?? 2;
  return (run + QUEUE_SLACK_HOURS) * 3600;
}

/**
 * Refuses work whose provider isn't configured. Routes that save a record before starting a job
 * call this first, so a refused request leaves nothing behind.
 */
export async function assertProvider(deps: ApiDeps, kind: string, workspaceId: string): Promise<void> {
  const need = requiredProvider(kind);
  if (need === "ai" && deps.providers && !deps.providers.ai && (await byoConnected(deps.serviceDb(), workspaceId))) return;   // its own account
  if (need && deps.providers && !deps.providers[need]) {
    const row = providerRows(process.env, null).find((r) => r.key === need);
    throw new AppError("not_configured", `${row?.label ?? need} is not configured in this environment, so this can't run. ${row?.setup ?? ""}`.trim(), { details: { provider: need } });
  }
}

/**
 * The one way the API starts paid background work:
 * replay check → reserve credits (idempotent) → job row → Temporal start (workflowId = job id).
 * If the start fails, credits are released and the job is marked failed.
 */
export async function startCostedJob(
  deps: ApiDeps,
  c: Context<AppEnv>,
  opts: {
    idempotencyKey: string;
    kind: string;
    brandId?: string;
    input: Record<string, unknown>;
    cost: Estimate;
    extra?: Record<string, unknown>;
    start: (starter: JobStarter, args: { jobId: string; reservationId?: string; chargeCredits: number }) => Promise<unknown>;
  },
): Promise<{ job: JobRow; credits: { reserved: number; estimate: number } | null; replay: boolean }> {
  const ws = c.get("workspaceId");
  const svc = deps.serviceDb();
  const p = c.get("principal");
  const existing = async () => {
    const r = await svc.from("generation_jobs").select("id, kind, status").eq("workspace_id", ws).eq("idempotency_key", opts.idempotencyKey).maybeSingle();
    if (r.error) throw fromDbError(r.error);
    return r.data as JobRow | null;
  };

  const prior = await existing();
  if (prior) return { job: prior, credits: null, replay: true };   // replays are free: they start nothing
  enforce(c, c.get("limiter"), `j:${ws}`, (deps.rateLimits ?? DEFAULT_LIMITS).jobStarts);
  await assertProvider(deps, opts.kind, ws);   // refuse up front: no credits held, no job row
  if (opts.cost.max > 0) await assertCanSpend(deps, ws);   // trial ended / overdue / cancelled → no new paid work
  // on the workspace's own AI account only the platform fee is charged, if there is one
  const usesAi = requiredProvider(opts.kind) === "ai";
  const priced = usesAi ? await aiCreditCost(svc, ws, opts.cost) : { cost: opts.cost, mode: "managed" as const };
  const cost = priced.cost;

  const jobId = randomUUID();
  const reservation = cost.max > 0
    ? await ledger.reserve(svc, { workspaceId: ws, amount: cost.max, idempotencyKey: `job:${opts.idempotencyKey}`, jobId, reason: opts.kind, ttlSeconds: holdTtlSeconds(opts.kind) })
    : null;

  const ins = await svc.from("generation_jobs").insert({
    id: jobId,
    workspace_id: ws,
    brand_id: opts.brandId ?? null,
    kind: opts.kind,
    input: opts.input,
    idempotency_key: opts.idempotencyKey,
    requested_by: p.kind === "user" ? p.userId : null,
    credit_reservation_id: reservation?.id ?? null,
    estimated_credits: cost.estimate,
    ...opts.extra,
  }).select("id, kind, status").single();
  if (ins.error?.code === "23505") return { job: (await existing())!, credits: null, replay: true };
  if (ins.error) throw fromDbError(ins.error);

  if (usesAi) {
    // who asked for model work, on whose account; a failure to note it doesn't lose the job
    const noted = await svc.from("audit_logs").insert({
      workspace_id: ws, actor_id: p.kind === "user" ? p.userId : null, actor_type: p.kind === "user" ? "user" : "api_key",
      action: "ai.requested", entity_type: "generation_jobs", entity_id: jobId, after: { kind: opts.kind, mode: priced.mode, creditsHeld: reservation ? cost.max : 0 },
    });
    if (noted.error) console.warn(JSON.stringify({ level: "warn", msg: "AI request was not written to the audit log", jobId, code: noted.error.code ?? null }));
  }

  try {
    await opts.start(await deps.jobs(), { jobId, reservationId: reservation?.id, chargeCredits: cost.estimate });
  } catch (e) {
    if (!(e instanceof Error && e.name === "WorkflowExecutionAlreadyStartedError")) {
      if (reservation) await ledger.release(svc, reservation.id, "start_failed").catch(() => undefined);
      await svc.from("generation_jobs").update({ status: "failed", error: { code: "upstream_error", message: "Could not start job", retryable: true } }).eq("id", jobId);
      throw new AppError("upstream_error", "Job queue unavailable; no credits were charged.", { cause: e });
    }
  }
  return { job: ins.data as JobRow, credits: reservation ? { reserved: cost.max, estimate: cost.estimate } : null, replay: false };
}
