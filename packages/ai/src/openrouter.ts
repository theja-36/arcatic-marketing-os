/**
 * OpenRouter adapter (docs/40). One request per call: waiting, retrying and spending limits belong
 * to the caller (jobs/ai-gateway). The address is fixed, so a key can only ever go to OpenRouter.
 *
 * What is sent: our text and, for captions, images as inline data. No plugins, no web search, no
 * remote image addresses, so a link typed into a prompt stays a piece of text.
 *
 * API facts read 2026-11-27 from openrouter.ai/docs.
 */
import { createHash, randomBytes } from "node:crypto";
import { AppError, isFreeModelId, type ModelSpec } from "@arcatic/core";
import { z } from "zod";
import type { GenerateUsage, LlmProvider, Served, StructuredRequest, StructuredResult, Tracer } from "./provider.js";
import { noopTracer } from "./provider.js";

export const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

export interface OpenRouterOptions {
  apiKey: string;
  mode: "managed" | "byo";
  /** refuse any model that isn't free, and tell OpenRouter to charge nothing */
  freeOnly: boolean;
  /** "deny": only companies that don't keep or train on prompts. "allow" is needed by many free models. */
  dataCollection: "deny" | "allow";
  tracer?: Tracer;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface Reply {
  model?: string;
  provider?: string;
  error?: { code?: number | string; message?: string; metadata?: Record<string, unknown> };
  choices?: Array<{ message?: { content?: string | null; refusal?: string | null }; finish_reason?: string | null; error?: unknown }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number; prompt_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number } };
}

/** Seconds or an epoch-milliseconds reset time, whichever the answer carries. */
export function retryAfterMs(headers: Headers, now = Date.now()): number | undefined {
  const after = Number(headers.get("retry-after") ?? NaN);
  if (Number.isFinite(after) && after >= 0) return after * 1000;
  const reset = Number(headers.get("x-ratelimit-reset") ?? NaN);
  return Number.isFinite(reset) && reset > now ? reset - now : undefined;
}

/** The message never carries the service's own text: it could repeat parts of a prompt. */
function failure(status: number, headers?: Headers): AppError {
  const no = (message: string) => new AppError("upstream_error", message, { retryable: false, details: { status } });
  if (status === 429) return new AppError("rate_limited", "The model service is limiting requests.", { details: { status, retryAfterMs: headers ? retryAfterMs(headers) : undefined } });
  if (status === 401) return no("OpenRouter rejected the key. Check it, or connect the account again.");
  if (status === 402) return no("OpenRouter says the account has no credit for this request.");
  if (status === 403) return no("OpenRouter refused this request (permission or moderation).");
  if (status === 404) return no("No company offering this model accepts these settings. Pick another model, or review the data-collection setting.");
  if (status === 400) return no("OpenRouter couldn't accept this request for this model. Pick another model.");
  return new AppError("upstream_error", `The model service answered ${status}.`, { retryable: status === 408 || status >= 500, details: { status } });
}

const unfence = (s: string) => s.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

