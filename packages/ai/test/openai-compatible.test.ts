import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { llmConfig, llmFromEnv, OpenAiCompatibleProvider, resolveModel, estimateCostUsdMicros, type Tracer } from "../src/index.js";

const ENV = { AI_PROVIDER: "openai_compatible", AI_BASE_URL: "https://llm.test/v1/", AI_API_KEY: "k", AI_MODEL: "some-model" };
const req = { model: "some-model", effort: "medium" as const, system: "s", user: "u", schema: z.object({ title: z.string() }), metadata: { workspaceId: "w", template: "t" } };
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const ok = (content: string, extra: object = {}) => ({ choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 } }, ...extra });
const provider = (fetchImpl: ReturnType<typeof answer>, tracer?: Tracer) => new OpenAiCompatibleProvider({ baseUrl: "https://llm.test/v1", apiKey: "k", fetchImpl: fetchImpl as unknown as typeof fetch, tracer });

describe("choosing the text service", () => {
  it("is not configured until every needed value is there", () => {
    expect(llmConfig({})).toBeNull();
    expect(llmConfig({ ANTHROPIC_API_KEY: " " })).toBeNull();
    expect(llmConfig({ ANTHROPIC_API_KEY: "x" })).toEqual({ provider: "anthropic" });
    expect(llmConfig({ ...ENV, AI_MODEL: "" })).toBeNull();
    expect(llmConfig(ENV)).toMatchObject({ provider: "openai_compatible", baseUrl: "https://llm.test/v1", model: "some-model" });
    // an Anthropic key does not stand in for the service that was asked for
    expect(llmConfig({ AI_PROVIDER: "openai_compatible", ANTHROPIC_API_KEY: "x" })).toBeNull();
  });
  it("refuses a typo and a key sent over plain HTTP", () => {
    expect(() => llmConfig({ AI_PROVIDER: "opnai" })).toThrow(/AI_PROVIDER/);
    expect(() => llmConfig({ ...ENV, AI_BASE_URL: "http://llm.test/v1" })).toThrow(/https/);
    expect(llmConfig({ ...ENV, AI_BASE_URL: "http://localhost:11434/v1" })).not.toBeNull();
  });
  it("uses the configured model name for every tier", () => {
    expect(resolveModel("premium", ENV)).toMatchObject({ provider: "openai_compatible", model: "some-model" });
    expect(resolveModel("economy", { ...ENV, ARCATIC_MODEL_ECONOMY: "small" }).model).toBe("small");
    expect(resolveModel("premium", {}).provider).toBe("anthropic");
  });
  it("makes nothing up when nothing is configured", async () => {
    await expect(llmFromEnv({}).generateStructured(req)).rejects.toMatchObject({ code: "not_configured" });
  });
  it("prices another service only from what the operator states", () => {
    const u = { inputTokens: 600_000, cacheReadTokens: 400_000, cacheWriteTokens: 0, outputTokens: 1_000_000 };
    expect(estimateCostUsdMicros("some-model", u, ENV)).toBeNull();
    const priced = { ...ENV, AI_PRICE_INPUT_USD_PER_M: "1", AI_PRICE_OUTPUT_USD_PER_M: "3" };
    expect(estimateCostUsdMicros("some-model", u, priced)).toBe(4_000_000);
    expect(estimateCostUsdMicros("another-model", u, priced)).toBeNull();
  });
});

describe("OpenAI-compatible text", () => {
  it("asks for JSON matching the schema, validates it and records usage", async () => {
    const f = answer(ok('{"title":"Hi"}'));
    const record = vi.fn();
    const r = await provider(f, { record }).generateStructured(req);
    expect(r.output).toEqual({ title: "Hi" });
    expect(r.usage).toEqual({ inputTokens: 60, outputTokens: 20, cacheReadTokens: 40, cacheWriteTokens: 0 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer k");
    expect(JSON.parse(init.body as string)).toMatchObject({ model: "some-model", response_format: { type: "json_schema" }, messages: [{ role: "system", content: "s" }, { role: "user", content: "u" }] });
    expect(record).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["text that isn't JSON", ok("Here you go!"), 200, /invalid JSON/],
    ["JSON of the wrong shape", ok('{"name":1}'), 200, /did not match/],
    ["a cut-off answer", ok("{", { choices: [{ message: { content: "{" }, finish_reason: "length" }] }), 200, /cut off/],
    ["a refusal", ok("", { choices: [{ message: { refusal: "no" } }] }), 200, /declined/],
    ["no usage figures", ok('{"title":"Hi"}', { usage: undefined }), 200, /usage/],
    ["rejected credentials", {}, 401, /credentials/],
    ["a server fault", {}, 500, /500/],
  ])("refuses %s", async (_name, body, status, message) => {
    await expect(provider(answer(body, status as number)).generateStructured(req)).rejects.toThrow(message as RegExp);
  });

  it("records the usage of an answer it then rejects", async () => {
    const record = vi.fn();
    await expect(provider(answer(ok("nope")), { record }).generateStructured(req)).rejects.toThrow();
    expect(record.mock.calls[0]![0]).toMatchObject({ usage: { outputTokens: 20 }, error: expect.stringContaining("invalid JSON") });
  });
});
