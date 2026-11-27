/**
 * Settings → AI (docs/40): what is connected, which model does which job, and connecting a
 * workspace's own OpenRouter account (OAuth with PKCE). A key is never returned by any route.
 */
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { llmConfig, openRouterAuthUrl, openRouterExchange, openRouterKeyInfo, openRouterModels, pkcePair } from "@arcatic/ai";
import { AI_TASKS, AI_TASK_LABELS, AppError, byoFeeRate, isFreeModelId, type ModelSpec } from "@arcatic/core";
import { decryptSecret, encryptSecret } from "@arcatic/database";
import { aiKeyAad, aiLimitsFromEnv, pickRoute, readAiConnection, readModelRoutes, requestBucket, startOfUtcDay } from "@arcatic/jobs/ai-settings";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { body, ok } from "../http.js";
import { requirePermission as can } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";

const VIA: Record<string, string> = { openrouter: "Arcatic AI (through OpenRouter)", anthropic: "Arcatic AI (Anthropic)", openai_compatible: "Arcatic AI (configured model server)" };

export async function aiStatus(deps: ApiDeps, workspaceId: string, env: NodeJS.ProcessEnv = process.env) {
  const own = await readAiConnection(deps.serviceDb(), workspaceId);
  const platform = deps.providers?.ai === false ? null : llmConfig(env);
  const mode = own ? "byo" as const : platform ? "managed" as const : null;
  return {
    mode,
    via: own ? "your OpenRouter account" : platform ? VIA[platform.provider]! : null,
    /** whether models are chosen per task here (OpenRouter), or fixed by the server's own settings */
    routed: !!own || platform?.provider === "openrouter",
    connection: own ? { label: own.key_label, connectedAt: own.connected_at } : null,
  };
}

let catalogue: { at: number; models: ModelSpec[] } | null = null;
export async function modelCatalogue(deps: ApiDeps): Promise<ModelSpec[]> {
  if (!deps.fetchImpl && catalogue && Date.now() - catalogue.at < 10 * 60_000) return catalogue.models;
  const models = await openRouterModels(deps.fetchImpl);
  catalogue = { at: Date.now(), models };
  return models;
}

const RouteSchema = z.object({ task: z.enum(AI_TASKS).exclude(["embeddings"]), model: z.string().trim().min(3).max(200).nullable() });
const CompleteSchema = z.object({ code: z.string().min(4).max(500), state: z.string().min(10).max(200) });

