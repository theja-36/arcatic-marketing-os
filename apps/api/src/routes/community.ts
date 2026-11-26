import { AppError, CHANNEL_CAPABILITIES, checkReply, fromDbError } from "@arcatic/core";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { body, check, ok, parse } from "../http.js";
import { requirePermission as can } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";

/**
 * Community inbox. Comments are added by hand/import today — no provider integration reads comments (see core `CHANNEL_CAPABILITIES`).
 * Replies are drafts checked against the Brand Kit; "sent" is only ever recorded when a person says they sent it themselves.
 * Permissions reuse content.read / content.update (reviewers and viewers can read, editors and contributors can reply).
 */
const COMMENT_COLS = "id, channel, source, connected_account_id, content_item_id, post_label, external_id, author_name, author_handle, body, commented_at, status, created_at";
const REPLY_COLS = "id, comment_id, body, status, validation_report, created_at, updated_at";
const ImportSchema = z.object({
  comments: z.array(z.object({
    channel: z.string().trim().min(1).max(40), authorName: z.string().trim().min(1).max(120), authorHandle: z.string().trim().max(120).optional(),
    body: z.string().trim().min(1).max(4000), commentedAt: z.iso.datetime().optional(), postLabel: z.string().trim().max(300).optional(),
    contentItemId: z.uuid().optional(), externalId: z.string().trim().max(200).optional(),
  })).min(1).max(200),
});
const ListSchema = z.object({ status: z.enum(["open", "replied", "ignored"]).optional(), channel: z.string().max(40).optional(), q: z.string().max(100).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) });
const ReplySchema = z.object({ body: z.string().max(4000) });
const SavedSchema = z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(1000) });

