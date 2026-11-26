/** How long deleted things are kept before they are removed for good. */
export const BRAND_RETENTION_DAYS = 30;
export const WORKSPACE_GRACE_DAYS = 7;

/** A paid plan has to be cancelled first, so billing never continues for a deleted workspace. */
export function blocksDeletion(sub: { plan_key: string; status: string } | null): boolean {
  return !!sub && sub.plan_key !== "trial" && sub.status !== "cancelled";
}
