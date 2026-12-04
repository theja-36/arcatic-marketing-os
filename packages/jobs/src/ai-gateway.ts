/**
 * Every model call the worker makes goes through here. For OpenRouter it picks the account and
 * the model, enforces the token, request and spending limits before anything is sent, queues for
 * the free-model rate limit, and backs off when asked to. Other services are passed straight through.
 */
import { Context } from "@temporalio/activity";
import { OpenRouterProvider, llmConfig, type LlmProvider, type StructuredRequest, type Tracer } from "@arcatic/ai";
import { AI_TASK_LABELS, AppError, isFreeModelId, taskForTemplate, type AiMode, type ModelSpec } from "@arcatic/core";
import { decryptSecret, jobsRepo, type Db } from "@arcatic/database";
import { aiKeyAad, aiLimitsFromEnv, pickRoute, readAiConnection, readModelRoutes, requestBucket, startOfUtcDay, type AiLimits } from "./ai-settings.js";
import { assertMonthlyLimit, type SpendLimits } from "./ai-usage.js";

export interface GatewayHooks {
  /** tells whoever is watching the job why it is waiting */
  waiting(jobId: string | undefined, message: string): Promise<void>;
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  /** keeps a long call alive and lets a cancellation reach it */
  keepAlive(): { signal?: AbortSignal; stop(): void };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cancelled = () => new AppError("upstream_error", "Cancelled.", { retryable: false });

/** The real ones; outside a Temporal activity (scripts, tests) heartbeats simply do nothing. */
export function activityHooks(db: Db): GatewayHooks {
  const context = () => { try { return Context.current(); } catch { return null; } };
  return {
    async waiting(jobId, message) {
      context()?.heartbeat();
      if (jobId && UUID.test(jobId)) await jobsRepo.event(db, jobId, "retry", message).catch(() => undefined);
    },
    sleep(ms, signal) {
      return new Promise<void>((resolve, reject) => {
        const beat = setInterval(() => context()?.heartbeat(), 5000);
        const done = (err?: Error) => { clearTimeout(timer); clearInterval(beat); signal?.removeEventListener("abort", onAbort); err ? reject(err) : resolve(); };
        const onAbort = () => done(cancelled());
        const timer = setTimeout(() => done(), ms);
        if (signal?.aborted) return onAbort();
        signal?.addEventListener("abort", onAbort);
      });
    },
    keepAlive() {
      const ctx = context();
      const beat = setInterval(() => ctx?.heartbeat(), 5000);
      return { signal: ctx?.cancellationSignal, stop: () => clearInterval(beat) };
    },
  };
}

/** A cautious guess before sending: about one token per three bytes, which also holds for Telugu. */
export function estimateInputTokens(req: Pick<StructuredRequest<never>, "system" | "user" | "images">): number {
  return Math.ceil(Buffer.byteLength(req.system + req.user, "utf8") / 3) + (req.images?.length ?? 0) * 1500;
}

export interface GatewayOptions {
  db: Db;
  env: Record<string, string | undefined>;
  /** the configured non-OpenRouter service (or the one that refuses because nothing is configured) */
  fallback: LlmProvider;
  encryptionKey?: string;
  tracer?: Tracer;
  monthly?: SpendLimits;
  hooks?: GatewayHooks;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

export function createAiGateway(o: GatewayOptions): LlmProvider {
  const limits = aiLimitsFromEnv(o.env);
  const hooks = o.hooks ?? activityHooks(o.db);
  const now = o.now ?? (() => new Date());
  // Paid calls let through but not yet in ai_usage (their cost is written only after the reply), by run and by day.
  // Counting them stops calls running at the same time on this worker from all passing one check.
  // (Other workers are not covered: that needs a reservation in the database.)
  const inFlight = new Map<string, number>();
  let releases = 0;
  const held = (key: string | null) => (key ? inFlight.get(key) ?? 0 : 0);
  const hold = (keys: Array<string | null>, micros: number) => {
    const ks = keys.filter((k): k is string => !!k);
    for (const k of ks) inFlight.set(k, held(k) + micros);
    let done = false;
    return () => {
      if (done) return;
      done = true;
      releases++;
      for (const k of ks) {
        const left = held(k) - micros;
        if (left > 0.5) inFlight.set(k, left); else inFlight.delete(k);
      }
    };
  };

  async function account(workspaceId: string): Promise<{ mode: AiMode; apiKey: string } | null> {
    const own = await readAiConnection(o.db, workspaceId);
    if (own) {
      try { return { mode: "byo", apiKey: decryptSecret(own.key_ciphertext, aiKeyAad(workspaceId), o.encryptionKey) }; }
      catch { throw new AppError("not_configured", "The connected OpenRouter key couldn't be read. Connect the account again in Settings → AI.", { retryable: false }); }
    }
    const cfg = llmConfig(o.env);
    return cfg?.provider === "openrouter" ? { mode: "managed", apiKey: cfg.apiKey } : null;
  }

  /** Checks the spending limits and holds this call's worst case until the returned release is called. */
  async function assertCanAfford(spec: ModelSpec, mode: AiMode, workspaceId: string, jobId: string | undefined, inputTokens: number, outputTokens: number): Promise<() => void> {
    if (isFreeModelId(spec.id)) return () => undefined;
    const refuse = (message: string) => new AppError("upstream_error", message, { retryable: false });
    if (!limits.allowPaid) throw refuse(`${spec.id} is a paid model and paid AI calls are switched off here.`);
    if (!Number.isFinite(spec.priceIn) || !Number.isFinite(spec.priceOut)) throw refuse(`No price is known for ${spec.id}, so the spending limits can't be applied.`);
    const worst = inputTokens * spec.priceIn + outputTokens * spec.priceOut;   // micro-dollars
    const day = startOfUtcDay(now());
    const runKey = jobId && UUID.test(jobId) ? `run:${jobId}` : null;
    const dayKey = mode === "byo" ? `day:${day}:byo:${workspaceId}` : `day:${day}:managed`;
    const total = async (filter: { jobId?: string; byoSince?: string }) => {
      let q = o.db.from("ai_usage").select("cost_usd_micros");
      q = filter.jobId ? q.eq("job_id", filter.jobId) : q.eq("workspace_id", workspaceId).eq("mode", "byo").gte("created_at", filter.byoSince!);
      const r = await q.limit(1000);
      if (r.error) throw new AppError("upstream_error", "AI spending couldn't be checked; try again shortly.", { retryable: true });
      return ((r.data ?? []) as Array<{ cost_usd_micros: number | null }>).reduce((a, b) => a + Number(b.cost_usd_micros ?? 0), 0);
    };
    for (let read = 1; ; read++) {
      const seen = releases;
      const run = runKey ? await total({ jobId }) : 0;
      let today: number;
      if (mode === "byo") today = await total({ byoSince: day });
      else {
        const r = await o.db.rpc("ai_spend_micros", { p_since: day, p_workspace: null });
        if (r.error || r.data === null) throw new AppError("upstream_error", "AI spending couldn't be checked; try again shortly.", { retryable: true });
        today = Number(r.data);
      }
      // a held call that finished while we read may have written its cost after our read: read again
      if (releases !== seen && read < 3) continue;
      // no await from here to the hold, so two calls on this worker can't both pass on the same totals
      if (run + held(runKey) + worst > limits.runSpendUsd * 1e6) throw refuse(`This request could cost more than the $${limits.runSpendUsd} limit for one run.`);
      if (today + held(dayKey) + worst > limits.dailySpendUsd * 1e6) throw refuse(`Today's AI spending limit of $${limits.dailySpendUsd} would be passed. It starts again at 00:00 UTC.`);
      return hold([runKey, dayKey], worst);
    }
  }

  return {
    async generateStructured(req) {
      const workspaceId = req.metadata.workspaceId;
      const jobId = req.metadata.jobId;
      const who = await account(workspaceId);
      if (!who) return o.fallback.generateStructured(req);

      const task = taskForTemplate(req.metadata.template);
      const route = pickRoute(await readModelRoutes(o.db, workspaceId), workspaceId, task, who.mode, o.env);
      if (!route) throw new AppError("not_configured", `No model is chosen for “${AI_TASK_LABELS[task].label}” yet. Choose one in Settings → AI.`, { retryable: false });
      const spec = route.spec;
      if (req.images?.length && spec.vision === false) throw new AppError("not_configured", `${spec.id} can't read pictures, so nothing was written. Choose a model that reads images in Settings → AI.`, { retryable: false });

      const inputTokens = estimateInputTokens(req);
      if (inputTokens > limits.maxInputTokens) throw new AppError("validation_failed", `This is too long to send to the model (about ${inputTokens} tokens; the limit is ${limits.maxInputTokens}).`);
      const maxTokens = Math.min(req.maxTokens ?? limits.maxOutputTokens, limits.maxOutputTokens);
      if (who.mode === "managed" && o.monthly) await assertMonthlyLimit(o.db, o.monthly, workspaceId, now());
      const release = await assertCanAfford(spec, who.mode, workspaceId, jobId, inputTokens, maxTokens);
      try {
        const provider = new OpenRouterProvider({ apiKey: who.apiKey, mode: who.mode, freeOnly: !limits.allowPaid, dataCollection: limits.dataCollection, tracer: o.tracer, fetchImpl: o.fetchImpl });
        const alive = hooks.keepAlive();
        const signal = alive.signal && req.signal ? AbortSignal.any([alive.signal, req.signal]) : req.signal ?? alive.signal;
        let waited = 0;
        const wait = async (ms: number, why: string, giveUp: string) => {
          if (waited + ms > limits.maxWaitMs) throw new AppError("rate_limited", giveUp, { retryable: false });
          waited += ms;
          await hooks.waiting(jobId, `${why} (about ${Math.ceil(ms / 1000)} s)`);
          await hooks.sleep(ms, signal);
        };
        const claim = async () => {
          for (;;) {
            if (signal?.aborted) throw cancelled();
            const r = await o.db.rpc("ai_claim_request", {
              p_bucket: requestBucket(who.mode, workspaceId), p_per_minute: isFreeModelId(spec.id) ? limits.perMinute : null, p_per_day: limits.perDay,
              p_job: jobId && UUID.test(jobId) ? jobId : null, p_per_job: limits.runRequests,
            });
            const c = r.data as { ok?: boolean; reason?: "minute" | "day" | "job"; wait_ms?: number } | null;
            if (r.error || !c) throw new AppError("upstream_error", "The request limits couldn't be checked, so nothing was sent.", { retryable: true });
            if (c.ok) return;
            if (c.reason === "day") throw new AppError("rate_limited", `Today's limit of ${limits.perDay} model requests is used up. It starts again at 00:00 UTC.`, { retryable: false });
            if (c.reason === "job") throw new AppError("upstream_error", `This run reached its limit of ${limits.runRequests} model requests.`, { retryable: false });
            await wait(c.wait_ms ?? 5000, `Waiting for the limit of ${limits.perMinute} requests a minute`, "The model queue is full. Try again in a few minutes.");
          }
        };

        try {
          let ranLong = false;
          for (let attempt = 0; ; ) {
            await claim();
            try {
              const res = await provider.generateStructured({ ...req, ...(spec.effort && { effort: spec.effort }), model: spec.id, maxTokens, signal, responseMode: spec.structured ? "json_schema" : "json_object", reasoning: spec.reasoning });
              // the draft records what was really sent
              return spec.effort && res.served ? { ...res, served: { ...res.served, effort: spec.effort } } : res;
            } catch (err) {
              // a free model sometimes loops until it runs out of room, and answers properly when asked again; a paid one would be charged twice
              if (!ranLong && isFreeModelId(spec.id) && err instanceof AppError && (err.details as { reason?: string } | undefined)?.reason === "length") {
                ranLong = true;
                await hooks.waiting(jobId, "The answer ran too long; asking once more");
                continue;
              }
              if (!(err instanceof AppError) || err.code !== "rate_limited") throw err;
              const ms = (err.details as { retryAfterMs?: number } | undefined)?.retryAfterMs ?? 5000 * 2 ** attempt;
              const giveUp = `The model service is limiting requests. Try again in about ${Math.max(1, Math.ceil(ms / 60_000))} minute(s).`;
              if (attempt >= 3) throw new AppError("rate_limited", giveUp, { retryable: false });
              await wait(ms, "The model service asked us to slow down", giveUp);
              attempt++;
            }
          }
        } finally {
          alive.stop();
        }
      } finally {
        // by now the cost is in ai_usage (or nothing was charged)
        release();
      }
    },
  };
}
