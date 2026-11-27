import { describe, expect, it, vi } from "vitest";
import { embedderFromEnv, imageApiFromEnv, OpenAiCompatibleImages, EMBEDDING_DIMS } from "../src/index.js";

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const req = { model: "m", prompt: "p", width: 1024, height: 1024, count: 2 };
const api = (f: ReturnType<typeof reply>) => new OpenAiCompatibleImages({ baseUrl: "https://img.test/v1/", apiKey: "k", fetchImpl: f as unknown as typeof fetch });

describe("OpenAI-compatible images", () => {
  it("asks once for inline images and returns their bytes", async () => {
    const f = reply({ data: [{ b64_json: Buffer.from("one").toString("base64") }, { b64_json: Buffer.from("two").toString("base64") }] });
    const out = await api(f).generate(req);
    expect(out.map((b) => Buffer.from(b).toString())).toEqual(["one", "two"]);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://img.test/v1/images/generations");
    expect(JSON.parse(init.body as string)).toEqual({ model: "m", prompt: "p", n: 2, size: "1024x1024", response_format: "b64_json" });
  });
  it("never fetches a URL the service hands back, and never retries", async () => {
    const f = reply({ data: [{ url: "http://169.254.169.254/latest" }] });
    await expect(api(f).generate(req)).rejects.toMatchObject({ retryable: false });
    expect(f).toHaveBeenCalledTimes(1);
    const broken = reply({}, 500);
    await expect(api(broken).generate(req)).rejects.toMatchObject({ retryable: false });
    expect(broken).toHaveBeenCalledTimes(1);
  });
  it("is off until a URL is set, and refuses plain HTTP to another machine", () => {
    expect(imageApiFromEnv({})).toBeNull();
    expect(() => new OpenAiCompatibleImages({ baseUrl: "http://img.test" })).toThrow(/https/);
  });
});

describe("OpenAI-compatible embeddings", () => {
  const env = { EMBEDDINGS_PROVIDER: "openai_compatible", EMBEDDINGS_URL: "https://emb.test/v1", EMBEDDINGS_MODEL: "e" };
  it("needs a model name", () => {
    expect(embedderFromEnv({ ...env, EMBEDDINGS_MODEL: "" })).toBeNull();
    expect(embedderFromEnv(env)?.model).toBe("e");
  });
  it("refuses vectors of the wrong size", async () => {
    const { OpenAiCompatibleEmbedder } = await import("../src/embeddings.js");
    const at = (n: number) => new OpenAiCompatibleEmbedder({ baseUrl: "https://emb.test/v1", model: "e", fetchImpl: reply({ data: [{ index: 0, embedding: Array(n).fill(0.1) }] }) as unknown as typeof fetch });
    await expect(at(3).embed(["x"], "query")).rejects.toThrow(/dims/);
    expect((await at(EMBEDDING_DIMS).embed(["x"], "query"))[0]).toHaveLength(EMBEDDING_DIMS);
  });
});
