import { AppError } from "@arcatic/core";
import { z } from "zod";
import type { LlmProvider, StructuredRequest, StructuredResult, Tracer } from "./provider.js";
import { noopTracer } from "./provider.js";

/**
 * Text generation over the OpenAI-style POST {base}/chat/completions with a JSON-schema response format.
 * The output is validated with the same zod schema as every other provider, so a server that ignores
 * the format is refused, not trusted. Covered by fixture tests; not yet run against a real service.
 */
interface ChatResponse {
  choices?: Array<{ message?: { content?: string | null; refusal?: string | null }; finish_reason?: string | null }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
}

export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(private readonly opts: { baseUrl: string; apiKey?: string; tracer?: Tracer; fetchImpl?: typeof fetch; timeoutMs?: number }) {}

  async generateStructured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    const startedAt = new Date();
    const schema = z.toJSONSchema(req.schema, { target: "draft-2020-12" }) as Record<string, unknown>;
    delete schema.$schema;
    const user = req.images?.length
      ? [...req.images.map((im) => ({ type: "image_url", image_url: { url: `data:${im.mediaType};base64,${im.data}` } })), { type: "text", text: req.user }]
      : req.user;

    let usage: StructuredResult<unknown>["usage"] | undefined;
    try {
      const body = await this.send({
        model: req.model,
        max_tokens: req.maxTokens ?? 16000,
        messages: [{ role: "system", content: req.system }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name: "result", schema } },
      }, req.signal);

      if (body.usage) {
        const cached = body.usage.prompt_tokens_details?.cached_tokens ?? 0;
        usage = { inputTokens: Math.max(0, (body.usage.prompt_tokens ?? 0) - cached), outputTokens: body.usage.completion_tokens ?? 0, cacheReadTokens: cached, cacheWriteTokens: 0 };
      }
      const choice = body.choices?.[0];
      if (choice?.message?.refusal || choice?.finish_reason === "content_filter") throw new AppError("upstream_error", "The model declined this request.", { retryable: false });
      if (choice?.finish_reason === "length") throw new AppError("upstream_error", "Output was cut off (max_tokens).", { retryable: true });
      let parsed: unknown;
      try { parsed = JSON.parse(choice?.message?.content ?? ""); } catch { throw new AppError("upstream_error", "Model returned invalid JSON.", { retryable: true }); }
      const result = req.schema.safeParse(parsed);
      if (!result.success) throw new AppError("upstream_error", "Model output did not match schema.", { retryable: true, details: z.treeifyError(result.error) });
      if (!usage) throw new AppError("upstream_error", "The model service reported no token usage, so the cost can't be recorded.", { retryable: false });

      await this.trace(req, startedAt, { usage, output: result.data });
      // the requested name, so recorded cost matches the price configured for it
      return { output: result.data, model: req.model, usage, stopReason: choice?.finish_reason ?? null, servedByFallback: false };
    } catch (err) {
      await this.trace(req, startedAt, { usage, error: err instanceof Error ? err.message : "error" });
      throw err;
    }
  }

  private async send(payload: unknown, signal?: AbortSignal): Promise<ChatResponse> {
    const timeout = AbortSignal.timeout(this.opts.timeoutMs ?? 300_000);
    let res: Response;
    try {
      res = await (this.opts.fetchImpl ?? fetch)(`${this.opts.baseUrl}/chat/completions`, {
        method: "POST",
        redirect: "error",   // never forward the key somewhere else
        headers: { "content-type": "application/json", ...(this.opts.apiKey ? { authorization: `Bearer ${this.opts.apiKey}` } : {}) },
        body: JSON.stringify(payload),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (cause) {
      if (signal?.aborted) throw new AppError("upstream_error", "Cancelled.", { retryable: false, cause });
      throw new AppError("upstream_error", "Model provider unreachable.", { cause });
    }
    if (res.status === 429) throw new AppError("rate_limited", "Model provider rate limit.");
    if (res.status === 401 || res.status === 403) throw new AppError("upstream_error", "Model provider credentials rejected.", { retryable: false });
    if (!res.ok) throw new AppError("upstream_error", `Model provider answered ${res.status}.`, { retryable: res.status >= 500 });
    try { return (await res.json()) as ChatResponse; } catch (cause) { throw new AppError("upstream_error", "Model provider sent an unreadable answer.", { retryable: true, cause }); }
  }

  private async trace(req: StructuredRequest<z.ZodType>, startedAt: Date, extra: { usage?: StructuredResult<unknown>["usage"]; output?: unknown; error?: string }) {
    try {
      await (this.opts.tracer ?? noopTracer).record({
        name: req.metadata.template, workspaceId: req.metadata.workspaceId, jobId: req.metadata.jobId, template: req.metadata.template,
        model: req.model, input: { system: req.system, user: req.user }, output: extra.output, usage: extra.usage, error: extra.error, startedAt, endedAt: new Date(),
      });
    } catch { /* tracing must never fail a generation */ }
  }
}
