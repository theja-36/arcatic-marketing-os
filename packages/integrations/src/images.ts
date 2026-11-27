import { AppError } from "@arcatic/core";

/**
 * Hosted or self-hosted image generation over the OpenAI-style POST {base}/images/generations.
 * Only inline (base64) images are accepted: the server is never allowed to name a URL for us to fetch.
 * A request is never retried here or by the caller, because each one may be billed.
 * Covered by fixture tests; not yet run against a real service.
 */
export interface ImageRequest { model: string; prompt: string; width: number; height: number; count: number; signal?: AbortSignal }

export class OpenAiCompatibleImages {
  private readonly baseUrl: string;
  constructor(private readonly opts: { baseUrl: string; apiKey?: string; fetchImpl?: typeof fetch; timeoutMs?: number }) {
    const u = new URL(opts.baseUrl);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw new Error("IMAGE_API_BASE_URL must use https (http is allowed for this machine only)");
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
  }

  async generate(req: ImageRequest): Promise<Uint8Array[]> {
    const timeout = AbortSignal.timeout(this.opts.timeoutMs ?? 300_000);
    const fail = (message: string, cause?: unknown) => new AppError("upstream_error", message, { retryable: false, cause });
    let res: Response;
    try {
      res = await (this.opts.fetchImpl ?? fetch)(`${this.baseUrl}/images/generations`, {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json", ...(this.opts.apiKey ? { authorization: `Bearer ${this.opts.apiKey}` } : {}) },
        body: JSON.stringify({ model: req.model, prompt: req.prompt, n: req.count, size: `${req.width}x${req.height}`, response_format: "b64_json" }),
        signal: req.signal ? AbortSignal.any([req.signal, timeout]) : timeout,
      });
    } catch (cause) {
      throw fail("The image service couldn't be reached.", cause);
    }
    if (res.status === 401 || res.status === 403) throw fail("The image service rejected our credentials.");
    if (!res.ok) throw fail(`The image service answered ${res.status}.`);
    const body = (await res.json().catch(() => null)) as { data?: Array<{ b64_json?: string }> } | null;
    const images = (body?.data ?? []).flatMap((d) => (d.b64_json ? [new Uint8Array(Buffer.from(d.b64_json, "base64"))] : []));
    if (!images.length) throw fail("The image service returned no images.");
    return images.slice(0, req.count);
  }
}

export function imageApiFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAiCompatibleImages | null {
  const baseUrl = env.IMAGE_API_BASE_URL?.trim();
  return baseUrl ? new OpenAiCompatibleImages({ baseUrl, apiKey: env.IMAGE_API_KEY?.trim() || undefined }) : null;
}
