/**
 * What AI a workspace can use, shared by the API (to show it) and the worker (to act on it).
 * Tables come from migration 0031; where it hasn't been applied there are simply no
 * connections or model choices. Any other read failure is an error, never "not connected":
 * guessing would send a workspace's work to the wrong account.
 */
import { AppError, applyByoFee, byoFeeRate, isFreeModelId, type AiMode, type AiTask, type Estimate, type ModelSpec } from "@arcatic/core";
import type { Db } from "@arcatic/database";

export interface AiLimits {
  /** paid models may be called at all */
  allowPaid: boolean;
  dataCollection: "deny" | "allow";
  maxInputTokens: number;
  maxOutputTokens: number;
  runRequests: number;
  runSpendUsd: number;
  dailySpendUsd: number;
  perMinute: number;
  perDay: number;
  maxWaitMs: number;
}

const num = (env: Record<string, string | undefined>, name: string, fallback: number) => {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number of 0 or more`);
  return n;
};

/** Safe unless the operator says otherwise: free models only, and only companies that don't keep prompts. */
export function aiLimitsFromEnv(env: Record<string, string | undefined>): AiLimits {
  return {
    allowPaid: env.AI_ALLOW_PAID?.trim() === "true",
    dataCollection: env.AI_DATA_COLLECTION?.trim() === "allow" ? "allow" : "deny",
    maxInputTokens: num(env, "AI_MAX_INPUT_TOKENS", 40_000),
    maxOutputTokens: num(env, "AI_MAX_OUTPUT_TOKENS", 12_000),
    runRequests: num(env, "AI_RUN_REQUEST_LIMIT", 8),
    runSpendUsd: num(env, "AI_RUN_SPEND_LIMIT_USD", 0.05),
    dailySpendUsd: num(env, "AI_DAILY_SPEND_LIMIT_USD", 0.5),
    perMinute: num(env, "AI_REQUESTS_PER_MINUTE", 20),
    perDay: num(env, "AI_DAILY_REQUEST_LIMIT", 50),
    maxWaitMs: num(env, "AI_MAX_WAIT_SECONDS", 90) * 1000,
  };
}

const missingTable = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const unreadable = () => new AppError("upstream_error", "AI settings couldn't be read; try again shortly.", { retryable: true });

export interface AiConnectionRow { key_ciphertext: string; key_label: string | null; connected_at: string }

export async function readAiConnection(db: Db, workspaceId: string): Promise<AiConnectionRow | null> {
  const r = await db.from("workspace_ai_connections").select("key_ciphertext, key_label, connected_at").eq("workspace_id", workspaceId).maybeSingle();
  if (r.error) { if (missingTable(r.error)) return null; throw unreadable(); }
  return (r.data as AiConnectionRow | null) ?? null;
}

export const aiKeyAad = (workspaceId: string) => `ai-key:${workspaceId}`;
export const requestBucket = (mode: AiMode, workspaceId: string) => (mode === "byo" ? `ws:${workspaceId}` : "managed");

export interface RouteRow { workspace_id: string | null; task: AiTask; model: string; spec: ModelSpec }

export async function readModelRoutes(db: Db, workspaceId: string): Promise<RouteRow[]> {
  const columns = "workspace_id, task, model, spec";
  const [own, installation] = await Promise.all([
    db.from("ai_model_routes").select(columns).eq("workspace_id", workspaceId),
    db.from("ai_model_routes").select(columns).is("workspace_id", null),
  ]);
  for (const r of [own, installation]) if (r.error && !missingTable(r.error)) throw unreadable();
  const rows = [...((own.data ?? []) as RouteRow[]), ...((installation.data ?? []) as RouteRow[])];
  return rows.filter((r) => r.workspace_id === null || r.workspace_id === workspaceId);
}

export interface Route { spec: ModelSpec; source: "workspace" | "installation" | "environment" }

/**
 * The model for a task. A workspace's own choice applies to its own account; on Arcatic's account
 * it applies only while it costs Arcatic nothing.
 */
export function pickRoute(rows: RouteRow[], workspaceId: string, task: AiTask, mode: AiMode, env: Record<string, string | undefined>): Route | null {
  const own = rows.find((r) => r.task === task && r.workspace_id === workspaceId);
  if (own && (mode === "byo" || isFreeModelId(own.spec.id))) return { spec: own.spec, source: "workspace" };
  const installation = rows.find((r) => r.task === task && r.workspace_id === null);
  if (installation) return { spec: installation.spec, source: "installation" };
  const id = task === "embeddings" ? undefined : env.OPENROUTER_MODEL?.trim();
  if (!id) return null;
  const price = (name: string) => (isFreeModelId(id) ? 0 : Number(env[name]?.trim() || NaN));
  return { spec: { id, structured: true, reasoning: false, priceIn: price("AI_PRICE_INPUT_USD_PER_M"), priceOut: price("AI_PRICE_OUTPUT_USD_PER_M") }, source: "environment" };
}

export const byoConnected = async (db: Db, workspaceId: string) => (await readAiConnection(db, workspaceId)) !== null;

/** The credit price of an AI job: unchanged on Arcatic's account, only the platform fee on the workspace's own. */
export async function aiCreditCost(db: Db, workspaceId: string, cost: Estimate, env: Record<string, string | undefined> = process.env): Promise<{ cost: Estimate; mode: AiMode }> {
  return (await byoConnected(db, workspaceId)) ? { cost: applyByoFee(cost, byoFeeRate(env)), mode: "byo" } : { cost, mode: "managed" };
}

export const startOfUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
