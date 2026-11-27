import { TEMPLATES, brandRules, checkImagePrompt } from "@arcatic/ai";
import {
  AppError, CONTENT_TYPE_DEFS, ContentDocSchema, LANGUAGES, PaginationSchema, SIZE_PRESETS, SceneSchema, TEMPLATE_FIELDS, TONE_OPTIONS, TRANSFORMS, VISUAL_TEMPLATES,
  BrandKitSchema, apiKeyCan, bulkRegenerationCheck, canEditContent, classifyEdit, contentCost, diffKits, regenerableIds, sumEstimates, diffDocs, diffScenes, fromDbError, isContentType, isHandWritable, designType, layoutScene, layoutsFor, markHumanEdits, pictureWordIssues, roleCan, starterDoc, validateDoc, validateScene,
  type BrandContext, type ContentDoc, type ContentType, type Estimate, type ModelTier, type Scene, type SizePreset, type VisualTemplate, withoutMarks,
} from "@arcatic/core";
import type { GenerateContentInput } from "@arcatic/jobs";
import { contentMediaIds } from "@arcatic/jobs/publishing";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { body, check, idempotencyKey, ok, parse } from "../http.js";
import { startCostedJob } from "../job-start.js";
import { requirePermission as can } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";

const ITEM_COLUMNS = "id, brand_id, campaign_id, topic_id, project_id, repurpose_run_id, source_ref, type, channel, language, title, status, current_version_id, approved_version_id, source_item_id, template, due_at, assignee_id, created_by, created_at, updated_at, metadata";
const VERSION_LIST = "id, version, origin, transform, base_version, model, prompt_template, credits_cost, created_by, created_at, validation_report, regenerated_block_ids";
const Tier = z.enum(["economy", "standard", "premium"]);
const APPROVAL_COLUMNS = "id, content_item_id, content_version_id, status, comment, requested_by, reviewer_id, due_at, decided_at, created_at";
const DECIDED = ["approved", "rejected", "changes_requested"];
const ApprovalListSchema = z.object({ status: z.enum(["pending", "decided", "approved", "rejected", "changes_requested", "cancelled"]).default("pending") });
type Approval = { id: string; content_item_id: string; content_version_id: string; status: string; comment: string | null; requested_by: string | null; reviewer_id: string | null; due_at: string | null; decided_at: string | null; created_at: string };
type Report = { passed?: boolean; issues?: Array<{ severity: string }>; scene?: { passed?: boolean; issues?: Array<{ severity: string }> } } | null;
type ReviewedVersion = { id: string; version: number; body: { doc?: ContentDoc; scene?: Scene; images?: string[]; video?: { assetId: string; revision?: number } }; validation_report: Report; media_asset_ids: string[] | null };
const FILE_COLUMNS = "id, kind, status, title, alt_text, mime_type, duration_ms, metadata";
const ATTACHMENT_COLUMNS = `${FILE_COLUMNS}, brand_id, width, height`;

/** The checklist in numbers, for the inbox list. */
function checkCounts(report: Report) {
  if (!report) return null;
  const issues = [...(report.issues ?? []), ...(report.scene?.issues ?? [])];
  const count = (severity: string) => issues.filter((i) => i.severity === severity).length;
  return { passed: !!report.passed && (report.scene?.passed ?? true), errors: count("error"), warnings: count("warning") };
}
const TYPE_KEYS = Object.keys(CONTENT_TYPE_DEFS) as [ContentType, ...ContentType[]];

const GenerateSchema = z.object({
  type: z.enum(TYPE_KEYS),
  input: z.record(z.string(), z.unknown()).default({}),
  modelTier: Tier.optional(),
  referenceSourceIds: z.array(z.uuid()).max(10).optional(),
  referenceMediaIds: z.array(z.uuid()).max(4).optional(),
  projectId: z.uuid().optional(),
  visual: z.object({ preset: z.enum(Object.keys(SIZE_PRESETS) as [string, ...string[]]), template: z.enum(Object.keys(VISUAL_TEMPLATES) as [string, ...string[]]), imageAssetId: z.uuid().nullable().optional() }).optional(),
  image: z.object({
    prompt: z.string().trim().min(3).max(1000), preset: z.enum(Object.keys(SIZE_PRESETS) as [string, ...string[]]).default("instagram-square"),
    count: z.number().int().min(1).max(4).default(1), modelKey: z.string().max(60).default("sdxl-base-1.0"),
    productAssetId: z.uuid().optional(), denoise: z.number().min(0.2).max(0.9).optional(),
  }).optional(),
});
const EstimateSchema = z.object({ type: z.enum(TYPE_KEYS), modelTier: Tier.default("standard"), count: z.number().int().min(1).max(4).default(1), mode: z.enum(["create", "regenerate", "transform", "translate"]).default("create") });
const DraftSchema = z.object({ type: z.enum(TYPE_KEYS), channel: z.string().max(40).optional(), title: z.string().trim().min(1).max(200), language: z.string().max(10).default("en"), topicId: z.uuid().optional() });
const DesignSchema = z.object({
  title: z.string().trim().min(1).max(200), template: z.enum(Object.keys(VISUAL_TEMPLATES) as [VisualTemplate, ...VisualTemplate[]]), preset: z.enum(Object.keys(SIZE_PRESETS) as [SizePreset, ...SizePreset[]]),
  headline: z.string().trim().min(1).max(120), subhead: z.string().trim().max(200).optional(), cta: z.string().trim().max(40).optional(), imageAssetId: z.uuid().optional(), language: z.string().max(10).default("en"),
});
/** Where a post graphic of this size is normally published. */
const DESIGN_CHANNEL: Partial<Record<SizePreset, string>> = { "facebook-post": "facebook", "linkedin-post": "linkedin", "x-post": "x" };
const SaveSchema = z.object({ baseVersion: z.number().int().positive(), doc: ContentDocSchema, scene: SceneSchema.optional(), note: z.string().max(300).optional(), mediaAssetIds: z.array(z.uuid()).max(20).optional() });
const RegenerateSchema = z.object({ focus: z.string().max(1000).optional(), blockIds: z.array(z.string()).max(200).optional(), modelTier: Tier.optional() });
const TransformSchema = z.object({ transform: z.enum(TRANSFORMS), tone: z.enum(TONE_OPTIONS).optional(), instruction: z.string().max(500).optional(), blockIds: z.array(z.string()).max(200).optional() });
const TranslateSchema = z.object({ targetLanguage: z.enum(Object.keys(LANGUAGES) as [string, ...string[]]) });
const BulkSchema = z.object({ ids: z.array(z.uuid()).min(1).max(50), focus: z.string().max(1000).optional() });
const DecideSchema = z.object({ decision: z.enum(["approved", "rejected", "changes_requested"]), comment: z.string().max(2000).optional() });
const ListSchema = PaginationSchema.extend({ type: z.string().optional(), status: z.string().optional(), q: z.string().max(100).optional(), campaignId: z.uuid().optional(), projectId: z.uuid().optional() });

