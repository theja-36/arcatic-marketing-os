import { applyByoFee, type Estimate } from "@arcatic/core";
import { useApi } from "./use-api";

/** The credit price of AI work here: on the workspace's own account only the platform fee, if any. */
export function useAiPrice(workspaceId: string) {
  const { data } = useApi<AiStatus>(`/workspaces/${workspaceId}/ai`);
  const rate = data?.mode === "byo" ? data.feePercent / 100 : 1;
  return (e: Estimate): Estimate => (rate === 1 ? e : applyByoFee(e, rate));
}

/** What GET /workspaces/:id/ai answers. */
export interface AiStatus {
  /** null: nothing is connected */
  mode: "managed" | "byo" | null;
  via: string | null;
  /** models are chosen per task here */
  routed: boolean;
  connection: { label: string | null; connectedAt: string } | null;
  canConnect: boolean;
  feePercent: number;
  limits: { allowPaid: boolean; dataCollection: "deny" | "allow"; maxInputTokens: number; maxOutputTokens: number; runSpendUsd: number; dailySpendUsd: number; perMinute: number; perDay: number } | null;
  usage: { requestsToday: number; spendTodayUsd: number | null } | null;
  tasks: Array<{ task: string; label: string; covers: string; model: string | null; source: "workspace" | "installation" | "environment" | null }>;
}
