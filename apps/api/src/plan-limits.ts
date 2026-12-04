import { fromDbError, type PlanLimits } from "@arcatic/core";
import type { Db } from "@arcatic/database";

/** Plan every workspace starts on; also what an unpaid plan is held to. */
const TRIAL_PLAN_KEY = "trial";
const COUNTED = ["max_brands", "max_seats", "max_connected_accounts"] as const;

/**
 * The limits a workspace may use now, by the same rule as app.limits_in_force (migration 0041):
 * - a plan started but not paid yet (status incomplete) gives no more than the trial until its first
 *   invoice is paid, so an unpaid start can't keep a bigger plan's brands, seats or features;
 * - with a downgrade scheduled, counted limits are the smaller of both plans, so nothing is added now
 *   that the change at period end would leave over its limits.
 */
export async function limitsInForce(db: Db, workspaceId: string): Promise<{ limits: PlanLimits; planName: string; awaitingPayment: string | null }> {
  const r = await db.from("subscriptions").select("status, pending_plan_key, plan:plans!subscriptions_plan_key_fkey(limits, name)").eq("workspace_id", workspaceId).maybeSingle();
  if (r.error) throw fromDbError(r.error);
  const sub = r.data as unknown as { status: string; pending_plan_key: string | null; plan: { limits: PlanLimits | null; name: string } | null } | null;
  if (!sub?.plan) return { limits: {}, planName: "current", awaitingPayment: null };
  if (sub.status === "incomplete") {
    const t = await db.from("plans").select("limits, name").eq("key", TRIAL_PLAN_KEY).maybeSingle();
    if (t.error) throw fromDbError(t.error);
    const trial = t.data as { limits: PlanLimits | null; name: string } | null;
    return { limits: trial?.limits ?? {}, planName: trial?.name ?? "Trial", awaitingPayment: sub.plan.name };
  }
  const limits: PlanLimits = { ...(sub.plan.limits ?? {}) };
  if (sub.pending_plan_key) {
    const n = await db.from("plans").select("limits").eq("key", sub.pending_plan_key).maybeSingle();
    if (n.error) throw fromDbError(n.error);
    const next = (n.data as { limits: PlanLimits | null } | null)?.limits ?? {};
    for (const k of COUNTED) {
      const a = limits[k], b = next[k];
      if (typeof a === "number" && typeof b === "number" && b < a) limits[k] = b;
    }
  }
  return { limits, planName: sub.plan.name, awaitingPayment: null };
}
