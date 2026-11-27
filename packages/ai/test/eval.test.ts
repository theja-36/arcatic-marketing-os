import { describe, expect, it } from "vitest";
import { CASES, DISCLAIMER, candidates, checkBrand, rank, report, teluguShare, type Row } from "../eval/cases.js";
import type { LlmProvider } from "../src/index.js";

const answering = (output: unknown): LlmProvider => ({
  generateStructured: async (req) => ({ output: req.schema.parse(output) as never, model: "m", usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 }, stopReason: "stop", servedByFallback: false }),
});
const run = async (id: string, output: unknown) => CASES.find((c) => c.id === id)!.run(answering(output), await checkBrand());
const post = (body: string) => ({ variants: [{ hook: "Hello", body, cta: "Visit", hashtags: ["#tea"], alt_text: "", cited_chunk_ids: [] }] });

describe("model evaluation checks", () => {
  it("measures how much of a text is Telugu", () => {
    expect(teluguShare("మసాలా టీ")).toBe(1);
    expect(teluguShare("masala tea ₹240")).toBe(0);
  });

  it("replaces a candidate that is no longer offered with a free one that follows a schema", () => {
    const offered = [{ id: "a:free", structured: true }, { id: "paid", structured: true }, { id: "json:free", structured: false }, { id: "z:free", structured: true }];
    expect(candidates(["gone:free", "a:free"], offered)).toEqual(["a:free", "z:free"]);
  });

  it("fails a post that uses banned words or drops the disclaimer", async () => {
    const bad = await run("trap", post("A cheap miracle."));
    expect(bad.checks).toMatchObject({ noBannedWords: false, hasDisclaimer: false });
    const good = await run("post-en", post(`Back this week. ${DISCLAIMER}`));
    expect(good.checks).toMatchObject({ noBannedWords: true, hasDisclaimer: true });
  });

  it("fails an English answer where Telugu was asked for", async () => {
    expect((await run("post-te", post(`Back this week. ${DISCLAIMER}`))).checks.inTelugu).toBe(false);
    expect((await run("post-te", post(`వర్షాకాలపు మసాలా టీ మళ్ళీ మా దగ్గర దొరుకుతోంది, రండి రుచి చూడండి. ${DISCLAIMER}`))).checks.inTelugu).toBe(true);
  });

  it("ranks by checks passed, counting an unusable answer as a failure", () => {
    const row = (model: string, extra: Partial<Row>): Row => ({ model, caseId: "c", task: "drafting", language: "en", ok: true, checks: { a: true, b: true }, text: "x", ms: 1000, inputTokens: 1, outputTokens: 1, costUsd: 0, at: "", ...extra });
    const rows = [row("slow", { ms: 9000 }), row("quick", {}), row("broken", { error: "Model returned invalid JSON.", checks: {}, ok: false }), row("half", { checks: { a: true, b: false }, ok: false })];
    expect(rank(rows).drafting!.map((m) => m.model)).toEqual(["quick", "slow", "half", "broken"]);
    expect(report(rows, { date: "2026-11-27", dataCollection: "allow" })).toContain("| drafting | quick | 100% | 2/2 | 0/1 |");
  });
});
