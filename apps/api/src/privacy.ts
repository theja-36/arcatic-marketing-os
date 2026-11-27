/**
 * Data export (audit D-05, export half). Everything is read with the caller's own database client, so row
 * level security decides what they can see. Secrets are never selected or are stripped.
 * Account and workspace deletion are not implemented yet.
 */
type Db = { from(table: string): any };

const PAGE = 1000;
export const MAX_ROWS_PER_TABLE = 20_000;

interface TableSpec { table: string; order: string; columns?: string }
const t = (table: string, order = "id", columns?: string): TableSpec => ({ table, order, columns });

/** Left out on purpose: integration_secrets, ephemeral_secrets, idempotency_keys, workspace_ai_connections (secrets/plumbing); ai_model_routes, ai_request_log, ai_usage (server settings and operator cost records); billing_events (raw provider webhooks; invoices are included); knowledge_chunks, embeddings, brand_contexts (derived from exported sources). */
export const WORKSPACE_TABLES: TableSpec[] = [
  t("workspace_members", "user_id"), t("brands"), t("brand_members", "user_id"),
  t("workspace_invites", "id", "id, workspace_id, email, role, brand_ids, invited_by, expires_at, accepted_at, revoked_at, created_at"),
  t("api_keys", "id", "id, workspace_id, name, prefix, scopes, role, created_by, last_used_at, expires_at, revoked_at, created_at"),
  t("brand_onboarding", "brand_id"), t("brand_kit_versions"), t("sources"), t("media_collections"), t("media_assets"),
  t("strategies"), t("strategy_revisions"), t("seasonal_events"), t("projects"), t("campaigns"), t("campaign_topics"),
  t("content_items"), t("content_versions"), t("approvals"), t("landing_pages"), t("schedules"), t("video_projects"), t("repurpose_runs"),
  t("generation_jobs"), t("job_events"), t("publishing_connections"), t("publishing_jobs"), t("connected_accounts"),
  t("analytics_connections"), t("analytics_sync_runs"), t("analytics_events"), t("performance_metrics"), t("insights"), t("learning_signals"),
  t("community_comments"), t("community_replies"), t("saved_replies"), t("keyword_sets"), t("competitors"), t("seo_reports"),
  t("ad_account_policies", "workspace_id"), t("ad_campaigns"), t("ad_actions"),
  t("service_requests", "id", "id, workspace_id, brand_id, offering_key, title, status, intake, brief, source_content_item_id, source_version_id, reference_asset_ids, credits, revisions_included, revisions_used, due_at, submitted_at, assigned_at, delivered_at, approved_at, cancelled_at, result_content_item_id, result_version_id, result_asset_ids, rating, feedback, lock_version, created_by, created_at, updated_at"),
  t("service_deliverables", "id", "id, request_id, workspace_id, brand_id, round, doc, files, note, status, created_at, updated_at"),
  t("service_messages"), t("service_events"),
  t("subscriptions", "workspace_id"), t("invoices"), t("credits", "workspace_id"), t("credit_transactions"), t("credit_reservations"), t("credit_topups"), t("usage_events"),
  t("audit_logs"),
];

const SECRET_COLUMNS = new Set(["token_hash", "secret_hash", "ciphertext", "vault_secret_id", "secret_id"]);
const clean = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).filter(([k]) => !SECRET_COLUMNS.has(k)));

export interface TableExport { rows: Array<Record<string, unknown>>; truncated?: boolean; unavailable?: string }

async function readAll(db: Db, spec: TableSpec, column: string, value: string, maxRows: number): Promise<TableExport> {
  const rows: Array<Record<string, unknown>> = [];
  for (let from = 0; ; from += PAGE) {
    const res = await db.from(spec.table).select(spec.columns ?? "*").eq(column, value).order(spec.order, { ascending: true }).range(from, from + PAGE - 1);
    // say so rather than hand over a file that silently misses a table
    if (res.error) return { rows: rows.map(clean), unavailable: res.error.code === "42501" ? "not permitted for your role" : "could not be read" };
    rows.push(...((res.data ?? []) as Array<Record<string, unknown>>));
    if ((res.data ?? []).length < PAGE) return { rows: rows.map(clean) };
    if (rows.length >= maxRows) return { rows: rows.slice(0, maxRows).map(clean), truncated: true };
  }
}

async function collect(db: Db, specs: Array<TableSpec & { column: string; value: string }>, maxRows: number) {
  const tables: Record<string, TableExport> = {};
  for (const s of specs) tables[s.table] = await readAll(db, s, s.column, s.value, maxRows);
  const incomplete = Object.entries(tables).filter(([, v]) => v.truncated || v.unavailable).map(([k]) => k);
  return { tables, complete: incomplete.length === 0, incomplete };
}

export async function exportWorkspace(db: Db, workspaceId: string, now = new Date(), maxRows = MAX_ROWS_PER_TABLE) {
  const specs = [{ ...t("workspaces"), column: "id", value: workspaceId }, ...WORKSPACE_TABLES.map((s) => ({ ...s, column: "workspace_id", value: workspaceId }))];
  return {
    kind: "workspace", workspaceId, exportedAt: now.toISOString(),
    note: "Uploaded files are listed in media_assets and downloadable from the media library; they are not inside this file. Credentials and keys are never exported.",
    ...(await collect(db, specs, maxRows)),
  };
}

export async function exportAccount(db: Db, userId: string, now = new Date()) {
  const own = (s: TableSpec, column = "user_id") => ({ ...s, column, value: userId });
  return {
    kind: "account", userId, exportedAt: now.toISOString(),
    note: "Your profile, memberships, notifications and registered devices. Content you made belongs to its workspace: a workspace owner or admin can export it.",
    ...(await collect(db, [
      own(t("users"), "id"), own(t("workspace_members", "workspace_id")), own(t("brand_members", "brand_id")), own(t("notifications")),
      own(t("user_devices", "id", "id, user_id, kind, label, created_at, last_seen_at")),
    ], MAX_ROWS_PER_TABLE)),
  };
}