export function openRouterBody<S extends z.ZodType>(req: StructuredRequest<S>, opts: Pick<OpenRouterOptions, "freeOnly" | "dataCollection">) {
  const schema = z.toJSONSchema(req.schema, { target: "draft-2020-12" }) as Record<string, unknown>;
  delete schema.$schema;
  const loose = req.responseMode === "json_object";
  const system = loose ? `${req.system}\n\nAnswer with one JSON object and nothing else. It must match this JSON schema:\n${JSON.stringify(schema)}` : req.system;
  const user = req.images?.length
    ? [...req.images.map((im) => ({ type: "image_url", image_url: { url: `data:${im.mediaType};base64,${im.data}` } })), { type: "text", text: req.user }]
    : req.user;
  return {
    model: req.model,
    max_tokens: req.maxTokens,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    response_format: loose ? { type: "json_object" } : { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
    ...(req.reasoning && { reasoning: { effort: req.effort === "low" || req.effort === "medium" ? req.effort : "high" } }),
    provider: {
      require_parameters: true,
      data_collection: opts.dataCollection,
      ...(opts.freeOnly && { max_price: { prompt: 0, completion: 0 } }),
    },
  };
}

export class OpenRouterProvider implements LlmProvider {
  constructor(private readonly opts: OpenRouterOptions) {}

  async generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    if (this.opts.freeOnly && !isFreeModelId(req.model)) {
      throw new AppError("upstream_error", `${req.model} is a paid model and paid AI calls are switched off here.`, { retryable: false });
    }
    if (!req.maxTokens) throw new AppError("internal", "A token limit is required.");
    const startedAt = new Date();
    let usage: GenerateUsage | undefined;
    let served: Served = { gateway: "openrouter", mode: this.opts.mode, requestedModel: req.model };
    let model = req.model;
    try {
      const reply = await this.post("/chat/completions", openRouterBody(req, this.opts), req.signal) as Reply;
      if (reply.model) model = reply.model;
      served = { ...served, ...(reply.provider && { upstream: reply.provider }) };
      if (reply.usage) {
        const cached = reply.usage.prompt_tokens_details?.cached_tokens ?? 0;
        usage = {
          inputTokens: Math.max(0, (reply.usage.prompt_tokens ?? 0) - cached), outputTokens: reply.usage.completion_tokens ?? 0,
          cacheReadTokens: cached, cacheWriteTokens: reply.usage.prompt_tokens_details?.cache_write_tokens ?? 0,
          ...(typeof reply.usage.cost === "number" && { costUsdMicros: Math.round(reply.usage.cost * 1e6) }),
        };
      }
      // an error can arrive inside a 200 answer
      if (reply.error) throw failure(Number(reply.error.code) || 502);
      const choice = reply.choices?.[0];
      if (choice?.error || choice?.finish_reason === "error") throw new AppError("upstream_error", "The model stopped with an error.", { retryable: true });
      if (choice?.message?.refusal || choice?.finish_reason === "content_filter") throw new AppError("upstream_error", "The model declined this request.", { retryable: false });
      if (choice?.finish_reason === "length") throw new AppError("upstream_error", "The answer was cut off at the token limit.", { retryable: false, details: { reason: "length" } });
      let parsed: unknown;
      try { parsed = JSON.parse(req.responseMode === "json_object" ? unfence(choice?.message?.content ?? "") : choice?.message?.content ?? ""); }
      catch { throw new AppError("upstream_error", "Model returned invalid JSON.", { retryable: true }); }
      const result = req.schema.safeParse(parsed);
      if (!result.success) throw new AppError("upstream_error", "Model output did not match schema.", { retryable: true, details: z.treeifyError(result.error) });
      if (!usage) throw new AppError("upstream_error", "The model service reported no token usage, so the cost can't be recorded.", { retryable: false });

      await this.trace(req, startedAt, model, served, { usage, output: result.data });
      return { output: result.data, model, usage, stopReason: choice?.finish_reason ?? null, servedByFallback: false, served };
    } catch (err) {
      await this.trace(req, startedAt, model, served, { usage, error: err instanceof Error ? err.message : "error" });
      throw err;
    }
  }

  private post(path: string, body: unknown, signal?: AbortSignal) {
    return openRouterRequest(path, { apiKey: this.opts.apiKey, body, signal, fetchImpl: this.opts.fetchImpl, timeoutMs: this.opts.timeoutMs });
  }

  private async trace(req: StructuredRequest<z.ZodType>, startedAt: Date, model: string, served: Served, extra: { usage?: GenerateUsage; output?: unknown; error?: string }) {
    try {
      await (this.opts.tracer ?? noopTracer).record({
        name: req.metadata.template, workspaceId: req.metadata.workspaceId, jobId: req.metadata.jobId, template: req.metadata.template,
        model, served, input: { system: req.system, user: req.user }, output: extra.output, usage: extra.usage, error: extra.error, startedAt, endedAt: new Date(),
      });
    } catch { /* tracing must never fail a generation */ }
  }
}

