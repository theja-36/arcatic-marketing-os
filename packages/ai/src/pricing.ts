import type { GenerateUsage } from "./provider.js";

/**
 * List prices in USD per million tokens, read 2026-11-26 from
 * https://platform.claude.com/docs/en/about-claude/pricing (5-minute cache writes).
 * These give an estimate for monitoring; the provider's invoice is authoritative.
 */
interface Price { input: number; cacheWrite: number; cacheRead: number; output: number }

const PRICES: Record<string, (promptTokens: number) => Price> = {
  "claude-opus-5-5": () => ({ input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 }),
  "claude-sonnet-5-5": () => ({ input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 }),
  "claude-haiku-5-5": (n) => n <= 100_000
    ? { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 }
    : { input: 0.5, cacheWrite: 0.625, cacheRead: 0.05, output: 2.5 },
};

/** Micro-dollars (USD per million tokens × tokens). null when the model's price isn't known: never guessed. */
export function estimateCostUsdMicros(model: string, u: GenerateUsage): number | null {
  const key = Object.keys(PRICES).find((k) => model === k || (model.startsWith(`${k}-`) && /^\d+$/.test(model.slice(k.length + 1))));
  if (!key) return null;
  const p = PRICES[key]!(u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens);
  return Math.round(u.inputTokens * p.input + u.cacheWriteTokens * p.cacheWrite + u.cacheReadTokens * p.cacheRead + u.outputTokens * p.output);
}
