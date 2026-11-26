/** The smallest data set the screens need: one owner, one workspace, one brand. Everything else is empty. */
export const IDS = {
  user: "00000000-0000-4000-8000-0000000000a1",
  workspace: "00000000-0000-4000-8000-0000000000b1",
  brand: "00000000-0000-4000-8000-0000000000c1",
  missing: "00000000-0000-4000-8000-0000000000ff",   // detail screens: what "not found" looks like
} as const;

export function seed(): Record<string, Array<Record<string, unknown>>> {
  const email = "fixture@example.test";
  const workspace = { id: IDS.workspace, name: "UI fixture workspace", slug: "ui-fixture", organization_id: "o1", settings: {}, currency: "INR", default_language: "en", deleted_at: null };
  return {
    users: [{ id: IDS.user, email, full_name: "Fixture Owner", avatar_url: null, locale: "en", timezone: "Asia/Kolkata" }],
    workspaces: [workspace],
    workspace_members: [{ workspace_id: IDS.workspace, user_id: IDS.user, role: "owner", status: "active", brand_restricted: false, created_at: "2026-11-01T00:00:00Z", user: { email, full_name: "Fixture Owner", avatar_url: null }, workspace },
      { workspace_id: IDS.workspace, user_id: "99999999-9999-4999-8999-999999999999", role: "reviewer", status: "active", brand_restricted: false, created_at: "2026-11-02T00:00:00Z", user: { email: "client@example.test", full_name: "Fixture Client", avatar_url: null }, workspace }],
    audit_logs: [{ id: 1, workspace_id: IDS.workspace, actor_id: IDS.user, actor_type: "user", action: "insert", entity_type: "brands", entity_id: IDS.brand, created_at: "2026-11-01T00:00:00Z" }],
    brands: [{ id: IDS.brand, workspace_id: IDS.workspace, name: "Fixture Bakery", website_url: "https://bakery.example.test", industry: "Food", languages: ["en"], status: "active", deleted_at: null, logo_asset_id: null, active_kit_version_id: null, kit_completeness: 0, created_at: "2026-11-01T00:00:00Z" }],
    credits: [{ workspace_id: IDS.workspace, balance: 100, held: 0 }],
    plans: [{ key: "trial", name: "Trial", monthly_credits: 100, price_minor: 0, currency: "INR", limits: { video: true, max_brands: 3, max_seats: 5 }, features: [], sort: 0, is_public: true }],
    credit_packs: [],
    subscriptions: [{ workspace_id: IDS.workspace, plan_key: "trial", status: "active", current_period_start: "2026-11-01T00:00:00Z", current_period_end: "2099-01-01T00:00:00Z", cancel_at_period_end: false, pending_plan_key: null, past_due_since: null, plan: { name: "Trial", limits: { video: true, max_brands: 3, max_seats: 5 } } }],
  };
}
