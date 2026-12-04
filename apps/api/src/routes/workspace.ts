import type { Context } from "hono";
import { assertUploadSize } from "../upload-limit.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  AppError, CreateApiKeySchema, CreateBrandSchema, EstimateSchema, BrandAccessSchema, InviteSchema, PaginationSchema,
  UpdateBrandSchema, UpdateMemberSchema, UpdateWorkspaceSchema, UploadUrlSchema,
  assertWithinLimit, blocksDeletion, canAssignRole, estimateCredits, fromDbError, WORKSPACE_GRACE_DAYS, type PlanLimits,
} from "@arcatic/core";
import { Hono } from "hono";
import { z } from "zod";
import { body, check, ok, parse } from "../http.js";
import { assertCanManageMember, brandContext, requirePermission as can, workspaceContext } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";
import { providerRows } from "../providers.js";
import { brandKitRoutes } from "./brand-kit.js";
import { jobRoutes } from "./jobs.js";
import { aiRoutes, aiStatus } from "./ai.js";
import { knowledgeRoutes } from "./knowledge.js";
import { mediaRoutes } from "./media.js";
import { campaignRoutes } from "./campaigns.js";
import { strategyRoutes } from "./strategy.js";
import { contentRoutes } from "./content.js";
import { landingPageRoutes } from "./pages.js";
import { videoRoutes } from "./video.js";
import { publishingRoutes } from "./publishing.js";
import { analyticsRoutes } from "./analytics.js";
import { growthRoutes } from "./growth.js";
import { communityRoutes } from "./community.js";
import { seoRoutes } from "./seo.js";
import { briefRoutes } from "./brief.js";
import { adsRoutes } from "./ads.js";
import { serviceRoutes } from "./services.js";
import { mobileRoutes } from "./mobile.js";
import { billingRoutes } from "./billing.js";
import { exportWorkspace } from "../privacy.js";
import { enforce } from "../middleware/rate-limit.js";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const workspaceRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();
  r.use("/:workspaceId/*", workspaceContext(deps));
  r.use("/:workspaceId", workspaceContext(deps));
  r.use("/:workspaceId/brands/:brandId", brandContext);
  r.use("/:workspaceId/brands/:brandId/*", brandContext);

  const actorId = (c: { get: (k: "principal") => AppEnv["Variables"]["principal"] }) => {
    const p = c.get("principal");
    return p.kind === "user" ? p.userId : null;
  };

  /** No text a workspace chooses goes into the message, so invites can't be used to send someone else's words. */
  async function emailInvite(to: string, role: string, token: string, inviterId: string | null): Promise<boolean> {
    if (!deps.mailer || !deps.appUrl) return false;
    try {
      const inviter = inviterId ? ((await deps.serviceDb().from("users").select("email").eq("id", inviterId).maybeSingle()).data as { email?: string } | null)?.email : undefined;
      const link = `${deps.appUrl.replace(/\/$/, "")}/invite/${token}`;
      const sent = await deps.mailer.send({
        to,
        subject: "You're invited to a workspace on Arcatic",
        text: `${inviter ?? "A teammate"} invited you to join their workspace on Arcatic Marketing OS as ${role}.\n\nAccept (valid 7 days): ${link}\n\nIf you weren't expecting this, ignore this message.`,
      });
      return sent.sent;
    } catch (e) {
      console.warn(JSON.stringify({ level: "warn", msg: "Invitation email failed", error: e instanceof Error ? e.name : "failed" }));
      return false;
    }
  }

  async function planLimits(ws: string): Promise<PlanLimits> {
    const sub = check(await deps.serviceDb().from("subscriptions").select("plan:plans!subscriptions_plan_key_fkey(limits)").eq("workspace_id", ws).single()) as unknown as {
      plan: { limits: PlanLimits } | null;
    };
    return sub.plan?.limits ?? {};
  }

  // ---- workspace ----------------------------------------------------------
  r.get("/:workspaceId", can("workspace.read"), async (c) => {
    const ws = check(await c.get("db").from("workspaces").select("*").eq("id", c.get("workspaceId")).single());
    return c.json({ ...ws, role: c.get("role") });
  });

  // Which external providers this environment is connected to (configuration only; no secrets). Powers the Integrations page.
  r.get("/:workspaceId/providers", can("workspace.read"), async (c) => {
    let temporalUp: boolean | null = null;
    try {
      await Promise.race([deps.jobs(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 2500))]);
      temporalUp = true;
    } catch { temporalUp = false; }
    const rows = providerRows(process.env, temporalUp);
    // a workspace with its own AI account has AI even where the installation has none
    const ai = await aiStatus(deps, c.get("workspaceId")).catch(() => null);
    if (ai?.mode === "byo") Object.assign(rows.find((x) => x.key === "ai")!, { status: "configured", detail: "Connected via your OpenRouter account" });
    return c.json({ data: rows });
  });

  r.patch("/:workspaceId", can("workspace.update"), async (c) => {
    const input = await body(c, UpdateWorkspaceSchema);
    const ws = check(
      await c.get("db").from("workspaces")
        .update({ name: input.name, default_language: input.defaultLanguage, settings: input.settings })
        .eq("id", c.get("workspaceId")).select("*").single(),
    );
    return c.json(ws);
  });

  // ---- members & invites --------------------------------------------------
  r.get("/:workspaceId/members", can("member.read"), async (c) => {
    const rows = check(
      await c.get("db").from("workspace_members")
        .select("user_id, role, status, brand_restricted, created_at, user:users!workspace_members_user_id_fkey(email, full_name, avatar_url)")
        .eq("workspace_id", c.get("workspaceId")).order("created_at"),
    ) as Array<{ user_id: string; brand_restricted: boolean }>;
    const given = check(await c.get("db").from("brand_members").select("user_id, brand_id").eq("workspace_id", c.get("workspaceId"))) as Array<{ user_id: string; brand_id: string }>;
    return c.json({ data: rows.map((m) => ({ ...m, brand_ids: m.brand_restricted ? given.filter((g) => g.user_id === m.user_id).map((g) => g.brand_id) : null })) });
  });

  /** Handing out brand access: not for people who are themselves limited, and only for brands that exist here. */
  async function assertCanGrantBrands(c: Context<AppEnv>, brandIds: string[] | null | undefined) {
    if (c.get("brandRestricted")) throw new AppError("forbidden", "Your access is limited to some brands, so someone with access to all of them has to do this.");
    if (!brandIds?.length) return;
    const found = check(await c.get("db").from("brands").select("id").eq("workspace_id", c.get("workspaceId")).in("id", brandIds).is("deleted_at", null)) as Array<{ id: string }>;
    if (brandIds.some((id) => !found.some((b) => b.id === id))) throw new AppError("validation_failed", "One of those brands isn't in this workspace.");
  }

  r.put("/:workspaceId/members/:userId/brands", can("member.update"), async (c) => {
    const { brandIds } = await body(c, BrandAccessSchema);
    const ws = c.get("workspaceId"), userId = c.req.param("userId")!;
    if (actorId(c) === userId) throw new AppError("validation_failed", "You can't change your own brand access.");
    await assertCanManageMember(c, userId);
    await assertCanGrantBrands(c, brandIds);
    const db = c.get("db");
    const member = check(await db.from("workspace_members").select("role").eq("workspace_id", ws).eq("user_id", userId).maybeSingle()) as { role: string } | null;
    if (!member) throw new AppError("not_found", "Member not found.");
    if (member.role === "owner") throw new AppError("validation_failed", "Owners always see every brand.");
    // limit first, then adjust the list: a failure part-way leaves less access, never more
    ok(await db.from("workspace_members").update({ brand_restricted: brandIds !== null }).eq("workspace_id", ws).eq("user_id", userId));
    if (brandIds) {
      const rows = check(await db.from("brand_members").select("brand_id").eq("workspace_id", ws).eq("user_id", userId)) as Array<{ brand_id: string }>;
      // rows that stay keep any per-brand role
      for (const row of rows.filter((x) => !brandIds.includes(x.brand_id))) ok(await db.from("brand_members").delete().eq("workspace_id", ws).eq("user_id", userId).eq("brand_id", row.brand_id));
      const add = brandIds.filter((id) => !rows.some((x) => x.brand_id === id));
      if (add.length) ok(await db.from("brand_members").insert(add.map((brand_id) => ({ workspace_id: ws, user_id: userId, brand_id }))));
    }
    return c.json({ brand_ids: brandIds });
  });

  r.post("/:workspaceId/invites", can("member.invite"), async (c) => {
    const input = await body(c, InviteSchema);
    if (!canAssignRole(c.get("role"), input.role)) throw new AppError("forbidden", "You cannot invite above your own role.");
    await assertCanGrantBrands(c, input.brandIds);
    const ws = c.get("workspaceId");
    enforce(c, c.get("limiter"), `invite:${ws}`, 20);   // each one can send an email
    const limits = await planLimits(ws);
    const { count } = await deps.serviceDb().from("workspace_members").select("user_id", { count: "exact", head: true }).eq("workspace_id", ws);
    assertWithinLimit(limits, "max_seats", count ?? 0);

    const token = randomBytes(32).toString("base64url");
    const invite = check(
      await deps.serviceDb().from("workspace_invites")
        .insert({ workspace_id: ws, email: input.email, role: input.role, brand_ids: input.brandIds ?? null, token_hash: sha256(token), invited_by: actorId(c) })
        .select("id, email, role, expires_at").single(),
    );
    // Best effort: the inviter always gets the link too, and is told whether the email went.
    return c.json({ ...invite, token, emailed: await emailInvite(input.email, input.role, token, actorId(c)) }, 201);
  });

  r.patch("/:workspaceId/members/:userId", can("member.update"), async (c) => {
    const input = await body(c, UpdateMemberSchema);
    if (input.role && !canAssignRole(c.get("role"), input.role)) throw new AppError("forbidden", "You cannot grant a role above your own.");
    if (input.brandRestricted !== undefined) {
      // same rules as PUT …/brands: nobody lifts their own limit, and a limited member can't change anyone's
      if (actorId(c) === c.req.param("userId")) throw new AppError("validation_failed", "You can't change your own brand access.");
      await assertCanGrantBrands(c, null);
    }
    await assertCanManageMember(c, c.req.param("userId")!);
    const row = check(
      await c.get("db").from("workspace_members")
        .update({ role: input.role, status: input.status, brand_restricted: input.brandRestricted })
        .eq("workspace_id", c.get("workspaceId")).eq("user_id", c.req.param("userId"))
        .select("user_id, role, status, brand_restricted").single(),
    );
    return c.json(row);
  });

  r.delete("/:workspaceId/members/:userId", async (c, next) => {
    // members may always leave; removing others needs member.remove
    if (actorId(c) === c.req.param("userId")) return next();
    return can("member.remove")(c, next);
  }, async (c) => {
    await assertCanManageMember(c, c.req.param("userId")!);
    ok(await c.get("db").from("workspace_members").delete().eq("workspace_id", c.get("workspaceId")).eq("user_id", c.req.param("userId")));
    return c.body(null, 204);
  });

  // ---- brands -------------------------------------------------------------
  r.get("/:workspaceId/brands", can("brand.read"), async (c) => {
    const rows = check(
      await c.get("db").from("brands").select("id, name, website_url, industry, languages, status, logo_asset_id, active_kit_version_id, kit_completeness, created_at")
        .eq("workspace_id", c.get("workspaceId")).is("deleted_at", null).order("created_at"),
    );
    return c.json({ data: rows });
  });

  r.post("/:workspaceId/brands", can("brand.create"), async (c) => {
    const input = await body(c, CreateBrandSchema);
    const ws = c.get("workspaceId");
    const { count } = await deps.serviceDb().from("brands").select("id", { count: "exact", head: true }).eq("workspace_id", ws).is("deleted_at", null);
    assertWithinLimit(await planLimits(ws), "max_brands", count ?? 0);
    const brand = check(
      await c.get("db").from("brands")
        .insert({ workspace_id: ws, name: input.name, website_url: input.websiteUrl, industry: input.industry, languages: input.languages, created_by: actorId(c) })
        .select("*").single(),
    );
    return c.json(brand, 201);
  });

  r.get("/:workspaceId/brands/:brandId", can("brand.read"), async (c) => {
    const brand = check(await c.get("db").from("brands").select("*").eq("workspace_id", c.get("workspaceId")).eq("id", c.req.param("brandId")).is("deleted_at", null).single());
    return c.json(brand);
  });

  r.patch("/:workspaceId/brands/:brandId", can("brand.update"), async (c) => {
    const input = await body(c, UpdateBrandSchema);
    const brand = check(
      await c.get("db").from("brands")
        .update({ name: input.name, website_url: input.websiteUrl, industry: input.industry, languages: input.languages, status: input.status })
        .eq("workspace_id", c.get("workspaceId")).eq("id", c.req.param("brandId")).select("*").single(),
    );
    return c.json(brand);
  });

  r.delete("/:workspaceId/brands/:brandId", can("brand.delete"), async (c) => {
    // soft delete; purge job removes data after the retention window
    ok(await deps.serviceDb().from("brands").update({ deleted_at: new Date().toISOString(), status: "archived" })
      .eq("workspace_id", c.get("workspaceId")).eq("id", c.req.param("brandId")));
    return c.body(null, 204);
  });

  // ---- API keys -----------------------------------------------------------
  r.get("/:workspaceId/api-keys", can("apikey.manage"), async (c) => {
    const rows = check(
      await deps.serviceDb().from("api_keys").select("id, name, prefix, role, scopes, last_used_at, expires_at, revoked_at, created_at")
        .eq("workspace_id", c.get("workspaceId")).order("created_at", { ascending: false }),
    );
    return c.json({ data: rows });
  });

  r.post("/:workspaceId/api-keys", can("apikey.manage"), async (c) => {
    const input = await body(c, CreateApiKeySchema);
    if (!canAssignRole(c.get("role"), input.role)) throw new AppError("forbidden", "Key role cannot exceed your own.");
    // A key acts for the person who made it (see effectiveKeyRole), so it must be made by a signed-in person;
    // a key minting keys could also shed its own scopes.
    if (c.get("principal").kind !== "user") throw new AppError("forbidden", "Sign in to create API keys; a key can't create another key.");
    // a key sees every brand, so it would undo the limit
    if (c.get("brandRestricted")) throw new AppError("forbidden", "Your access is limited to some brands, so you can't create API keys.");
    const id = randomUUID();
    const prefix = `ak_live_${id.slice(0, 8)}`;
    const key = `${prefix}.${randomBytes(32).toString("base64url")}`;
    const row = check(
      await deps.serviceDb().from("api_keys")
        .insert({ id, workspace_id: c.get("workspaceId"), name: input.name, prefix, secret_hash: sha256(key), role: input.role, scopes: input.scopes, expires_at: input.expiresAt, created_by: actorId(c) })
        .select("id, name, prefix, role, scopes, expires_at, created_at").single(),
    );
    return c.json({ ...row, key }, 201);  // shown exactly once
  });

  r.delete("/:workspaceId/api-keys/:keyId", can("apikey.manage"), async (c) => {
    ok(await deps.serviceDb().from("api_keys").update({ revoked_at: new Date().toISOString() })
      .eq("workspace_id", c.get("workspaceId")).eq("id", c.req.param("keyId")).is("revoked_at", null));
    return c.body(null, 204);
  });

  // ---- media --------------------------------------------------------------
  r.post("/:workspaceId/media/upload-url", can("media.create"), async (c) => {
    const input = await body(c, UploadUrlSchema);
    assertUploadSize(input.bytes);
    const ws = c.get("workspaceId");
    const id = randomUUID();
    const safeName = input.filename.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 120);
    const path = `${ws}/${input.brandId ?? "_"}/${id}/${safeName}`;
    const kind = input.mimeType.startsWith("image/") ? "image" : input.mimeType.startsWith("video/") ? "video" : input.mimeType.startsWith("audio/") ? "audio" : "document";
    check(
      await c.get("db").from("media_assets")
        .insert({ id, workspace_id: ws, brand_id: input.brandId ?? null, collection_id: input.collectionId ?? null, kind, status: "pending", storage_path: path, mime_type: input.mimeType, bytes: input.bytes, title: input.filename, created_by: actorId(c), ...(input.purpose && { metadata: { purpose: input.purpose } }) })
        .select("id").single(),
    );
    const signed = check(await deps.serviceDb().storage.from("media").createSignedUploadUrl(path));
    return c.json({ assetId: id, path, uploadUrl: signed.signedUrl, token: signed.token }, 201);
  });

  // ---- credits ------------------------------------------------------------
  r.get("/:workspaceId/credits", can("billing.read"), async (c) => {
    const w = check(await c.get("db").from("credits").select("balance, held, updated_at").eq("workspace_id", c.get("workspaceId")).single());
    const balance = Number(w.balance);
    const held = Number(w.held);
    return c.json({ balance, held, available: balance - held, updatedAt: w.updated_at });
  });

  r.get("/:workspaceId/credits/transactions", can("billing.read"), async (c) => {
    const q = parse(PaginationSchema, c.req.query());
    let query = c.get("db").from("credit_transactions").select("id, delta, kind, reference, balance_after, created_at")
      .eq("workspace_id", c.get("workspaceId")).order("id", { ascending: false }).limit(q.limit + 1);
    if (q.cursor) query = query.lt("id", Number(q.cursor));
    const rows = check(await query);
    const page = rows.slice(0, q.limit);
    return c.json({ data: page, next_cursor: rows.length > q.limit ? String(page.at(-1)?.id) : null });
  });

  r.post("/:workspaceId/credits/estimate", can("content.create"), async (c) => {
    return c.json(estimateCredits(await body(c, EstimateSchema)));
  });

  // ---- data export ---------------------------------------------------------
  // owners and admins only, signed in themselves (never an API key)
  // ---- delete workspace (audit D-05): a request, a grace period, then the maintenance job removes it
  const openRequest = (ws: string) => deps.serviceDb().from("deletion_requests").select("id, requested_at, purge_after, last_error").eq("workspace_id", ws).is("cancelled_at", null).is("purged_at", null).maybeSingle();

  r.get("/:workspaceId/deletion", can("workspace.delete"), async (c) => {
    const found = await openRequest(c.get("workspaceId"));
    if (found.error) throw fromDbError(found.error);
    return c.json({ request: found.data ?? null, graceDays: WORKSPACE_GRACE_DAYS, mode: deps.purgeMode ?? "dry_run" });
  });

  r.post("/:workspaceId/deletion", can("workspace.delete"), async (c) => {
    const p = c.get("principal");
    if (p.kind !== "user") throw new AppError("forbidden", "Deleting a workspace needs a signed-in owner.");
    const i = await body(c, z.object({ confirmName: z.string().max(200) }));
    const ws = c.get("workspaceId");
    const w = check(await deps.serviceDb().from("workspaces").select("name").eq("id", ws).single()) as { name: string };
    if (i.confirmName.trim() !== w.name) throw new AppError("validation_failed", "Type the workspace name exactly to confirm.");
    const sub = await deps.serviceDb().from("subscriptions").select("plan_key, status").eq("workspace_id", ws).maybeSingle();
    if (sub.error) throw fromDbError(sub.error);
    if (blocksDeletion(sub.data as { plan_key: string; status: string } | null)) throw new AppError("conflict", "Cancel the paid plan first (Billing); then delete the workspace.");
    const purgeAfter = new Date(Date.now() + WORKSPACE_GRACE_DAYS * 86_400_000).toISOString();
    const ins = await deps.serviceDb().from("deletion_requests").insert({ workspace_id: ws, requested_by: p.userId, purge_after: purgeAfter }).select("id, requested_at, purge_after").single();
    if (ins.error?.code === "23505") throw new AppError("conflict", "Deletion is already scheduled.");
    if (ins.error) throw fromDbError(ins.error);
    ok(await deps.serviceDb().from("audit_logs").insert({ workspace_id: ws, actor_id: p.userId, actor_type: "user", action: "request_deletion", entity_type: "workspaces", entity_id: ws }));
    return c.json({ request: ins.data }, 201);
  });

  r.delete("/:workspaceId/deletion", can("workspace.delete"), async (c) => {
    const p = c.get("principal");
    if (p.kind !== "user") throw new AppError("forbidden", "Cancelling needs a signed-in owner.");
    const ws = c.get("workspaceId");
    const done = await deps.serviceDb().from("deletion_requests").update({ cancelled_at: new Date().toISOString(), cancelled_by: p.userId })
      .eq("workspace_id", ws).is("cancelled_at", null).is("purged_at", null).is("purge_started_at", null).select("id");
    if (done.error) throw fromDbError(done.error);
    if (!done.data?.length) throw new AppError("conflict", "There's nothing to cancel, or removal has already started.");
    return c.body(null, 204);
  });

  r.get("/:workspaceId/export", can("workspace.update"), async (c) => {
    const p = c.get("principal");
    if (p.kind !== "user") throw new AppError("forbidden", "Exports need a user session.");
    const ws = c.get("workspaceId");
    enforce(c, c.get("limiter"), `x:${ws}`, 2);
    const data = await exportWorkspace(c.get("db"), ws);
    ok(await deps.serviceDb().from("audit_logs").insert({ workspace_id: ws, actor_id: p.userId, actor_type: "user", action: "export", entity_type: "workspace", entity_id: ws, request_id: c.get("requestId") }));
    c.header("content-disposition", `attachment; filename="arcatic-workspace-${ws.slice(0, 8)}-${data.exportedAt.slice(0, 10)}.json"`);
    c.header("cache-control", "no-store");
    return c.json(data);
  });

  // ---- audit --------------------------------------------------------------
  r.get("/:workspaceId/audit-logs", can("audit.read"), async (c) => {
    const q = parse(PaginationSchema, c.req.query());
    let query = c.get("db").from("audit_logs").select("id, actor_id, actor_type, action, entity_type, entity_id, created_at")
      .eq("workspace_id", c.get("workspaceId")).order("id", { ascending: false }).limit(q.limit + 1);
    if (q.cursor) query = query.lt("id", Number(q.cursor));
    const rows = check(await query);
    const page = rows.slice(0, q.limit);
    return c.json({ data: page, next_cursor: rows.length > q.limit ? String(page.at(-1)?.id) : null });
  });

  r.route("/", aiRoutes(deps));
  r.route("/:workspaceId", jobRoutes(deps));
  r.route("/:workspaceId", brandKitRoutes(deps));
  r.route("/:workspaceId", knowledgeRoutes(deps));
  r.route("/:workspaceId", mediaRoutes(deps));
  r.route("/:workspaceId", strategyRoutes(deps));
  r.route("/:workspaceId", campaignRoutes(deps));
  r.route("/:workspaceId", contentRoutes(deps));
  r.route("/:workspaceId", landingPageRoutes(deps));
  r.route("/:workspaceId", videoRoutes(deps));
  r.route("/:workspaceId", publishingRoutes(deps));
  r.route("/:workspaceId", analyticsRoutes(deps));
  r.route("/:workspaceId", growthRoutes(deps));
  r.route("/:workspaceId", communityRoutes(deps));
  r.route("/:workspaceId", seoRoutes(deps));
  r.route("/:workspaceId", briefRoutes(deps));
  r.route("/:workspaceId", adsRoutes(deps));
  r.route("/:workspaceId", serviceRoutes(deps));
  r.route("/:workspaceId", mobileRoutes(deps));
  r.route("/:workspaceId", billingRoutes(deps));
  return r;
};
