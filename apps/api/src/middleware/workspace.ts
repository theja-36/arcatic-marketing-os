import { AppError, ROLE_RANK, apiKeyCan, fromDbError, isRole, roleCan, type Permission, type Role } from "@arcatic/core";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { ApiDeps, AppEnv } from "../types.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loads the caller's role in :workspaceId. Non-members get 404 so workspace ids don't leak. */
export const workspaceContext = (deps: ApiDeps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const ws = c.req.param("workspaceId");
    if (!ws || !UUID.test(ws)) throw new AppError("not_found", "Workspace not found.");
    const p = c.get("principal");
    if (p.kind === "api_key") {
      if (p.workspaceId !== ws) throw new AppError("not_found", "Workspace not found.");
      c.set("role", p.role);
      c.set("brandRestricted", false);
    } else {
      const m = await deps.resolveMembership(ws, p.userId);
      if (!m) throw new AppError("not_found", "Workspace not found.");
      c.set("role", m.role);
      c.set("brandRestricted", m.brandRestricted);
    }
    c.set("workspaceId", ws);
    await next();
  });

export const requirePermission = (permission: Permission) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const p = c.get("principal");
    const role = c.get("role");
    const ok = p.kind === "api_key" ? apiKeyCan(role, p.scopes, permission) : roleCan(role, permission);
    if (!ok) throw new AppError("forbidden", `Missing permission ${permission}.`);
    await next();
  });

/**
 * Brand-level access, mirroring app.brand_perm in the database. Routes may write with the service role,
 * which skips row-level security, so the check has to happen here:
 *  1. the brand is visible to the caller (for a user: through RLS, so brand-restricted members only see
 *     their brands; for an API key: it belongs to the key's workspace), else 404;
 *  2. a per-brand role override replaces the workspace role for the rest of the request.
 */
export async function enterBrand(c: Context<AppEnv>, brandId: string): Promise<Role> {
  const notFound = () => new AppError("not_found", "Brand not found.");
  if (!UUID.test(brandId)) throw notFound();
  const db = c.get("db");
  const seen = await db.from("brands").select("id").eq("workspace_id", c.get("workspaceId")).eq("id", brandId).is("deleted_at", null).maybeSingle();
  if (seen.error) throw fromDbError(seen.error);
  if (!seen.data) throw notFound();
  const p = c.get("principal");
  if (p.kind === "user") {
    const own = await db.from("brand_members").select("role").eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId).eq("user_id", p.userId).maybeSingle();
    if (own.error) throw fromDbError(own.error);
    const override = (own.data as { role?: unknown } | null)?.role;
    if (isRole(override)) c.set("role", override);
  }
  return c.get("role");
}

/**
 * For workspace routes that act on something owned by one brand (a connected account, an analytics connection)
 * and write with the service role: the caller needs `permission` on that brand, by the same rule as enterBrand.
 * Something no brand owns belongs to the whole workspace, which a brand-restricted member can't manage.
 */
export async function assertBrandPermission(c: Context<AppEnv>, brandId: string | null | undefined, permission: Permission): Promise<void> {
  if (!brandId) {
    if (c.get("brandRestricted")) throw new AppError("forbidden", "Your access is limited to some brands, so someone with access to all of them has to do this.");
    return;
  }
  const before = c.get("role");
  const role = await enterBrand(c, brandId);
  c.set("role", before);   // only this check uses the brand's role; the rest of the request keeps its own
  const p = c.get("principal");
  if (!(p.kind === "api_key" ? apiKeyCan(role, p.scopes, permission) : roleCan(role, permission))) throw new AppError("forbidden", `Missing permission ${permission}.`);
}

export const brandContext = createMiddleware<AppEnv>(async (c, next) => {
  await enterBrand(c, c.req.param("brandId") ?? "");
  await next();
});

/** Nobody may change or remove a member ranked above themselves (the database enforces the same for user tokens). */
export async function assertCanManageMember(c: Context<AppEnv>, targetUserId: string): Promise<void> {
  const p = c.get("principal");
  if (p.kind === "user" && p.userId === targetUserId) return;
  const res = await c.get("db").from("workspace_members").select("role").eq("workspace_id", c.get("workspaceId")).eq("user_id", targetUserId).maybeSingle();
  if (res.error) throw fromDbError(res.error);
  const target = (res.data as { role?: unknown } | null)?.role;
  if (isRole(target) && ROLE_RANK[target] > ROLE_RANK[c.get("role")]) throw new AppError("forbidden", "You can't change or remove someone with a higher role than yours.");
}
