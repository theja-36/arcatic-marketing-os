/**
 * Search embeddings from OpenRouter, when the installation has chosen a model for them in the
 * admin table. Read once at start-up: vectors from different models can't be compared, so a
 * change means restarting and indexing the library again. Always the installation's key (also
 * for workspaces with their own account), free models only, same data-collection and request
 * limits as other calls. A refusal leaves search on keywords.
 */
import { llmConfig, openRouterRequest } from "@arcatic/ai";
import { AppError, isFreeModelId } from "@arcatic/core";
import type { Db } from "@arcatic/database";
import { EMBEDDING_DIMS, type Embedder, type EmbedKind } from "@arcatic/integrations";
import { aiLimitsFromEnv, type AiLimits } from "./ai-settings.js";

const BATCH = 32;
const tokens = (s: string) => Math.ceil(Buffer.byteLength(s, "utf8") / 3);
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) return reject(new AppError("upstream_error", "Cancelled.", { retryable: false }));
  const t = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); reject(new AppError("upstream_error", "Cancelled.", { retryable: false })); }, { once: true });
});

/** Pieces no larger than the batch size or the per-request token limit. */
export function embedBatches(texts: string[], maxTokens: number): string[][] {
  const out: string[][] = [];
  let size = 0;
  for (const t of texts) {
    const n = tokens(t);
    if (n > maxTokens) throw new AppError("validation_failed", `A passage is too long to index (about ${n} tokens; the limit is ${maxTokens}).`);
    const last = out.at(-1);
    if (!last || last.length >= BATCH || size + n > maxTokens) { out.push([t]); size = n; }
    else { last.push(t); size += n; }
  }
  return out;
}

class OpenRouterEmbedder implements Embedder {
  constructor(readonly model: string, private readonly db: Db, private readonly apiKey: string, private readonly limits: AiLimits, private readonly fetchImpl?: typeof fetch) {}

  private async claim(kind: EmbedKind, signal?: AbortSignal) {
    let waited = 0;
    for (;;) {
      const r = await this.db.rpc("ai_claim_request", { p_bucket: "managed", p_per_minute: this.limits.perMinute, p_per_day: this.limits.perDay, p_job: null, p_per_job: this.limits.runRequests });
      const c = r.data as { ok?: boolean; reason?: string; wait_ms?: number } | null;
      if (r.error || !c) throw new AppError("upstream_error", "The request limits couldn't be checked, so nothing was sent.", { retryable: true });
      if (c.ok) return;
      // a person is waiting on a search; indexing can queue
      const ms = c.wait_ms ?? 5000;
      if (c.reason !== "minute" || kind === "query" || waited + ms > this.limits.maxWaitMs) throw new AppError("rate_limited", "The model request limit is used up for now.", { retryable: false });
      waited += ms;
      await sleep(ms, signal);
    }
  }

  async embed(texts: string[], kind: EmbedKind, signal?: AbortSignal) {
    const out: number[][] = [];
    for (const input of embedBatches(texts, this.limits.maxInputTokens)) {
      await this.claim(kind, signal);
      const r = await openRouterRequest("/embeddings", {
        apiKey: this.apiKey, signal, fetchImpl: this.fetchImpl, timeoutMs: 60_000,
        body: { model: this.model, input, dimensions: EMBEDDING_DIMS, provider: { data_collection: this.limits.dataCollection, max_price: { prompt: 0, completion: 0 } } },
      }) as { data?: Array<{ index: number; embedding: number[] }> };
      const vectors = [...(r.data ?? [])].sort((a, b) => a.index - b.index).map((d) => d.embedding);
      if (vectors.length !== input.length || vectors.some((v) => v.length !== EMBEDDING_DIMS)) {
        throw new AppError("upstream_error", `${this.model} didn't return ${EMBEDDING_DIMS} numbers per passage.`, { retryable: false });
      }
      out.push(...vectors);
    }
    return out;
  }
}

/** The chosen OpenRouter model, or what the environment already set up. */
export async function routedEmbedder(db: Db, env: Record<string, string | undefined>, fallback: Embedder | null, fetchImpl?: typeof fetch): Promise<Embedder | null> {
  const cfg = llmConfig(env);
  if (cfg?.provider !== "openrouter") return fallback;
  const r = await db.from("ai_model_routes").select("model").is("workspace_id", null).eq("task", "embeddings").maybeSingle();
  const model = (r.data as { model: string } | null)?.model;
  if (r.error || !model || !isFreeModelId(model)) {
    if (r.error && r.error.code !== "42P01" && r.error.code !== "PGRST205") console.warn(JSON.stringify({ level: "warn", msg: "The embeddings model choice couldn't be read; using the environment's setting" }));
    return fallback;
  }
  return new OpenRouterEmbedder(model, db, cfg.apiKey, aiLimitsFromEnv(env), fetchImpl);
}
