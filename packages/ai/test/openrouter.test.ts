import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OpenRouterProvider, estimateCostUsdMicros, llmConfig, llmFromEnv, openRouterAuthUrl, openRouterModels, pkcePair, retryAfterMs, type OpenRouterOptions, type Tracer } from "../src/index.js";

const KEY = "sk-or-v1-testtesttest";
const req = { model: "vendor/small:free", effort: "low" as const, system: "s", user: "see http://169.254.169.254/latest/meta-data", schema: z.object({ title: z.string() }), maxTokens: 500, metadata: { workspaceId: "w", template: "social.post@1" } };
const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers }));
const good = (content: string, extra: object = {}) => ({ model: "vendor/small:free", provider: "Vendor", choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0 }, ...extra });
const make = (fetchImpl: ReturnType<typeof answer>, o: Partial<OpenRouterOptions> = {}) =>
  new OpenRouterProvider({ apiKey: KEY, mode: "managed", freeOnly: true, dataCollection: "deny", fetchImpl: fetchImpl as unknown as typeof fetch, ...o });
const sent = (f: ReturnType<typeof answer>) => {
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
  return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string), init };
};

describe("OpenRouter adapter", () => {
  it("asks for schema-checked JSON, free providers only, none that keep prompts, and nothing that fetches", async () => {
    const f = answer(good('{"title":"Hi"}'));
    const r = await make(f).generateStructured({ ...req, images: [{ mediaType: "image/png", data: "AAAA" }] });
    expect(r.output).toEqual({ title: "Hi" });
    expect(r.served).toEqual({ gateway: "openrouter", mode: "managed", requestedModel: "vendor/small:free", upstream: "Vendor" });
    expect(r.usage).toMatchObject({ inputTokens: 100, outputTokens: 20, costUsdMicros: 0 });
    const s = sent(f);
    expect(s.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(s.init.redirect).toBe("error");
    expect(s.body).toMatchObject({
      max_tokens: 500, response_format: { type: "json_schema", json_schema: { strict: true } },
      provider: { require_parameters: true, data_collection: "deny", max_price: { prompt: 0, completion: 0 } },
    });
    expect(s.body.plugins).toBeUndefined();
    expect(s.body.tools).toBeUndefined();
    // a link in the prompt stays text; the only picture is inline data
    expect(s.body.messages[1].content[0].image_url.url).toMatch(/^data:image\/png;base64,/);
    expect(s.body.messages[1].content[1]).toEqual({ type: "text", text: req.user });
    expect(JSON.stringify(s.body)).not.toContain(KEY);
  });

  it("asks models without schema support for plain JSON and checks it the same way", async () => {
    const f = answer(good('```json\n{"title":"Hi"}\n```'));
    const r = await make(f).generateStructured({ ...req, responseMode: "json_object" });
    expect(r.output.title).toBe("Hi");
    expect(sent(f).body.response_format).toEqual({ type: "json_object" });
    expect(sent(f).body.messages[0].content).toContain('"title"');
    await expect(make(answer(good('{"name":"x"}'))).generateStructured({ ...req, responseMode: "json_object" })).rejects.toThrow(/schema/);
  });

  it("sends nothing for a paid model while only free ones are allowed", async () => {
    const f = answer(good("{}"));
    await expect(make(f).generateStructured({ ...req, model: "vendor/big" })).rejects.toThrow(/paid/);
    expect(f).not.toHaveBeenCalled();
  });

  it("reads the service's cost over any list price", async () => {
    const r = await make(answer(good('{"title":"x"}', { usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0.000123 } })), { freeOnly: false }).generateStructured({ ...req, model: "vendor/big" });
    expect(r.usage.costUsdMicros).toBe(123);
    expect(estimateCostUsdMicros("vendor/big", r.usage, {})).toBe(123);
    expect(estimateCostUsdMicros("vendor/x:free", { inputTokens: 5, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 }, {})).toBe(0);
  });

  it("says when to come back after a 429, and reports errors hidden in a 200", async () => {
    await expect(make(answer({ error: { code: 429 } }, 429, { "retry-after": "7" })).generateStructured(req))
      .rejects.toMatchObject({ code: "rate_limited", details: { retryAfterMs: 7000 } });
    expect(retryAfterMs(new Headers({ "x-ratelimit-reset": "10500" }), 10_000)).toBe(500);
    await expect(make(answer({ error: { code: 502, message: "secret prompt echoed" } })).generateStructured(req))
      .rejects.toMatchObject({ retryable: true, message: "The model service answered 502." });
    await expect(make(answer({}, 401)).generateStructured(req)).rejects.toMatchObject({ retryable: false, message: expect.stringMatching(/rejected the key/) });
    await expect(make(answer({ ...good(""), choices: [{ message: { content: "" }, finish_reason: "length" }] })).generateStructured(req)).rejects.toThrow(/token limit/);
  });

  it("never puts the key in an error or a trace", async () => {
    const seen: unknown[] = [];
    const tracer: Tracer = { record: (e) => { seen.push(e); } };
    const broken = vi.fn(async () => { throw new Error(`fetch failed for Bearer ${KEY}`); });
    const err = await make(broken as never, { tracer }).generateStructured(req).catch((e) => e);
    expect(`${err.message} ${JSON.stringify(err.cause ?? null)} ${JSON.stringify(seen)}`).not.toContain(KEY);
  });
});

describe("OpenRouter settings", () => {
  it("needs a key, and the plain client refuses so calls can't skip the limits", async () => {
    expect(llmConfig({ AI_PROVIDER: "openrouter" })).toBeNull();
    expect(llmConfig({ AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: KEY })).toMatchObject({ provider: "openrouter" });
    await expect(llmFromEnv({ AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: KEY }).generateStructured(req)).rejects.toMatchObject({ code: "not_configured" });
  });

  it("builds a PKCE sign-in address", () => {
    const p = pkcePair();
    expect(p.challenge).toBe(createHash("sha256").update(p.verifier).digest("base64url"));
    const u = new URL(openRouterAuthUrl("http://localhost:3000/w/1/settings/ai", p.challenge, "st"));
    expect(u.origin + u.pathname).toBe("https://openrouter.ai/auth");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ code_challenge_method: "S256", state: "st", callback_url: "http://localhost:3000/w/1/settings/ai" });
    expect(u.toString()).not.toContain(p.verifier);
  });

  it("keeps only text models that can answer in JSON, with prices per million", async () => {
    const f = answer({ data: [
      { id: "a/b", pricing: { prompt: "0.000001", completion: "0.000002" }, supported_parameters: ["response_format", "structured_outputs", "reasoning"], architecture: { output_modalities: ["text"] } },
      { id: "a/audio", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["response_format"], architecture: { output_modalities: ["text", "audio"] } },
      { id: "a/nojson", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["max_tokens"], architecture: { output_modalities: ["text"] } },
    ] });
    expect(await openRouterModels(f as unknown as typeof fetch)).toEqual([{ id: "a/b", structured: true, reasoning: true, priceIn: 1, priceOut: 2 }]);
  });
});
