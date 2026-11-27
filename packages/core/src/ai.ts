/**
 * What the AI is asked to do, grouped so each group can be sent to its own model.
 * The group is read from the prompt template name, so call sites don't have to say it.
 */
export const AI_TASKS = ["extraction", "strategy", "drafting", "rewrite", "embeddings"] as const;
export type AiTask = (typeof AI_TASKS)[number];

export const AI_TASK_LABELS: Record<AiTask, { label: string; covers: string }> = {
  extraction: { label: "Reading and extraction", covers: "Website to Brand Kit, library summaries." },
  strategy: { label: "Strategy and planning", covers: "Strategy documents and weekly topic plans." },
  drafting: { label: "Drafting", covers: "New posts, emails, articles, ads, research and repurposing." },
  rewrite: { label: "Rewriting and translation", covers: "Regenerate, improve, shorten, change tone, translate." },
  embeddings: { label: "Search embeddings", covers: "Meaning-based search of the knowledge library." },
};

export function taskForTemplate(template: string): Exclude<AiTask, "embeddings"> {
  if (template.startsWith("brand.") || template.startsWith("knowledge.")) return "extraction";
  if (template.startsWith("strategy.")) return "strategy";
  if (template.startsWith("content.")) return "rewrite";
  return "drafting";
}

/** What is known about a model when it is chosen, kept with the choice so calls don't depend on a live catalogue. */
export interface ModelSpec {
  id: string;
  /** the model's service enforces a JSON schema; otherwise it is only asked for JSON */
  structured: boolean;
  reasoning: boolean;
  /** can read pictures (captions); unknown for choices saved before this was recorded */
  vision?: boolean;
  /** the operator's setting for a reasoning model, instead of the app's usual choice for the task */
  effort?: "low" | "medium" | "high";
  /** USD per million tokens */
  priceIn: number;
  priceOut: number;
}

export const isFreeModelId = (id: string) => id.endsWith(":free");

/**
 * "managed": Arcatic's own model account, paid for with credits. "byo": the workspace's own
 * OpenRouter account, which it pays OpenRouter for directly.
 */
export type AiMode = "managed" | "byo";

/** Share of the normal credit price charged when the workspace's own account is used. Nothing unless the operator sets one. */
export function byoFeeRate(env: Record<string, string | undefined>): number {
  const raw = env.AI_BYO_PLATFORM_FEE_PERCENT?.trim();
  if (!raw) return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("AI_BYO_PLATFORM_FEE_PERCENT must be a number from 0 to 100");
  return n / 100;
}

export function applyByoFee(cost: { estimate: number; max: number }, rate: number): { estimate: number; max: number } {
  const r = (x: number) => Math.round(x * rate * 1000) / 1000;
  return { estimate: r(cost.estimate), max: r(cost.max) };
}
