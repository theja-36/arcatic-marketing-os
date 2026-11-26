import { estimateCostUsdMicros, type Tracer } from "@arcatic/ai";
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