export const communityRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();
  const ws = (c: Context<AppEnv>) => c.get("workspaceId");
  const brandId = (c: Context<AppEnv>) => c.req.param("brandId")!;
  const actor = (c: Context<AppEnv>) => { const p = c.get("principal"); return p.kind === "user" ? p.userId : null; };
  const svc = () => deps.serviceDb();

  async function bannedWords(c: Context<AppEnv>): Promise<string[]> {
    const b = check(await c.get("db").from("brands").select("active_kit_version_id").eq("id", brandId(c)).single());
    if (!b.active_kit_version_id) return [];
    const ctx = await svc().from("brand_contexts").select("context").eq("kit_version_id", b.active_kit_version_id).maybeSingle();
    return ((ctx.data?.context as { data?: { vocabulary?: { banned?: string[] } } } | null)?.data?.vocabulary?.banned) ?? [];
  }
  async function comment(c: Context<AppEnv>, id: string) {
    const res = await c.get("db").from("community_comments").select(COMMENT_COLS).eq("workspace_id", ws(c)).eq("brand_id", brandId(c)).eq("id", id).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    if (!res.data) throw new AppError("not_found", "Comment not found.");
    return res.data as unknown as { id: string; channel: string; status: string };
  }
  async function reply(c: Context<AppEnv>, id: string) {
    const res = await c.get("db").from("community_replies").select(REPLY_COLS).eq("workspace_id", ws(c)).eq("brand_id", brandId(c)).eq("id", id).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    if (!res.data) throw new AppError("not_found", "Reply not found.");
    return res.data as unknown as { id: string; comment_id: string; body: string; status: string };
  }

  // What each channel can really do, plus what is connected. Static facts + the workspace's own accounts.
  r.get("/community/capabilities", can("channel.read"), async (c) => {
    const accounts = check(await c.get("db").from("connected_accounts").select("channel, status, enabled, last_synced_at, settings").eq("workspace_id", ws(c)));
    return c.json({
      channels: Object.values(CHANNEL_CAPABILITIES),
      accounts,
      commentSync: { available: false, reason: "No integration reads comments from a social network yet. Postiz can publish replies but cannot read incoming comments, and a direct integration needs each platform's own app review and permissions." },
    });
  });

  r.get("/brands/:brandId/community", can("content.read"), async (c) => {
    const q = parse(ListSchema, c.req.query());
    let query = c.get("db").from("community_comments").select(COMMENT_COLS).eq("workspace_id", ws(c)).eq("brand_id", brandId(c)).order("commented_at", { ascending: false }).limit(q.limit);
    if (q.status) query = query.eq("status", q.status);
    if (q.channel) query = query.eq("channel", q.channel);
    if (q.q) query = query.ilike("body", `%${q.q.replace(/[%_]/g, "")}%`);
    const rows = check(await query) as unknown as Array<{ id: string }>;
    const ids = rows.map((x) => x.id);
    const replies = ids.length ? check(await c.get("db").from("community_replies").select(REPLY_COLS).in("comment_id", ids).order("created_at", { ascending: false })) : [];
    const all = check(await c.get("db").from("community_comments").select("status").eq("workspace_id", ws(c)).eq("brand_id", brandId(c)).limit(5000)) as Array<{ status: string }>;
    const counts = { open: 0, replied: 0, ignored: 0 } as Record<string, number>;
    for (const x of all) counts[x.status] = (counts[x.status] ?? 0) + 1;
    return c.json({ data: rows.map((x) => ({ ...x, replies: (replies as unknown as Array<{ comment_id: string }>).filter((rp) => rp.comment_id === x.id) })), counts });
  });

  r.post("/brands/:brandId/community/import", can("content.update"), async (c) => {
    const i = await body(c, ImportSchema);
    let created = 0, skipped = 0;
    for (const x of i.comments) {
      const ins = await svc().from("community_comments").insert({
        workspace_id: ws(c), brand_id: brandId(c), channel: x.channel.toLowerCase(), source: "manual", author_name: x.authorName, author_handle: x.authorHandle ?? null, body: x.body,
        commented_at: x.commentedAt ?? new Date().toISOString(), post_label: x.postLabel ?? null, content_item_id: x.contentItemId ?? null, external_id: x.externalId ?? null, created_by: actor(c),
      });
      if (ins.error?.code === "23505") skipped++;
      else if (ins.error) throw fromDbError(ins.error);
      else created++;
    }
    return c.json({ created, skipped }, 201);
  });

  r.patch("/brands/:brandId/community/:commentId", can("content.update"), async (c) => {
    const i = await body(c, z.object({ status: z.enum(["open", "ignored"]) }));
    const cm = await comment(c, c.req.param("commentId")!);
    if (cm.status === "replied") throw new AppError("conflict", "This comment already has a reply recorded.");
    ok(await svc().from("community_comments").update({ status: i.status }).eq("id", cm.id));
    return c.json({ id: cm.id, status: i.status });
  });

  r.post("/brands/:brandId/community/:commentId/replies", can("content.update"), async (c) => {
    const i = await body(c, ReplySchema);
    const cm = await comment(c, c.req.param("commentId")!);
    const report = checkReply(i.body, cm.channel, await bannedWords(c));
    const row = check(await svc().from("community_replies").insert({ workspace_id: ws(c), brand_id: brandId(c), comment_id: cm.id, body: i.body, validation_report: report, created_by: actor(c) }).select(REPLY_COLS).single());
    return c.json(row, 201);
  });

  r.patch("/brands/:brandId/community/replies/:replyId", can("content.update"), async (c) => {
    const i = await body(c, ReplySchema);
    const rp = await reply(c, c.req.param("replyId")!);
    if (rp.status !== "draft") throw new AppError("conflict", "A reply that is marked as sent can't be edited.");
    const cm = await comment(c, rp.comment_id);
    const report = checkReply(i.body, cm.channel, await bannedWords(c));
    return c.json(check(await svc().from("community_replies").update({ body: i.body, validation_report: report }).eq("id", rp.id).select(REPLY_COLS).single()));
  });

  // "I sent this myself on the platform." Arcatic does not deliver replies; this only records what a person did.
  r.post("/brands/:brandId/community/replies/:replyId/mark-sent", can("content.update"), async (c) => {
    const rp = await reply(c, c.req.param("replyId")!);
    if (rp.status !== "draft") throw new AppError("conflict", "Already marked as sent.");
    const cm = await comment(c, rp.comment_id);
    const report = checkReply(rp.body, cm.channel, await bannedWords(c));
    if (!report.passed) throw new AppError("validation_failed", "Fix the reply before recording it as sent.", { details: report.issues });
    ok(await svc().from("community_replies").update({ status: "sent_manually", validation_report: report }).eq("id", rp.id));
    ok(await svc().from("community_comments").update({ status: "replied" }).eq("id", cm.id));
    return c.json({ id: rp.id, status: "sent_manually" });
  });

  r.delete("/brands/:brandId/community/replies/:replyId", can("content.update"), async (c) => {
    const rp = await reply(c, c.req.param("replyId")!);
    if (rp.status !== "draft") throw new AppError("conflict", "A reply that is marked as sent can't be deleted.");
    ok(await svc().from("community_replies").delete().eq("id", rp.id));
    return c.body(null, 204);
  });

  // saved replies: shared across the workspace
  r.get("/saved-replies", can("content.read"), async (c) => c.json({ data: check(await c.get("db").from("saved_replies").select("id, title, body, created_at").eq("workspace_id", ws(c)).order("title")) }));
  r.post("/saved-replies", can("content.update"), async (c) => {
    const i = await body(c, SavedSchema);
    const res = await svc().from("saved_replies").insert({ workspace_id: ws(c), title: i.title, body: i.body, created_by: actor(c) }).select("id, title, body").single();
    if (res.error?.code === "23505") throw new AppError("conflict", "A saved reply with that title already exists.");
    return c.json(check(res), 201);
  });
  r.delete("/saved-replies/:id", can("content.update"), async (c) => {
    ok(await svc().from("saved_replies").delete().eq("workspace_id", ws(c)).eq("id", c.req.param("id")!));
    return c.body(null, 204);
  });

  return r;
};
