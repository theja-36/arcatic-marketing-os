import { AppError, CreateOrganizationSchema } from "@arcatic/core";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import { body, check, ok } from "../http.js";
import type { ApiDeps, AppEnv } from "../types.js";
import { exportAccount } from "../privacy.js";
import { enforce } from "../middleware/rate-limit.js";

const userOnly = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("principal").kind !== "user") throw new AppError("forbidden", "This endpoint requires a user session.");
  await next();
});

/** Routes that are about the caller, not a single workspace. User tokens only. */
export const accountRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();

  // Mounted at "/" next to /workspaces/*, so the guard is per route, never r.use().
  r.get("/me", userOnly, async (c) => {
    const db = c.get("db");
    const p = c.get("principal");
    const userId = p.kind === "user" ? p.userId : "";
    const user = check(await db.from("users").select("id, email, full_name, avatar_url, locale, timezone").eq("id", userId).single());
    const memberships = check(
      await db.from("workspace_members").select("role, brand_restricted, workspace:workspaces(id, name, slug, organization_id)").eq("user_id", userId),
    );
    return c.json({ user, memberships });
  });

  /** Delete your own account. Immediate; workspaces you solely own must be handed over or deleted first. */
  r.delete("/me", userOnly, async (c) => {
    const p = c.get("principal");
    const userId = p.kind === "user" ? p.userId : "";
    enforce(c, c.get("limiter"), `del:${userId}`, 3);
    const i = await body(c, z.object({ confirmEmail: z.string().max(320) }));
    const svc = deps.serviceDb();
    const me = check(await svc.from("users").select("email").eq("id", userId).single()) as { email: string };
    if (i.confirmEmail.trim().toLowerCase() !== me.email.toLowerCase()) throw new AppError("validation_failed", "Type your email address exactly to confirm.");
    const owned = check(await svc.from("workspace_members").select("workspace_id").eq("user_id", userId).eq("role", "owner").eq("status", "active")) as Array<{ workspace_id: string }>;
    const sole: string[] = [];
    for (const { workspace_id } of owned) {
      const owners = check(await svc.from("workspace_members").select("user_id").eq("workspace_id", workspace_id).eq("role", "owner").eq("status", "active")) as Array<{ user_id: string }>;
      if (!owners.some((o) => o.user_id !== userId)) sole.push(workspace_id);
    }
    if (sole.length) throw new AppError("conflict", "You are the only owner of a workspace. Make someone else an owner, or delete the workspace and wait until it has been removed.", { details: sole.map((id) => ({ path: "workspace", message: id })) });
    // keys you created stop working with you
    ok(await svc.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("created_by", userId).is("revoked_at", null));
    const gone = await svc.auth.admin.deleteUser(userId);
    if (gone.error) throw new AppError("upstream_error", "The account couldn't be deleted; nothing else changed except your API keys being revoked.", { cause: gone.error });
    return c.body(null, 204);
  });

  r.get("/me/export", userOnly, async (c) => {
    const p = c.get("principal");
    const userId = p.kind === "user" ? p.userId : "";
    enforce(c, c.get("limiter"), `x:${userId}`, 2);
    const data = await exportAccount(c.get("db"), userId);
    c.header("content-disposition", `attachment; filename="arcatic-account-${data.exportedAt.slice(0, 10)}.json"`);
    c.header("cache-control", "no-store");
    return c.json(data);
  });

  r.post("/organizations", userOnly, async (c) => {
    const input = await body(c, CreateOrganizationSchema);
    const workspaceId = check(
      await c.get("db").rpc("create_organization", {
        p_org_name: input.organizationName,
        p_workspace_name: input.workspaceName,
        p_workspace_slug: input.workspaceSlug,
        p_country: input.country,
        p_currency: input.currency,
      }),
    );
    return c.json({ workspaceId }, 201);
  });

  r.get("/workspaces", userOnly, async (c) => {
    const rows = check(await c.get("db").from("workspaces").select("id, name, slug, organization_id, default_language, currency").is("deleted_at", null).order("name"));
    return c.json({ data: rows });
  });

  r.post("/invites/accept", userOnly, async (c) => {
    const { token } = (await c.req.json().catch(() => ({}))) as { token?: string };
    if (!token) throw new AppError("validation_failed", "token is required.");
    const workspaceId = check(await c.get("db").rpc("accept_invite", { p_token: token }));
    return c.json({ workspaceId });
  });

  return r;
};
