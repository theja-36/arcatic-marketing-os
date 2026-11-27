import { describe, expect, it, vi } from "vitest";
import { embedBatches, routedEmbedder } from "../src/ai-embedder.js";

const env = { AI_PROVIDER: "openrouter", OPENROUTER_API_KEY: "sk-or-platform" };
const db = (model: string | null, claim: unknown = { ok: true }) => ({
  from: () => { const q: any = { select: () => q, is: () => q, eq: () => q, maybeSingle: async () => ({ data: model ? { model } : null, error: null }) }; return q; },
  rpc: async () => ({ data: claim, error: null }),
}) as never;
const vectors = (n: number, dims = 1024) => vi.fn(async () => new Response(JSON.stringify({ data: Array.from({ length: n }, (_, index) => ({ index, embedding: Array(dims).fill(0.1) })) })));

describe("routed embeddings", () => {
  it("keeps the environment's embedder unless a free model is chosen for an OpenRouter install", async () => {
    const mine = { model: "bge-m3", embed: async () => [] };
    expect(await routedEmbedder(db(null), env, mine)).toBe(mine);
    expect(await routedEmbedder(db("v/e:free"), {}, mine)).toBe(mine);
    expect(await routedEmbedder(db("v/paid"), env, null)).toBeNull();
  });

  it("asks for free, 1024-number vectors and refuses any other size", async () => {
    const fetchImpl = vectors(2);
    const e = (await routedEmbedder(db("v/e:free"), env, null, fetchImpl as never))!;
    expect((await e.embed(["a", "b"], "document"))).toHaveLength(2);
    const body = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ model: "v/e:free", dimensions: 1024, provider: { data_collection: "deny", max_price: { prompt: 0 } } });
    const small = (await routedEmbedder(db("v/e:free"), env, null, vectors(1, 768) as never))!;
    await expect(small.embed(["a"], "query")).rejects.toThrow(/1024/);
  });

  it("sends nothing past the daily limit", async () => {
    const fetchImpl = vectors(1);
    const e = (await routedEmbedder(db("v/e:free", { ok: false, reason: "day" }), env, null, fetchImpl as never))!;
    await expect(e.embed(["a"], "query")).rejects.toThrow(/limit/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("splits batches at the size and token limits", () => {
    expect(embedBatches(Array(70).fill("a"), 1000).map((b) => b.length)).toEqual([32, 32, 6]);
    expect(embedBatches(["x".repeat(30), "x".repeat(30)], 15)).toHaveLength(2);
    expect(() => embedBatches(["x".repeat(60)], 15)).toThrow(/too long/);
  });
});
