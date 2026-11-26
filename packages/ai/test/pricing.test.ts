import { describe, expect, it } from "vitest";
import { estimateCostUsdMicros } from "../src/pricing.js";

const u = (inputTokens: number, outputTokens: number, cacheReadTokens = 0, cacheWriteTokens = 0) => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });

describe("estimated provider cost", () => {
  it("prices input, output and cache tokens separately, in micro-dollars", () => {
    expect(estimateCostUsdMicros("claude-opus-5-5", u(4000, 2000))).toBe(56_000);          // $0.056
    expect(estimateCostUsdMicros("claude-opus-5-5", u(0, 0, 10_000, 10_000))).toBe(52_000);
    expect(estimateCostUsdMicros("claude-sonnet-5-5-20261001", u(4000, 2000))).toBe(28_000);
  });
  it("uses Haiku's higher band above 100k prompt tokens, counting cached tokens", () => {
    expect(estimateCostUsdMicros("claude-haiku-5-5", u(100_000, 0))).toBe(10_000);
    expect(estimateCostUsdMicros("claude-haiku-5-5", u(1, 0, 100_000))).toBe(5_001);
  });
  it("never guesses a price for a model it doesn't know", () => {
    expect(estimateCostUsdMicros("some-other-model", u(1, 1))).toBeNull();
    expect(estimateCostUsdMicros("claude-opus-5-5-fast", u(1, 1))).toBeNull();
  });
});