export const aiRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();

  /** Spending and connections are decided by a signed-in person, never by an API key. */
  const person = (c: Context<AppEnv>) => {
    const p = c.get("principal");
    if (p.kind !== "user") throw new AppError("forbidden", "Sign in to change AI settings.");
    return p.userId;
  };
  const audit = async (c: Context<AppEnv>, action: string, after?: Record<string, unknown>) =>
    ok(await deps.serviceDb().from("audit_logs").insert({ workspace_id: c.get("workspaceId"), actor_id: person(c), actor_type: "user", action, entity_type: "workspaces", entity_id: c.get("workspaceId"), ...(after && { after }) }));

  r.get("/:workspaceId/ai", can("workspace.read"), async (c) => {
    const ws = c.get("workspaceId");
    const status = await aiStatus(deps, ws);
    const limits = aiLimitsFromEnv(process.env);
    const routes = status.routed ? await readModelRoutes(deps.serviceDb(), ws) : [];
    let usage: { requestsToday: number; spendTodayUsd: number | null } | null = null;
    if (status.routed && status.mode) {
      const day = startOfUtcDay(new Date());
      const svc = deps.serviceDb();
      const n = await svc.from("ai_request_log").select("id", { count: "exact", head: true }).eq("bucket", requestBucket(status.mode, ws)).gte("at", day);
      if (!n.error) {
        // what Arcatic's own account costs is not the workspace's to see; its own account's spend is
        let spend: number | null = null;
        if (status.mode === "byo") {
          const u = await svc.from("ai_usage").select("cost_usd_micros").eq("workspace_id", ws).eq("mode", "byo").gte("created_at", day).limit(1000);
          spend = u.error ? null : ((u.data ?? []) as Array<{ cost_usd_micros: number | null }>).reduce((a, b) => a + Number(b.cost_usd_micros ?? 0), 0) / 1e6;
        }
        usage = { requestsToday: n.count ?? 0, spendTodayUsd: spend };
      }
    }
    return c.json({
      ...status,
      canConnect: !!(deps.encryptionKey && deps.appUrl),
      feePercent: Math.round(byoFeeRate(process.env) * 100),
      limits: status.routed ? limits : null,
      usage,
      tasks: status.routed ? AI_TASKS.filter((t) => t !== "embeddings").map((task) => {
        const route = pickRoute(routes, ws, task, status.mode ?? "managed", process.env);
        return { task, ...AI_TASK_LABELS[task], model: route?.spec.id ?? null, source: route?.source ?? null };
      }) : [],
    });
  });

  /** Models that can be chosen here: free ones only unless paid calls are switched on. */
  r.get("/:workspaceId/ai/models", can("workspace.update"), async (c) => {
    const limits = aiLimitsFromEnv(process.env);
    const all = await modelCatalogue(deps);
    return c.json({ data: all.filter((m) => limits.allowPaid || isFreeModelId(m.id)).sort((a, b) => a.id.localeCompare(b.id)) });
  });

  r.put("/:workspaceId/ai/routes", can("workspace.update"), async (c) => {
    person(c);
    const { task, model } = await body(c, RouteSchema);
    const ws = c.get("workspaceId");
    const svc = deps.serviceDb();
    if (model === null) {
      ok(await svc.from("ai_model_routes").delete().eq("workspace_id", ws).eq("task", task));
    } else {
      const status = await aiStatus(deps, ws);
      if (!status.routed) throw new AppError("conflict", "Models are set by the server here; there is nothing to choose.");
      if (!isFreeModelId(model) && (!aiLimitsFromEnv(process.env).allowPaid || status.mode !== "byo")) {
        throw new AppError("validation_failed", status.mode !== "byo" ? "Paid models can be chosen only with your own OpenRouter account." : "Paid AI calls are switched off here.");
      }
      const spec = (await modelCatalogue(deps)).find((m) => m.id === model);
      if (!spec) throw new AppError("validation_failed", "That model isn't offered by OpenRouter with JSON answers.");
      ok(await svc.from("ai_model_routes").upsert({ workspace_id: ws, task, model, spec, updated_by: person(c), updated_at: new Date().toISOString() }, { onConflict: "workspace_id,task" }));
    }
    await audit(c, "ai.model_changed", { task, model });
    return c.json({ task, model });
  });

  r.post("/:workspaceId/ai/openrouter/connect", can("workspace.update"), async (c) => {
    const userId = person(c);
    const ws = c.get("workspaceId");
    if (!deps.encryptionKey || !deps.appUrl) throw new AppError("not_configured", "Connecting an account needs ENCRYPTION_KEY and APP_URL on the server.");
    const pkce = pkcePair();
    const id = randomUUID();
    const state = `${id}.${randomBytes(18).toString("base64url")}`;
    ok(await deps.serviceDb().from("ephemeral_secrets").insert({
      id, workspace_id: ws, purpose: `openrouter_pkce:${userId}`,
      ciphertext: encryptSecret(JSON.stringify({ verifier: pkce.verifier, state }), `ai-pkce:${ws}`, deps.encryptionKey),
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    }));
    return c.json({ url: openRouterAuthUrl(`${deps.appUrl.replace(/\/$/, "")}/w/${ws}/settings/ai`, pkce.challenge, state) });
  });

  r.post("/:workspaceId/ai/openrouter/complete", can("workspace.update"), async (c) => {
    const userId = person(c);
    const ws = c.get("workspaceId");
    const { code, state } = await body(c, CompleteSchema);
    const expired = () => new AppError("validation_failed", "That sign-in attempt has expired or was already used. Start again.");
    const id = state.split(".")[0]!;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw expired();
    const svc = deps.serviceDb();
    const found = await svc.from("ephemeral_secrets").select("ciphertext, expires_at").eq("id", id).eq("workspace_id", ws).eq("purpose", `openrouter_pkce:${userId}`).maybeSingle();
    ok(found);
    const row = found.data as { ciphertext: string; expires_at: string } | null;
    if (!row || new Date(row.expires_at) < new Date()) throw expired();
    ok(await svc.from("ephemeral_secrets").delete().eq("id", id).eq("workspace_id", ws));   // one use
    const stored = JSON.parse(decryptSecret(row.ciphertext, `ai-pkce:${ws}`, deps.encryptionKey)) as { verifier: string; state: string };
    const a = Buffer.from(stored.state), b = Buffer.from(state);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw expired();
    const key = await openRouterExchange(code, stored.verifier, deps.fetchImpl);
    const info = await openRouterKeyInfo(key, deps.fetchImpl);   // proves the key works before it is saved
    ok(await svc.from("workspace_ai_connections").upsert({
      workspace_id: ws, gateway: "openrouter", key_ciphertext: encryptSecret(key, aiKeyAad(ws), deps.encryptionKey),
      key_label: info.label && !info.label.includes("sk-") ? info.label : null, connected_by: userId, connected_at: new Date().toISOString(),
    }, { onConflict: "workspace_id" }));
    await audit(c, "ai.connected", { gateway: "openrouter" });
    return c.json({ connected: true, limitUsd: info.limitUsd, freeRequests: info.freeRequests ?? null });
  });

  /** Forgets the key here. Deleting it at OpenRouter is something only its owner can do. */
  r.delete("/:workspaceId/ai/openrouter", can("workspace.update"), async (c) => {
    person(c);
    ok(await deps.serviceDb().from("workspace_ai_connections").delete().eq("workspace_id", c.get("workspaceId")));
    await audit(c, "ai.disconnected", { gateway: "openrouter" });
    return c.json({ connected: false });
  });

  return r;
};
