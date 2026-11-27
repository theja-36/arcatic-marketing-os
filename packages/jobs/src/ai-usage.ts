import { estimateCostUsdMicros, type LlmProvider, type Tracer } from "@arcatic/ai";
import { AppError } from "@arcatic/core";
import type { Db } from "@arcatic/database";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One row per billed model call, including calls whose output was rejected. No prompts or outputs. */
export function usageTracer(db: Db): Tracer {
  return {
    async record(e) {
      if (!e.usage) return;   // no response from the provider, nothing billed that we know of
      const r = await db.from("ai_usage").insert({
        workspace_id: e.workspaceId, job_id: e.jobId && UUID.test(e.jobId) ? e.jobId : null, template: e.template, model: e.model,
        input_tokens: e.usage.inputTokens, output_tokens: e.usage.outputTokens, cache_read_tokens: e.usage.cacheReadTokens, cache_write_tokens: e.usage.cacheWriteTokens,
        cost_usd_micros: estimateCostUsdMicros(e.model, e.usage), error: e.error ?? null,
        ...(e.served && { gateway: e.served.gateway, mode: e.served.mode, requested_model: e.served.requestedModel }),   // columns from migration 0031
      });
      if (r.error) console.warn(JSON.stringify({ level: "warn", msg: "AI usage was not recorded", template: e.template, code: r.error.code ?? null }));
    },
  };
}

/** Run several tracers; one failing doesn't stop the others. */
export function combineTracers(...tracers: Array<Tracer | null | undefined>): Tracer {
  return {
    async record(e) {
      await Promise.allSettled(tracers.filter((t): t is Tracer => !!t).map(async (t) => t.record(e)));
    },
  };
}

export interface SpendLimits { totalUsd?: number; workspaceUsd?: number }

export function spendLimitsFromEnv(env: NodeJS.ProcessEnv): SpendLimits {
  const read = (name: string) => {
    const raw = env[name]?.trim();
    if (!raw) return undefined;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number of US dollars (0 pauses AI)`);
    return n;
  };
  return { totalUsd: read("AI_MONTHLY_SPEND_LIMIT_USD"), workspaceUsd: read("AI_WORKSPACE_MONTHLY_SPEND_LIMIT_USD") };
}

/** Refuses once this calendar month's recorded cost (UTC) has reached a limit. Fails closed if it can't be read. */
export async function assertMonthlyLimit(db: Db, limits: SpendLimits, workspaceId: string, at: Date): Promise<void> {
  async function spent(since: string, workspace: string | null): Promise<number> {
    const r = await db.rpc("ai_spend_micros", { p_since: since, p_workspace: workspace });
    if (r.error || r.data === null || !Number.isFinite(Number(r.data))) throw new AppError("upstream_error", "AI spending couldn't be checked; try again shortly.", { retryable: true });
    return Number(r.data) / 1_000_000;
  }
  const refuse = (message: string) => new AppError("upstream_error", message, { retryable: false });
  const month = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1)).toISOString();
  if (limits.totalUsd !== undefined && (await spent(month, null)) >= limits.totalUsd) throw refuse("AI is paused: this installation has reached its monthly AI spending limit.");
  if (limits.workspaceUsd !== undefined && (await spent(month, workspaceId)) >= limits.workspaceUsd) throw refuse("AI is paused for this workspace: it has reached its monthly AI spending limit.");
}

/**
 * Refuses a model call once this calendar month's recorded cost (UTC) has reached a limit.
 * It checks before each call, so calls already running can take the total slightly past it.
 * It fails closed: if spending can't be read, or the model has no known price, nothing is sent.
 * This is a backstop; also set a spend limit on the provider account.
 */
export function withSpendLimit(llm: LlmProvider, db: Db, limits: SpendLimits, now: () => Date = () => new Date()): LlmProvider {
  if (limits.totalUsd === undefined && limits.workspaceUsd === undefined) return llm;
  return {
    async generateStructured(req) {
      if (estimateCostUsdMicros(req.model, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }) === null) {
        throw new AppError("upstream_error", `AI is paused: no price is known for ${req.model}, so the spending limit can't be applied.`, { retryable: false });
      }
      await assertMonthlyLimit(db, limits, req.metadata.workspaceId, now());
      return llm.generateStructured(req);
    },
  };
}