export { contentCost };

export const contentRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();
  const actor = (c: Context<AppEnv>) => {
    const p = c.get("principal");
    return p.kind === "user" ? p.userId : null;
  };
  const brandId = (c: Context<AppEnv>) => c.req.param("brandId")!;

  async function item(c: Context<AppEnv>) {
    const res = await c.get("db").from("content_items").select(ITEM_COLUMNS).eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).eq("id", c.req.param("contentId")!).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    if (!res.data) throw new AppError("not_found", "Content not found.");
    return res.data as unknown as { id: string; type: string; channel: string | null; status: string; current_version_id: string | null; language: string; title: string | null; campaign_id: string | null; project_id: string | null };
  }
  async function currentVersion(c: Context<AppEnv>, versionId: string | null) {
    if (!versionId) throw new AppError("conflict", "This content is still being generated.");
    return check(await c.get("db").from("content_versions").select("id, version, body, validation_report, media_asset_ids").eq("id", versionId).single()) as { id: string; version: number; body: { doc?: ContentDoc; scene?: Scene; variants?: ContentDoc[] }; validation_report: unknown; media_asset_ids: string[] | null };
  }
  async function brandContext(c: Context<AppEnv>): Promise<BrandContext> {
    const b = check(await c.get("db").from("brands").select("active_kit_version_id").eq("id", brandId(c)).single());
    if (!b.active_kit_version_id) throw new AppError("validation_failed", "Approve a Brand Kit version first.");
    return (check(await deps.serviceDb().from("brand_contexts").select("context").eq("kit_version_id", b.active_kit_version_id).single()) as { context: BrandContext }).context;
  }
  function startText(c: Context<AppEnv>, key: string, type: ContentType, cost: Estimate, input: Omit<GenerateContentInput, "jobId" | "workspaceId" | "brandId" | "chargeCredits" | "reservationId">, contentItemId?: string) {
    const ws = c.get("workspaceId");
    return startCostedJob(deps, c, {
      idempotencyKey: key, kind: `generate.${type}`, brandId: brandId(c), cost,
      input: { type, mode: input.mode ?? "create", ...input.input, contentItemId: contentItemId ?? null },
      extra: { content_item_id: contentItemId ?? null },
      start: (s, a) => s.generateContent({ ...a, ...input, workspaceId: ws, brandId: brandId(c), contentItemId, requestedBy: actor(c) ?? undefined }),
    });
  }
  /**
   * Files newly attached to a draft must be ready images or videos of this brand (or shared by the workspace).
   * Files already attached are left alone, so one deleted from the library since doesn't block saving.
   */
  async function checkAttachments(c: Context<AppEnv>, ids: string[], already: string[]) {
    const added = ids.filter((id) => !already.includes(id));
    if (!added.length) return;
    const rows = check(await c.get("db").from("media_assets").select("id, kind, status, brand_id").eq("workspace_id", c.get("workspaceId")).in("id", added)) as Array<{ id: string; kind: string; status: string; brand_id: string | null }>;
    const usable = new Set(rows.filter((a) => a.status === "ready" && (a.kind === "image" || a.kind === "video") && (!a.brand_id || a.brand_id === brandId(c))).map((a) => a.id));
    if (added.some((id) => !usable.has(id))) throw new AppError("validation_failed", "Only ready images and videos from this brand's media library can be attached.", { details: [{ path: "mediaAssetIds", message: "not available" }] });
  }
  /** Save a version written by a person (or derived without AI) and return its checklist. */
  async function saveHumanVersion(c: Context<AppEnv>, it: { id: string; type: string; channel: string | null }, prev: { version: number; body: { doc?: ContentDoc; scene?: Scene }; media_asset_ids?: string[] | null }, doc: ContentDoc, scene: Scene | undefined, transform: string | null) {
    if (!isContentType(it.type)) throw new AppError("validation_failed", "Unsupported content type.");
    const brand = await brandContext(c);
    const marked = transform?.startsWith("restore") || transform?.startsWith("variant") ? { doc, changed: [], added: [], removed: [] } : markHumanEdits(prev.body.doc ?? null, doc);
    const validation = validateDoc(it.type, marked.doc, it.channel, brandRules(brand, []));
    const made = prev.body as { scene?: Scene; video?: { words?: string[] }; images?: unknown[] };
    // the design stays on the draft when only words are saved, so it is checked either way
    const design = scene ?? made.scene;
    const banned = brandRules(brand, []).bannedWords;
    const sceneCheck = design ? validateScene(design, { colors: brand.data.visual.colors, fonts: brand.data.visual.fonts }, { bannedWords: banned }) : undefined;
    // boxes alone aren't a post: it needs words, or a file or design to send
    const blank = !marked.doc.blocks.some((b) => b.text.trim()) && !prev.media_asset_ids?.length && !(scene ?? made.scene) && !made.video && !made.images?.length;
    const videoWords = pictureWordIssues(made.video?.words ?? [], banned, "video");
    const found = [...validation.issues, ...videoWords];
    const issues: typeof validation.issues = blank && !found.some((x) => x.code === "empty") ? [{ code: "empty", severity: "error", message: "There's nothing here yet." }, ...found] : found;
    const passed = !blank && validation.passed && !videoWords.length && (sceneCheck?.passed ?? true);
    const svc = deps.serviceDb();
    const v = check(await svc.from("content_versions").insert({
      workspace_id: c.get("workspaceId"), brand_id: brandId(c), content_item_id: it.id, version: prev.version + 1, origin: transform ? "ai_edit" : "human",
      body: { ...prev.body, format: 1, doc: marked.doc, ...(scene && { scene }) }, plain_text: withoutMarks(it.type, marked.doc).blocks.map((b) => b.text).join("\n\n").slice(0, 50_000),
      base_version: prev.version, transform, created_by: actor(c), media_asset_ids: prev.media_asset_ids ?? [], brand_context_version: brand.version, brand_context_hash: brand.hash,
      validation_report: { passed, issues, stats: validation.stats, ...(sceneCheck && { scene: sceneCheck }) },
    }).select(VERSION_LIST).single());   // unique (item, version) turns a concurrent save into a 409
    ok(await svc.from("content_items").update({ current_version_id: v.id }).eq("id", it.id));
    if (!transform && prev.body.doc) {
      const classes = classifyEdit(prev.body.doc, marked.doc);
      if (classes.length) await svc.from("learning_signals").insert({ workspace_id: c.get("workspaceId"), brand_id: brandId(c), content_item_id: it.id, content_version_id: v.id, signal: "edit", edit_class: classes.join(","), details: { changed: marked.changed, added: marked.added, removed: marked.removed }, actor_id: actor(c) });
    }
    return { version: v, validation: { passed, issues, scene: sceneCheck } };
  }
  // ---- read -----------------------------------------------------------------
  r.get("/brands/:brandId/content", can("content.read"), async (c) => {
    const q = parse(ListSchema, c.req.query());
    let query = c.get("db").from("content_items").select(`${ITEM_COLUMNS}, current:content_versions!content_items_current_version_fk(version, validation_report)`)
      .eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).order("updated_at", { ascending: false }).limit(q.limit + 1);
    if (q.type) query = query.eq("type", q.type);
    if (q.status) query = query.eq("status", q.status);
    else query = query.neq("status", "archived");
    if (q.campaignId) query = query.eq("campaign_id", q.campaignId);
    if (q.projectId) query = query.eq("project_id", q.projectId);
    if (q.q) query = query.ilike("title", `%${q.q.replace(/[%_]/g, "")}%`);
    if (q.cursor) query = query.lt("updated_at", q.cursor);
    const rows = check(await query) as Array<Record<string, unknown>>;
    const page = rows.slice(0, q.limit);
    return c.json({ data: page, next_cursor: rows.length > q.limit ? (page.at(-1)?.updated_at as string) : null });
  });

  /**
   * Drafts whose AI-written words used brand details that the approved kit has since changed.
   * Read from the last AI version: a person fixing a typo afterwards doesn't make the facts current.
   * Registered before "/content/:contentId" so "outdated" isn't read as an id.
   */
  r.get("/brands/:brandId/content/outdated", can("content.read"), async (c) => {
    const db = c.get("db");
    const ws = c.get("workspaceId");
    const brand = check(await db.from("brands").select("active_kit_version_id").eq("id", brandId(c)).single()) as { active_kit_version_id: string | null };
    if (!brand.active_kit_version_id) return c.json({ data: [] });
    const items = check(await db.from("content_items").select("id, title, type, status").eq("workspace_id", ws).eq("brand_id", brandId(c))
      .in("status", ["draft", "in_review", "changes_requested", "approved"]).order("updated_at", { ascending: false }).limit(100)) as Array<{ id: string; title: string | null; type: string; status: string }>;
    if (!items.length) return c.json({ data: [] });
    const written = check(await db.from("content_versions").select("content_item_id, version, brand_context_version, depends_on_facts").eq("workspace_id", ws)
      .in("content_item_id", items.map((i) => i.id)).in("origin", ["ai", "ai_edit"]).order("version", { ascending: false })) as Array<{ content_item_id: string; version: number; brand_context_version: number | null; depends_on_facts: string[] | null }>;
    const last = new Map<string, { kit: number; facts: string[] }>();
    for (const v of written) {
      if (!last.has(v.content_item_id) && v.brand_context_version && v.depends_on_facts?.length) last.set(v.content_item_id, { kit: v.brand_context_version, facts: v.depends_on_facts });
    }
    if (!last.size) return c.json({ data: [] });
    const active = check(await db.from("brand_kit_versions").select("version, kit").eq("id", brand.active_kit_version_id).single()) as { version: number; kit: unknown };
    const older = [...new Set([...last.values()].map((v) => v.kit))].filter((v) => v !== active.version);
    if (!older.length) return c.json({ data: [] });
    const kits = check(await db.from("brand_kit_versions").select("version, kit").eq("brand_id", brandId(c)).in("version", older)) as Array<{ version: number; kit: unknown }>;
    const now = BrandKitSchema.parse(active.kit);
    const changed = new Map(kits.map((k) => [k.version, new Set(diffKits(BrandKitSchema.parse(k.kit), now))]));
    return c.json({
      data: items.flatMap((i) => {
        const w = last.get(i.id);
        const facts = w ? w.facts.filter((f) => changed.get(w.kit)?.has(f)) : [];
        return facts.length ? [{ ...i, writtenWith: w!.kit, changed: facts }] : [];
      }),
    });
  });

  r.get("/brands/:brandId/content/:contentId", can("content.read"), async (c) => {
    const it = await item(c);
    const version = it.current_version_id
      ? check(await c.get("db").from("content_versions").select(`${VERSION_LIST}, body, prompt, inputs, source_chunk_ids, depends_on_facts, brand_context_version, media_asset_ids`).eq("id", it.current_version_id).single())
      : null;
    const approvals = check(await c.get("db").from("approvals").select("id, status, comment, requested_by, reviewer_id, decided_at, created_at, content_version_id").eq("content_item_id", it.id).order("created_at", { ascending: false }).limit(10));
    const translations = check(await c.get("db").from("content_items").select("id, type, language, channel, status").eq("source_item_id", it.id));
    const attached = (version as { media_asset_ids?: string[] | null } | null)?.media_asset_ids ?? [];
    const files = attached.length
      ? check(await c.get("db").from("media_assets").select(ATTACHMENT_COLUMNS).eq("workspace_id", c.get("workspaceId")).in("id", attached).neq("status", "deleted"))
      : [];
    return c.json({ ...it, version, files, approvals, translations, editable: canEditContent(it.status as never) });
  });

  r.get("/brands/:brandId/content/:contentId/versions", can("content.read"), async (c) => {
    const it = await item(c);
    return c.json({ data: check(await c.get("db").from("content_versions").select(VERSION_LIST).eq("content_item_id", it.id).order("version", { ascending: false }).limit(100)) });
  });

  r.get("/brands/:brandId/content/:contentId/versions/:version", can("content.read"), async (c) => {
    const it = await item(c);
    return c.json(check(await c.get("db").from("content_versions").select(`${VERSION_LIST}, body, prompt, inputs, source_chunk_ids`).eq("content_item_id", it.id).eq("version", Number(c.req.param("version"))).single()));
  });

  r.post("/brands/:brandId/content/estimate", can("content.read"), async (c) => {
    const i = await body(c, EstimateSchema);
    return c.json(contentCost(i.type, { modelTier: i.modelTier, count: i.count, mode: i.mode }));
  });

  // ---- write by hand (no AI, no credits) ------------------------------------------
  r.post("/brands/:brandId/content/draft", can("content.create"), async (c) => {
    const i = await body(c, DraftSchema);
    if (!isHandWritable(i.type)) throw new AppError("validation_failed", "Only text content can be written here; images and videos have their own editors.");
    const def = CONTENT_TYPE_DEFS[i.type as ContentType];
    const channel = i.channel ?? ("defaultChannel" in def ? def.defaultChannel : null) ?? null;
    if (channel && def.channels && !(def.channels as readonly string[]).includes(channel)) throw new AppError("validation_failed", `${def.label} can't be written for ${channel}.`);
    const brand = await brandContext(c);   // the Brand Kit's rules apply to hand-written drafts too
    const ws = c.get("workspaceId");
    const svc = deps.serviceDb();
    type TopicRow = { id: string; campaign_id: string; status: string; content_item_id: string | null };
    let topic: TopicRow | null = null;
    if (i.topicId) {
      const row = check(await c.get("db").from("campaign_topics").select("id, campaign_id, status, content_item_id").eq("workspace_id", ws).eq("brand_id", brandId(c)).eq("id", i.topicId).single()) as TopicRow;
      if (row.content_item_id) throw new AppError("conflict", "This topic already has a draft.");
      topic = row;
    }
    const created = check(await svc.from("content_items").insert({ workspace_id: ws, brand_id: brandId(c), type: i.type, channel, language: i.language, title: i.title, status: "draft", created_by: actor(c), ...(topic && { topic_id: topic.id, campaign_id: topic.campaign_id }) }).select("id").single()) as { id: string };
    const doc = starterDoc(i.type);
    const validation = validateDoc(i.type as ContentType, doc, channel, brandRules(brand, []));
    const v = check(await svc.from("content_versions").insert({
      workspace_id: ws, brand_id: brandId(c), content_item_id: created.id, version: 1, origin: "human", body: { format: 1, doc }, plain_text: "", created_by: actor(c),
      brand_context_version: brand.version, brand_context_hash: brand.hash, validation_report: { passed: false, issues: validation.issues, stats: validation.stats },
    }).select("id").single()) as { id: string };
    ok(await svc.from("content_items").update({ current_version_id: v.id }).eq("id", created.id));
    if (topic) ok(await svc.from("campaign_topics").update({ content_item_id: created.id, status: "in_production" }).eq("id", topic.id));
    return c.json({ id: created.id }, 201);
  });

  /** A graphic laid out from the person's own words, the brand's colours and a layout. No AI, no credits. */
  r.post("/brands/:brandId/content/design", can("content.create"), async (c) => {
    const i = await body(c, DesignSchema);
    const wants = TEMPLATE_FIELDS[i.template];
    const refuse = (path: string, message: string) => { throw new AppError("validation_failed", message, { details: [{ path, message }] }); };
    if (!layoutsFor(i.preset).includes(i.template)) refuse("template", "That layout doesn't fit this size.");
    if (wants.photo && !i.imageAssetId) refuse("imageAssetId", "Choose a photo for this layout.");
    const brand = await brandContext(c);
    const ws = c.get("workspaceId");
    const imageAssetId = wants.photo ? i.imageAssetId! : null;
    if (imageAssetId) {
      const [a] = check(await c.get("db").from("media_assets").select("id, kind, status, brand_id").eq("workspace_id", ws).eq("id", imageAssetId)) as Array<{ kind: string; status: string; brand_id: string | null }>;
      if (!a || a.kind !== "image" || a.status !== "ready" || (a.brand_id && a.brand_id !== brandId(c))) refuse("imageAssetId", "Only a ready image from this brand's media library can be used.");
    }
    const type = designType(i.preset);
    const channel = type === "static_visual" ? DESIGN_CHANNEL[i.preset] ?? CONTENT_TYPE_DEFS.static_visual.defaultChannel : null;
    const visuals = { colors: brand.data.visual.colors, fonts: brand.data.visual.fonts, logoAssetId: brand.data.visual.logoAssetId ?? null };
    const scene = layoutScene({ template: i.template, preset: i.preset, imageAssetId, copy: { headline: i.headline, subhead: wants.subhead ? i.subhead : undefined, cta: wants.cta ? i.cta : undefined }, brand: visuals });
    // the words posted with the picture; the words on it live in the design
    const doc: ContentDoc = { format: 1, blocks: [{ id: "b1", kind: "caption", text: "", origin: "human" }] };
    const rules = brandRules(brand, []);
    const validation = validateDoc(type, doc, channel, rules);
    const sceneCheck = validateScene(scene, visuals, { bannedWords: rules.bannedWords });
    const svc = deps.serviceDb();
    const created = check(await svc.from("content_items").insert({ workspace_id: ws, brand_id: brandId(c), type, channel, language: i.language, title: i.title, status: "draft", created_by: actor(c) }).select("id").single()) as { id: string };
    const v = check(await svc.from("content_versions").insert({
      workspace_id: ws, brand_id: brandId(c), content_item_id: created.id, version: 1, origin: "human", body: { format: 1, doc, scene }, plain_text: "", created_by: actor(c),
      brand_context_version: brand.version, brand_context_hash: brand.hash, validation_report: { passed: validation.passed && sceneCheck.passed, issues: validation.issues, stats: validation.stats, scene: sceneCheck },
    }).select("id").single()) as { id: string };
    ok(await svc.from("content_items").update({ current_version_id: v.id }).eq("id", created.id));
    return c.json({ id: created.id }, 201);
  });

  /** A linked copy of a draft for another channel: its own checks, edits, approval and schedule. No AI. */
  r.post("/brands/:brandId/content/:contentId/adapt", can("content.create"), async (c) => {
    const { channel } = await body(c, z.object({ channel: z.string().max(40) }));
    const it = await item(c);
    if (!isContentType(it.type) || !isHandWritable(it.type)) throw new AppError("validation_failed", "Only text drafts can be copied to another channel.");
    const def = CONTENT_TYPE_DEFS[it.type];
    if (channel === it.channel || !(def.channels as readonly string[] | null)?.includes(channel)) throw new AppError("validation_failed", `Choose another channel a ${def.label.toLowerCase()} can be written for.`);
    if (!it.current_version_id) throw new AppError("conflict", "This content is still being generated.");
    const cur = check(await c.get("db").from("content_versions").select("version, body, source_chunk_ids, depends_on_facts, media_asset_ids").eq("id", it.current_version_id).single()) as { version: number; body: { doc?: ContentDoc }; source_chunk_ids: string[] | null; depends_on_facts: string[] | null; media_asset_ids: string[] | null };
    if (!cur.body.doc) throw new AppError("validation_failed", "There is no text to copy.");
    const existing = check(await c.get("db").from("content_items").select("id, status").eq("source_item_id", it.id).eq("type", it.type).eq("channel", channel).eq("language", it.language)) as Array<{ id: string; status: string }>;
    const live = existing.find((x) => x.status !== "archived");
    if (live) throw new AppError("conflict", `There is already a ${channel} version.`, { details: { id: live.id } });
    const brand = await brandContext(c);
    const ws = c.get("workspaceId");
    const svc = deps.serviceDb();
    const created = check(await svc.from("content_items").insert({
      workspace_id: ws, brand_id: brandId(c), type: it.type, channel, language: it.language, title: it.title, status: "draft", created_by: actor(c),
      campaign_id: it.campaign_id, project_id: it.project_id, source_item_id: it.id, metadata: { adapted_from_version: cur.version },
    }).select("id").single()) as { id: string };
    const validation = validateDoc(it.type, cur.body.doc, channel, brandRules(brand, []));
    const v = check(await svc.from("content_versions").insert({
      workspace_id: ws, brand_id: brandId(c), content_item_id: created.id, version: 1, origin: "human", body: { format: 1, doc: cur.body.doc },
      plain_text: withoutMarks(it.type, cur.body.doc).blocks.map((b) => b.text).join("\n\n").slice(0, 50_000), created_by: actor(c), brand_context_version: brand.version, brand_context_hash: brand.hash,
      source_chunk_ids: cur.source_chunk_ids ?? [], depends_on_facts: cur.depends_on_facts ?? [], media_asset_ids: cur.media_asset_ids ?? [],
      validation_report: { passed: validation.passed, issues: validation.issues, stats: validation.stats },
    }).select("id").single()) as { id: string };
    ok(await svc.from("content_items").update({ current_version_id: v.id }).eq("id", created.id));
    return c.json({ id: created.id, checklistPassed: validation.passed }, 201);
  });

  // ---- export (the persisted hand-off when nothing can publish) ---------------------
  r.get("/brands/:brandId/content/:contentId/export", can("content.read"), async (c) => {
    const format = z.enum(["md", "txt", "json"]).default("md").parse(c.req.query("format") ?? "md");
    const it = await item(c);
    const cur = await currentVersion(c, it.current_version_id);
    const title = (check(await c.get("db").from("content_items").select("title").eq("id", it.id).single()) as { title: string | null }).title ?? "Untitled";
    const blocks = cur.body.doc?.blocks ?? [];
    const meta = { title, type: it.type, channel: it.channel, language: it.language, status: it.status, version: cur.version, checklistPassed: (cur.validation_report as { passed?: boolean } | null)?.passed ?? null, exportedAt: new Date().toISOString() };
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "draft";
    const text = withoutMarks(it.type, { format: 1, blocks }).blocks.map((b) => b.text).filter(Boolean).join("\n\n");
    const md = blocks.filter((b) => b.text).map((b) => (b.kind === "title" || b.kind === "heading" ? `# ${b.text}` : b.kind === "subject" ? `**Subject:** ${b.text}` : b.kind === "hashtags" ? b.text : b.text)).join("\n\n");
    const out = format === "json" ? JSON.stringify({ ...meta, blocks: blocks.map(({ id, kind, text, origin }) => ({ id, kind, text, origin })) }, null, 2)
      : format === "txt" ? text : `---\n${Object.entries(meta).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n\n${md}\n`;
    return new Response(out, { headers: { "content-type": format === "json" ? "application/json; charset=utf-8" : format === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${slug}.${format}"` } });
  });

  // ---- generate ---------------------------------------------------------------
  r.post("/brands/:brandId/content", can("content.create"), async (c) => {
    const key = idempotencyKey(c);
    const g = await body(c, GenerateSchema);
    const def = CONTENT_TYPE_DEFS[g.type];
    const ws = c.get("workspaceId");
    if (def.category === "image") {
      if (!g.image) throw new AppError("validation_failed", "Describe the image to create.", { details: [{ path: "image.prompt", message: "required" }] });
      const im = g.image;
      const safe = checkImagePrompt(im.prompt);
      if (!safe.ok) throw new AppError("validation_failed", safe.reason);
      const model = check(await c.get("db").from("ai_models").select("key, provider, enabled, commercial_use, kind").eq("key", im.modelKey).maybeSingle()) as { provider: string; enabled: boolean; commercial_use: boolean; kind: string } | null;
      if (!model || model.kind !== "image" || !model.enabled || !model.commercial_use) throw new AppError("validation_failed", `${im.modelKey} isn't available for commercial use here.`);
      if (deps.imageBackends && !deps.imageBackends[model.provider]) throw new AppError("not_configured", `The service for ${im.modelKey} is not configured here, so no image can be made.`, { details: { provider: "comfyui" } });
      if (g.type === "product_photo" && !im.productAssetId) throw new AppError("validation_failed", "Choose the product photo to restyle.");
      const res = await startCostedJob(deps, c, {
        idempotencyKey: key, kind: `generate.${g.type}`, brandId: brandId(c), cost: contentCost(g.type, { count: g.type === "product_photo" ? 1 : im.count }),
        input: { ...im }, start: (s, a) => s.generateImage({ ...a, workspaceId: ws, brandId: brandId(c), contentType: g.type as "image" | "product_photo", ...im, count: g.type === "product_photo" ? 1 : im.count, requestedBy: actor(c) ?? undefined }),
      });
      return c.json({ job: res.job, credits: res.credits }, 202);
    }
    const template = def.template ? TEMPLATES[def.template] : undefined;
    if (!template) throw new AppError("validation_failed", def.category === "video" ? "Videos are made in the video editor." : `${def.label} can't be generated yet.`);
    const input = parse(template.input, { ...g.input, ...(def.channels && !g.input.channel && "defaultChannel" in def && { channel: def.defaultChannel }), ...(g.type === "short_video" && { format: "short" }) });
    if (def.category === "visual" && !g.visual) throw new AppError("validation_failed", "Choose a size and layout.", { details: [{ path: "visual", message: "required" }] });
    if (g.projectId) check(await c.get("db").from("projects").select("id").eq("brand_id", brandId(c)).eq("id", g.projectId).eq("status", "active").maybeSingle());
    const res = await startText(c, key, g.type, contentCost(g.type, { modelTier: g.modelTier }), {
      templateKey: def.template!, contentType: g.type, input, modelTier: g.modelTier, referenceSourceIds: g.referenceSourceIds, referenceMediaIds: g.referenceMediaIds, visual: g.visual, projectId: g.projectId,
    });
    return c.json({ job: res.job, credits: res.credits }, 202);
  });

  // ---- edit -------------------------------------------------------------------
  r.post("/brands/:brandId/content/:contentId/versions", can("content.update"), async (c) => {
    const i = await body(c, SaveSchema);
    const it = await item(c);
    if (!canEditContent(it.status as never)) throw new AppError("conflict", `Content is ${it.status}.`);
    const cur = await currentVersion(c, it.current_version_id);
    if (cur.version !== i.baseVersion) throw new AppError("conflict", "Someone else changed this content. Reload to see their version.", { details: { latestVersion: cur.version } });
    const media = i.mediaAssetIds && [...new Set(i.mediaAssetIds)];
    if (media) await checkAttachments(c, media, cur.media_asset_ids ?? []);
    return c.json(await saveHumanVersion(c, it, media ? { ...cur, media_asset_ids: media } : cur, i.doc, i.scene, null), 201);
  });

  r.post("/brands/:brandId/content/:contentId/restore/:version", can("content.update"), async (c) => {
    const it = await item(c);
    const cur = await currentVersion(c, it.current_version_id);
    const old = check(await c.get("db").from("content_versions").select("version, body, media_asset_ids").eq("content_item_id", it.id).eq("version", Number(c.req.param("version"))).single()) as { version: number; body: { doc: ContentDoc; scene?: Scene }; media_asset_ids: string[] | null };
    // an earlier version comes back with the files it had then
    return c.json(await saveHumanVersion(c, it, { ...cur, media_asset_ids: old.media_asset_ids }, old.body.doc, old.body.scene, `restore:${old.version}`), 201);
  });

  r.post("/brands/:brandId/content/:contentId/variants/:n/use", can("content.update"), async (c) => {
    const it = await item(c);
    const cur = await currentVersion(c, it.current_version_id);
    const n = Number(c.req.param("n"));
    const v = cur.body.variants?.[n];
    if (!v) throw new AppError("not_found", "Variant not found.");
    const variants = [cur.body.doc!, ...(cur.body.variants ?? []).filter((_, i) => i !== n)];
    const res = await saveHumanVersion(c, it, { ...cur, body: { ...cur.body, variants } as never }, v, cur.body.scene, `variant:${n + 1}`);
    return c.json(res, 201);
  });

  for (const action of ["regenerate", "transform", "translate"] as const) {
    r.post(`/brands/:brandId/content/:contentId/${action}`, can(action === "translate" ? "content.create" : "content.update"), async (c) => {
      const key = idempotencyKey(c);
      const it = await item(c);
      if (!isContentType(it.type) || !["text", "visual"].includes(CONTENT_TYPE_DEFS[it.type].category)) throw new AppError("validation_failed", "Only text content can be rewritten.");
      if (action !== "translate" && !canEditContent(it.status as never)) throw new AppError("conflict", `Content is ${it.status}.`);
      const doc = (await currentVersion(c, it.current_version_id)).body.doc;
      const type = it.type as ContentType;
      const template = CONTENT_TYPE_DEFS[type].template!;
      /** A job with no block to change would still charge and still make a new version. */
      const refuseNoop = (ids: string[] | undefined) => {
        if (doc && ids && !ids.length) throw new AppError("validation_failed", "Nothing to rewrite: those blocks are hand-written or locked.");
      };
      if (action === "regenerate") {
        const i = await body(c, RegenerateSchema);
        refuseNoop(doc && regenerableIds(doc, i.blockIds));
        const res = await startText(c, key, type, contentCost(type, { modelTier: i.modelTier, mode: "regenerate" }), { templateKey: template, input: {}, mode: "regenerate", focus: i.focus, blockIds: i.blockIds, modelTier: i.modelTier }, it.id);
        return c.json({ job: res.job, credits: res.credits }, 202);
      }
      if (action === "transform") {
        const i = await body(c, TransformSchema);
        if (i.transform === "tone" && !i.tone) throw new AppError("validation_failed", "Choose a tone.");
        refuseNoop(doc?.blocks.filter((b) => !b.locked && (!i.blockIds?.length || i.blockIds.includes(b.id))).map((b) => b.id));
        const res = await startText(c, key, type, contentCost(type, { mode: "transform", modelTier: i.transform === "fix_grammar" ? "economy" : "standard" }), { templateKey: template, input: {}, mode: "transform", transform: i.transform, tone: i.tone, instruction: i.instruction, blockIds: i.blockIds }, it.id);
        return c.json({ job: res.job, credits: res.credits }, 202);
      }
      const i = await body(c, TranslateSchema);
      if (i.targetLanguage === it.language) throw new AppError("validation_failed", "That's already the content's language.");
      const res = await startText(c, key, type, contentCost(type, { mode: "translate" }), { templateKey: template, input: {}, mode: "translate", targetLanguage: i.targetLanguage }, it.id);
      return c.json({ job: res.job, credits: res.credits }, 202);
    });
  }

  /** What a bulk rewrite would do with each draft, and why any is left alone. */
  async function planBulk(c: Context<AppEnv>, ids: string[]) {
    const rows = check(await c.get("db").from("content_items").select("id, title, type, status, current_version_id").eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).in("id", ids)) as Array<{ id: string; title: string | null; type: string; status: string; current_version_id: string | null }>;
    const versionIds = rows.flatMap((r) => (r.current_version_id ? [r.current_version_id] : []));
    const versions = versionIds.length
      ? (check(await c.get("db").from("content_versions").select("id, body").eq("workspace_id", c.get("workspaceId")).in("id", versionIds)) as Array<{ id: string; body: { doc?: ContentDoc } }>)
      : [];
    const docs = new Map(versions.map((v) => [v.id, v.body.doc]));
    return rows.map((row) => ({ id: row.id, title: row.title, type: row.type, status: row.status, ...bulkRegenerationCheck(row, docs.get(row.current_version_id ?? "")) }));
  }

  /** Regenerate many drafts (e.g. after a Brand Kit change). Human edits are kept in each. */
  async function bulk(c: Context<AppEnv>, key: string, ids: string[], focus?: string) {
    const results = [];
    for (const row of await planBulk(c, ids)) {
      if (row.skipped !== undefined) {
        results.push({ id: row.id, skipped: row.skipped });
        continue;
      }
      const type = row.type as ContentType;
      try {
        const res = await startText(c, `${key}:${row.id}`, type, row.cost, { templateKey: CONTENT_TYPE_DEFS[type].template!, input: {}, mode: "regenerate", focus }, row.id);
        results.push({ id: row.id, job: res.job });
      } catch (e) {
        results.push({ id: row.id, error: e instanceof AppError ? { code: e.code, message: e.message } : { code: "internal", message: "failed to start" } });
        // these would refuse every draft after this one too
        if (e instanceof AppError && ["insufficient_credits", "not_configured", "rate_limited"].includes(e.code)) break;
      }
    }
    return results;
  }

  r.post("/brands/:brandId/content/bulk-regenerate/preview", can("content.update"), async (c) => {
    const i = await body(c, BulkSchema);
    const rows = await planBulk(c, i.ids);
    return c.json({ data: rows, total: sumEstimates(rows.flatMap((row) => (row.cost ? [row.cost] : []))) });
  });

  r.post("/brands/:brandId/content/bulk-regenerate", can("content.update"), async (c) => {
    const key = idempotencyKey(c);
    const i = await body(c, BulkSchema);
    return c.json({ data: await bulk(c, key, i.ids, i.focus) }, 202);
  });

  r.post("/brands/:brandId/content/regenerate-affected", can("content.update"), async (c) => {
    const key = idempotencyKey(c);
    const i = await body(c, z.object({ factIds: z.array(z.string()).min(1).max(100), focus: z.string().max(500).optional() }));
    const affected = check(await c.get("db").rpc("content_affected_by_facts", { p_brand: brandId(c), p_fact_ids: i.factIds })) as Array<{ content_item_id: string }>;
    if (!affected.length) return c.json({ data: [] });
    return c.json({ data: await bulk(c, key, affected.map((a) => a.content_item_id).slice(0, 50), i.focus ?? "Update to match the latest Brand Kit.") }, 202);
  });

  r.post("/brands/:brandId/content/:contentId/:op{archive|unarchive}", can("content.update"), async (c) => {
    const it = await item(c);
    const to = c.req.param("op") === "archive" ? "archived" : "draft";
    if (to === "archived" && it.status === "generating") throw new AppError("conflict", "Wait for generation to finish.");
    ok(await deps.serviceDb().from("content_items").update({ status: to }).eq("id", it.id));
    // an archived draft leaves the Review inbox too; left there, approving it would bring it back
    if (to === "archived") ok(await deps.serviceDb().from("approvals").update({ status: "cancelled", decided_at: new Date().toISOString() }).eq("content_item_id", it.id).eq("status", "pending"));
    return c.json({ status: to });
  });

  // ---- approvals ----------------------------------------------------------------
  r.post("/brands/:brandId/content/:contentId/submit", can("content.update"), async (c) => {
    const it = await item(c);
    const i = await body(c, z.object({ dueAt: z.iso.datetime().optional() }));
    const a = check(await deps.serviceDb().rpc("submit_for_approval", { p_item: it.id, p_version: it.current_version_id, p_actor: actor(c), p_due: i.dueAt ?? null }));
    return c.json(a, 201);
  });

  /** Names for the people on a review. API keys get none: reading approvals doesn't include reading members. */
  async function peopleNames(c: Context<AppEnv>, ids: Array<string | null>) {
    const wanted = [...new Set(ids.filter((x): x is string => !!x))];
    if (!wanted.length || c.get("principal").kind !== "user") return new Map<string, string>();
    const rows = check(await c.get("db").from("users").select("id, email, full_name").in("id", wanted)) as Array<{ id: string; email: string | null; full_name: string | null }>;
    return new Map(rows.map((u) => [u.id, u.full_name || u.email || "A teammate"]));
  }
  const named = (names: Map<string, string>, id: string | null) => (id ? names.get(id) ?? null : null);

  r.get("/brands/:brandId/approvals", can("approval.read"), async (c) => {
    const { status } = parse(ApprovalListSchema, c.req.query());
    const base = c.get("db").from("approvals").select(APPROVAL_COLUMNS).eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c));
    // 100 keeps the follow-up id filters inside the database gateway's URL limit
    const rows = check(await (status === "decided" ? base.in("status", DECIDED).order("decided_at", { ascending: false }).limit(50) : base.eq("status", status).order("created_at").limit(100))) as Approval[];
    if (!rows.length) return c.json({ data: [] });
    const items = check(await c.get("db").from("content_items").select("id, title, type, channel, language").in("id", [...new Set(rows.map((a) => a.content_item_id))])) as Array<{ id: string }>;
    const versions = check(await c.get("db").from("content_versions").select("id, version, validation_report").in("id", [...new Set(rows.map((a) => a.content_version_id))])) as Array<{ id: string; version: number; validation_report: Report }>;
    const names = await peopleNames(c, rows.flatMap((a) => [a.requested_by, a.reviewer_id]));
    return c.json({
      data: rows.map((a) => {
        const v = versions.find((x) => x.id === a.content_version_id);
        return { ...a, item: items.find((x) => x.id === a.content_item_id) ?? null, version: v?.version ?? null, checks: checkCounts(v?.validation_report ?? null), requested_by_name: named(names, a.requested_by), reviewer_name: named(names, a.reviewer_id) };
      }),
    });
  });

  /** One submission as the reviewer needs it: what was sent, its checklist, and what changed since the last decision. */
  r.get("/brands/:brandId/approvals/:approvalId", can("approval.read"), async (c) => {
    const found = await c.get("db").from("approvals").select(APPROVAL_COLUMNS).eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).eq("id", c.req.param("approvalId")).maybeSingle();
    if (found.error) throw fromDbError(found.error);
    const a = found.data as Approval | null;
    if (!a) throw new AppError("not_found", "Review not found.");
    const it = check(await c.get("db").from("content_items").select(ITEM_COLUMNS).eq("id", a.content_item_id).single()) as unknown as { id: string; title: string | null; type: string; channel: string | null; language: string; status: string; current_version_id: string | null };
    const all = check(await c.get("db").from("approvals").select(APPROVAL_COLUMNS).eq("content_item_id", a.content_item_id).order("created_at", { ascending: false }).limit(50)) as Approval[];
    const earlier = all
      .filter((x) => x.id !== a.id && DECIDED.includes(x.status) && x.decided_at && Date.parse(x.decided_at) <= Date.parse(a.created_at))
      .sort((x, y) => Date.parse(y.decided_at!) - Date.parse(x.decided_at!));
    const versionIds = [...new Set([a.content_version_id, ...earlier.map((x) => x.content_version_id)])];
    const versions = check(await c.get("db").from("content_versions").select("id, version, body, validation_report, media_asset_ids").in("id", versionIds)) as ReviewedVersion[];
    const submitted = versions.find((v) => v.id === a.content_version_id);
    if (!submitted) throw new AppError("not_found", "The submitted version no longer exists.");
    const last = earlier[0];
    const before = last ? versions.find((v) => v.id === last.content_version_id) : undefined;
    const names = await peopleNames(c, [a.requested_by, a.reviewer_id, ...earlier.map((x) => x.reviewer_id)]);
    // the files this version would publish, and those of the one last decided on
    const nowIds = contentMediaIds(submitted);
    const beforeIds = before ? contentMediaIds(before) : [];
    const ids = [...new Set([...nowIds, ...beforeIds])];
    const assets = ids.length ? check(await c.get("db").from("media_assets").select(FILE_COLUMNS).eq("workspace_id", c.get("workspaceId")).in("id", ids)) as Array<{ id: string }> : [];
    const files = (list: string[]) => list.map((id) => assets.find((x) => x.id === id) ?? { id, missing: true });
    const differs = (x: unknown, y: unknown) => JSON.stringify(x ?? null) !== JSON.stringify(y ?? null);

    const p = c.get("principal");
    const role = c.get("role");
    const may = p.kind === "api_key" ? apiKeyCan(role, p.scopes, "approval.decide") : roleCan(role, "approval.decide");
    const ws = check(await c.get("db").from("workspaces").select("settings").eq("id", c.get("workspaceId")).single()) as { settings: { requireSeparateApprover?: boolean } | null };
    const current = it.current_version_id === a.content_version_id;
    const blocked = a.status !== "pending" ? null
      : !may ? "Your role can read reviews but not decide them."
      : ws.settings?.requireSeparateApprover && actor(c) && a.requested_by === actor(c) ? "You submitted this, and this workspace needs someone else to review it."
      : !current ? "The draft changed after it was submitted. It needs to be submitted again."
      : null;

    return c.json({
      approval: { id: a.id, status: a.status, comment: a.comment, created_at: a.created_at, due_at: a.due_at, decided_at: a.decided_at, requested_by_name: named(names, a.requested_by), reviewer_name: named(names, a.reviewer_id) },
      item: { id: it.id, title: it.title, type: it.type, channel: it.channel, language: it.language, status: it.status },
      version: { version: submitted.version, doc: submitted.body.doc ?? null, validation_report: submitted.validation_report },
      baseline: last && before ? { version: before.version, decision: last.status, comment: last.comment, decided_at: last.decided_at, reviewer_name: named(names, last.reviewer_id) } : null,
      diff: before?.body.doc && submitted.body.doc ? diffDocs(before.body.doc, submitted.body.doc) : null,
      files: { now: files(nowIds), before: before ? files(beforeIds) : null },
      design: submitted.body.scene || before?.body.scene ? {
        now: submitted.body.scene ?? null, before: before?.body.scene ?? null,
        changes: before?.body.scene && submitted.body.scene ? diffScenes(before.body.scene, submitted.body.scene) : [],
      } : null,
      otherChanges: before ? [
        ...(differs(before.body.scene, submitted.body.scene) ? ["design"] : []),
        ...(differs(beforeIds, nowIds) ? ["media"] : []),
        ...(differs(before.body.video?.revision, submitted.body.video?.revision) ? ["video"] : []),
      ] : [],
      history: earlier.map((x) => ({ id: x.id, status: x.status, comment: x.comment, decided_at: x.decided_at, reviewer_name: named(names, x.reviewer_id), version: versions.find((v) => v.id === x.content_version_id)?.version ?? null })),
      current,
      canDecide: a.status === "pending" && !blocked,
      blocked,
    });
  });

  r.post("/brands/:brandId/approvals/:approvalId/decide", can("approval.decide"), async (c) => {
    const i = await body(c, DecideSchema);
    const a = check(await c.get("db").from("approvals").select("id, status").eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).eq("id", c.req.param("approvalId")).single());
    const ws = check(await c.get("db").from("workspaces").select("settings").eq("id", c.get("workspaceId")).single()) as { settings: { requireSeparateApprover?: boolean } | null };
    if (i.decision !== "approved" && !i.comment?.trim()) throw new AppError("validation_failed", "Say what needs to change.");
    const res = check(await deps.serviceDb().rpc("decide_approval", {
      p_approval: a.id, p_decision: i.decision, p_comment: i.comment ?? null, p_actor: actor(c), p_allow_self: !ws.settings?.requireSeparateApprover,
    }));
    return c.json(res);
  });

  return r;
};