export async function openRouterRequest(path: string, opts: { apiKey?: string; body?: unknown; signal?: AbortSignal; fetchImpl?: typeof fetch; timeoutMs?: number }): Promise<unknown> {
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 180_000);
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(`${OPENROUTER_BASE}${path}`, {
      method: opts.body === undefined ? "GET" : "POST",
      redirect: "error",   // never forward the key somewhere else
      headers: {
        ...(opts.body !== undefined && { "content-type": "application/json" }),
        ...(opts.apiKey && { authorization: `Bearer ${opts.apiKey}` }),   // nothing that names the app or its user
      },
      ...(opts.body !== undefined && { body: JSON.stringify(opts.body) }),
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    });
  } catch (cause) {
    // the cause is dropped on purpose: fetch errors can quote the request, which holds the key
    if (opts.signal?.aborted) throw new AppError("upstream_error", "Cancelled.", { retryable: false });
    const slow = cause instanceof Error && cause.name === "TimeoutError";
    throw new AppError("upstream_error", slow ? "The model took too long to answer." : "The model service couldn't be reached.", { retryable: true });
  }
  if (!res.ok) throw failure(res.status, res.headers);
  try { return await res.json(); } catch { throw new AppError("upstream_error", "The model service sent an unreadable answer.", { retryable: true }); }
}

// ---------------------------------------------------------------- catalogue, key and connection

/** Public model list (no key needed). */
export async function openRouterModels(fetchImpl?: typeof fetch): Promise<ModelSpec[]> {
  const r = await openRouterRequest("/models", { fetchImpl, timeoutMs: 20_000 }) as { data?: Array<{ id: string; pricing?: { prompt?: string; completion?: string }; supported_parameters?: string[]; architecture?: { input_modalities?: string[]; output_modalities?: string[] } }> };
  return (r.data ?? [])
    .filter((m) => m.architecture?.output_modalities?.join() === "text" && (m.supported_parameters?.includes("response_format") || m.supported_parameters?.includes("structured_outputs")))
    .map((m) => ({
      id: m.id,
      structured: !!m.supported_parameters?.includes("structured_outputs"),
      reasoning: !!m.supported_parameters?.includes("reasoning"),
      ...(m.architecture?.input_modalities && { vision: m.architecture.input_modalities.includes("image") }),
      priceIn: Math.round(Number(m.pricing?.prompt ?? NaN) * 1e12) / 1e6,
      priceOut: Math.round(Number(m.pricing?.completion ?? NaN) * 1e12) / 1e6,
    }))
    .filter((m) => Number.isFinite(m.priceIn) && Number.isFinite(m.priceOut) && m.priceIn >= 0 && m.priceOut >= 0);
}

export interface OpenRouterKeyInfo { label: string; limitUsd: number | null; usageUsd: number; expiresAt: string | null; freeTier: boolean; freeRequests?: { used: number; limit: number; remaining: number } }

export async function openRouterKeyInfo(apiKey: string, fetchImpl?: typeof fetch): Promise<OpenRouterKeyInfo> {
  const r = await openRouterRequest("/key", { apiKey, fetchImpl, timeoutMs: 20_000 }) as { data?: { label?: string; limit?: number | null; usage?: number; expires_at?: string | null; is_free_tier?: boolean; free_model_daily_requests?: OpenRouterKeyInfo["freeRequests"] } };
  const d = r.data ?? {};
  return { label: String(d.label ?? "").slice(0, 80), limitUsd: d.limit ?? null, usageUsd: d.usage ?? 0, expiresAt: d.expires_at ?? null, freeTier: !!d.is_free_tier, freeRequests: d.free_model_daily_requests };
}

const b64url = (b: Buffer) => b.toString("base64url");
export const pkcePair = () => {
  const verifier = b64url(randomBytes(48));
  return { verifier, challenge: b64url(createHash("sha256").update(verifier).digest()), state: b64url(randomBytes(24)) };
};

export function openRouterAuthUrl(callbackUrl: string, challenge: string, state: string): string {
  const u = new URL("https://openrouter.ai/auth");
  u.search = new URLSearchParams({ callback_url: callbackUrl, code_challenge: challenge, code_challenge_method: "S256", state, key_label: "Arcatic Marketing OS" }).toString();
  return u.toString();
}

/** Trades the one-time code for a key on the person's own account. */
export async function openRouterExchange(code: string, verifier: string, fetchImpl?: typeof fetch): Promise<string> {
  const r = await openRouterRequest("/auth/keys", { body: { code, code_verifier: verifier, code_challenge_method: "S256" }, fetchImpl, timeoutMs: 20_000 }) as { key?: string };
  if (!r.key) throw new AppError("upstream_error", "OpenRouter didn't return a key.", { retryable: false });
  return r.key;
}
