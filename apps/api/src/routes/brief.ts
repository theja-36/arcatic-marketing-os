import { AppError, fromDbError, zonedDate } from "@arcatic/core";
import { generateBrief } from "@arcatic/jobs/brief";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { body, ok } from "../http.js";
import { requirePermission as can } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";

const COLS = "id, brief_date, headline, sections, stats, source, created_at, updated_at";
const SettingsSchema = z.object({ enabled: z.boolean(), sendEmail: z.boolean() });

/** The daily business brief: read the latest, refresh now, choose who is emailed. */
export const briefRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();
  const ws = (c: Context<AppEnv>) => c.get("workspaceId");
  const brandId = (c: Context<AppEnv>) => c.req.param("brandId")!;
  const actor = (c: Context<AppEnv>) => { const p = c.get("principal"); return p.kind === "user" ? p.userId : null; };

  /** Read through the caller's client so brand-restricted members only reach their brands. */
  async function assertBrand(c: Context<AppEnv>) {
    const res = await c.get("db").from("brands").select("id").eq("workspace_id", ws(c)).eq("id", brandId(c)).is("deleted_at", null).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    if (!res.data) throw new AppError("not_found", "Brand not found.");
  }
  async function settings(c: Context<AppEnv>) {
    const s = await c.get("db").from("brief_settings").select("enabled, send_email").eq("brand_id", brandId(c)).maybeSingle();
    if (s.error) throw fromDbError(s.error);
    return { enabled: s.data?.enabled ?? true, sendEmail: s.data?.send_email ?? false };
  }

  r.get("/brands/:brandId/briefs", can("analytics.read"), async (c) => {
    await assertBrand(c);
    const limit = Math.min(30, Math.max(1, Number(c.req.query("limit") ?? 14) || 14));
    const res = await c.get("db").from("daily_briefs").select(COLS).eq("workspace_id", ws(c)).eq("brand_id", brandId(c)).order("brief_date", { ascending: false }).limit(limit);
    if (res.error) throw fromDbError(res.error);
    const today = zonedDate(new Date());
    return c.json({ data: res.data ?? [], today, settings: await settings(c) });
  });

  /** Builds today's brief now (replaces today's earlier one). Cheap reads only; no credits, no model. */
  r.post("/brands/:brandId/briefs/refresh", can("analytics.read"), async (c) => {
    await assertBrand(c);
    const { row } = await generateBrief(deps.serviceDb(), { workspaceId: ws(c), brandId: brandId(c), source: "user", userId: actor(c) });
    return c.json(row);
  });

  r.put("/brands/:brandId/briefs/settings", can("brand.update"), async (c) => {
    const input = await body(c, SettingsSchema);
    await assertBrand(c);
    ok(await deps.serviceDb().from("brief_settings").upsert({ brand_id: brandId(c), workspace_id: ws(c), enabled: input.enabled, send_email: input.sendEmail, updated_by: actor(c), updated_at: new Date().toISOString() }, { onConflict: "brand_id" }));
    return c.json(input);
  });

  return r;
};
