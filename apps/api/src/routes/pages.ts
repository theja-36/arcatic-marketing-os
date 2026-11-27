/**
 * Landing pages (182): publishing an approved landing-page draft to an address anyone can open.
 * What visitors see is the snapshot taken at publish time; later edits stay private until published again.
 */
import { randomBytes } from "node:crypto";
import { brandRules } from "@arcatic/ai";
import {
  AppError, MAX_PAGE_IMAGES, fromDbError, landingSlug, landingSnapshot, pageLink, renderLandingPage, renderMissingPage, shownDoc, validateDoc,
  type BrandContext, type ContentDoc, type LandingSnapshot,
} from "@arcatic/core";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { body, check, ok } from "../http.js";
import { requirePermission as can } from "../middleware/workspace.js";
import type { ApiDeps, AppEnv } from "../types.js";

const PAGE_COLUMNS = "slug, version, live, published_at, snapshot";
type PageRow = { slug: string; version: number; live: boolean; published_at: string; snapshot: LandingSnapshot };
const PublishSchema = z.object({ ctaUrl: z.string().max(500).nullish(), indexable: z.boolean().default(false) });
const shape = (p: PageRow) => ({ slug: p.slug, path: `/p/${p.slug}`, version: p.version, live: p.live, publishedAt: p.published_at, ctaUrl: p.snapshot.ctaUrl, indexable: p.snapshot.indexable });

/** For people in the workspace. Mounted under /v1/workspaces/:workspaceId. */
export const landingPageRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();
  const brandId = (c: Context<AppEnv>) => c.req.param("brandId")!;

  async function item(c: Context<AppEnv>) {
    const res = await c.get("db").from("content_items").select("id, type, channel, status, language, title, current_version_id")
      .eq("workspace_id", c.get("workspaceId")).eq("brand_id", brandId(c)).eq("id", c.req.param("contentId")!).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    if (!res.data) throw new AppError("not_found", "Content not found.");
    const it = res.data as { id: string; type: string; channel: string | null; status: string; language: string; title: string | null; current_version_id: string | null };
    if (it.type !== "landing_page") throw new AppError("validation_failed", "Only a landing-page draft can be a web page.");
    return it;
  }
  async function page(c: Context<AppEnv>, contentItemId: string) {
    const res = await c.get("db").from("landing_pages").select(PAGE_COLUMNS).eq("workspace_id", c.get("workspaceId")).eq("content_item_id", contentItemId).maybeSingle();
    if (res.error) throw fromDbError(res.error);
    return res.data as unknown as PageRow | null;
  }
  const audit = async (c: Context<AppEnv>, action: string, contentItemId: string, after: Record<string, unknown>) => {
    const p = c.get("principal");
    ok(await deps.serviceDb().from("audit_logs").insert({ workspace_id: c.get("workspaceId"), actor_id: p.kind === "user" ? p.userId : null, actor_type: p.kind === "user" ? "user" : "api_key", action, entity_type: "content_items", entity_id: contentItemId, after }));
  };

  r.get("/brands/:brandId/content/:contentId/page", can("content.read"), async (c) => {
    const it = await item(c);
    const p = await page(c, it.id);
    return c.json({ page: p && shape(p) });
  });

  r.put("/brands/:brandId/content/:contentId/page", can("publish.execute"), async (c) => {
    const i = await body(c, PublishSchema);
    const it = await item(c);
    if (it.status !== "approved" || !it.current_version_id) throw new AppError("conflict", "Only an approved draft can be published. Send it for approval first.");
    const ctaUrl = i.ctaUrl?.trim() ? pageLink(i.ctaUrl) : null;
    if (i.ctaUrl?.trim() && !ctaUrl) throw new AppError("validation_failed", "The button needs an address starting with https://, mailto: or tel:.", { details: [{ path: "ctaUrl", message: "not usable" }] });
    const brand = check(await c.get("db").from("brands").select("name, status, active_kit_version_id").eq("id", brandId(c)).single()) as { name: string; status: string; active_kit_version_id: string | null };
    if (brand.status !== "active") throw new AppError("conflict", "This brand is archived.");
    if (!brand.active_kit_version_id) throw new AppError("validation_failed", "Approve a Brand Kit version first.");
    const kit = (check(await deps.serviceDb().from("brand_contexts").select("context").eq("kit_version_id", brand.active_kit_version_id).single()) as { context: BrandContext }).context;
    const v = check(await c.get("db").from("content_versions").select("version, body, media_asset_ids").eq("id", it.current_version_id).single()) as { version: number; body: { doc?: ContentDoc }; media_asset_ids: string[] | null };
    if (!v.body.doc || !shownDoc(v.body.doc).blocks.length) throw new AppError("validation_failed", "There are no words to put on the page.");
    if (!ctaUrl && v.body.doc.blocks.some((b) => b.kind === "cta" && b.text.trim())) throw new AppError("validation_failed", "Add the address the page's button should open.", { details: [{ path: "ctaUrl", message: "required" }] });
    // the brand checks again on the words visitors will actually see, with today's rules
    const failing = validateDoc("landing_page", shownDoc(v.body.doc), it.channel, brandRules(kit, [])).issues.filter((x) => x.severity === "error" && (x.code === "banned_word" || x.code === "missing_disclaimer"));
    if (failing.length) throw new AppError("validation_failed", `The page would break a brand rule. ${[...new Set(failing.map((x) => x.message))].join(" ")}`);
    const ids = v.media_asset_ids ?? [];
    const found = ids.length
      ? check(await c.get("db").from("media_assets").select("id, kind, status, alt_text").eq("workspace_id", c.get("workspaceId")).in("id", ids)) as Array<{ id: string; kind: string; status: string; alt_text: string | null }>
      : [];
    const images = ids.flatMap((id) => found.filter((a) => a.id === id && a.kind === "image" && a.status === "ready")).slice(0, MAX_PAGE_IMAGES).map((a) => ({ id: a.id, alt: a.alt_text }));
    const snapshot = landingSnapshot({ doc: v.body.doc, fallbackTitle: it.title ?? brand.name, language: it.language, brandName: brand.name, accent: kit.data.visual.colors.find((x) => x.role === "primary")?.hex, ctaUrl, indexable: i.indexable, images });

    const p = c.get("principal");
    const row = { version: v.version, snapshot, live: true, published_by: p.kind === "user" ? p.userId : null, published_at: new Date().toISOString() };
    const had = await page(c, it.id);   // publishing again keeps the address people already have
    const svc = deps.serviceDb();
    const saved = had
      ? check(await svc.from("landing_pages").update(row).eq("workspace_id", c.get("workspaceId")).eq("content_item_id", it.id).select(PAGE_COLUMNS).single())
      : check(await svc.from("landing_pages").insert({ ...row, workspace_id: c.get("workspaceId"), brand_id: brandId(c), content_item_id: it.id, slug: landingSlug(snapshot.title, randomBytes(5).toString("hex")) }).select(PAGE_COLUMNS).single());
    await audit(c, "landing_page.published", it.id, { slug: (saved as unknown as PageRow).slug, version: v.version });
    return c.json({ page: shape(saved as unknown as PageRow) });
  });

  r.delete("/brands/:brandId/content/:contentId/page", can("publish.execute"), async (c) => {
    const it = await item(c);
    const had = await page(c, it.id);
    if (!had?.live) return c.json({ page: had && shape(had) });
    ok(await deps.serviceDb().from("landing_pages").update({ live: false }).eq("workspace_id", c.get("workspaceId")).eq("content_item_id", it.id));
    await audit(c, "landing_page.taken_down", it.id, { slug: had.slug });
    return c.json({ page: shape({ ...had, live: false }) });
  });

  return r;
};

const SLUG = /^[a-z0-9][a-z0-9-]{6,88}$/;
/** Nothing on the page may run, send or load anything from elsewhere. */
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** For visitors: no sign-in. Mounted at /p. */
export const publicPageRoutes = (deps: ApiDeps) => {
  const r = new Hono<AppEnv>();

  /** The published page, or null when it must not be shown: taken down, archived, or the workspace is going. */
  async function live(slug: string) {
    if (!SLUG.test(slug)) return null;
    const svc = deps.serviceDb();
    const one = async <T>(q: PromiseLike<{ data: unknown; error: unknown }>) => {
      const res = await q;
      if (res.error) throw fromDbError(res.error as never);
      return res.data as T | null;
    };
    const p = await one<{ workspace_id: string; brand_id: string; content_item_id: string; snapshot: LandingSnapshot }>(svc.from("landing_pages").select("workspace_id, brand_id, content_item_id, snapshot").eq("slug", slug).eq("live", true).maybeSingle());
    if (!p) return null;
    const [item, brand, workspace, leaving] = await Promise.all([
      one<{ status: string }>(svc.from("content_items").select("status").eq("id", p.content_item_id).maybeSingle()),
      one<{ status: string; deleted_at: string | null }>(svc.from("brands").select("status, deleted_at").eq("id", p.brand_id).maybeSingle()),
      one<{ deleted_at: string | null }>(svc.from("workspaces").select("deleted_at").eq("id", p.workspace_id).maybeSingle()),
      one<Array<unknown>>(svc.from("deletion_requests").select("id").eq("workspace_id", p.workspace_id).is("cancelled_at", null).is("purged_at", null).limit(1)),
    ]);
    if (!item || item.status === "archived" || !brand || brand.status !== "active" || brand.deleted_at || !workspace || workspace.deleted_at || leaving?.length) return null;
    return p;
  }
  const missing = (c: Context<AppEnv>) => c.html(renderMissingPage(), 404, { "content-security-policy": CSP, "cache-control": "no-store" });

  r.get("/:slug", async (c) => {
    const slug = c.req.param("slug");
    const p = await live(slug);
    if (!p) return missing(c);
    return c.html(renderLandingPage(p.snapshot, (n) => `/p/${slug}/img/${n}`), 200, {
      "content-security-policy": CSP, "cache-control": "public, max-age=60",
      ...(!p.snapshot.indexable && { "x-robots-tag": "noindex" }),
    });
  });

  r.get("/:slug/img/:n", async (c) => {
    const p = await live(c.req.param("slug"));
    const n = c.req.param("n");
    const image = p && /^\d$/.test(n) ? p.snapshot.images[Number(n)] : undefined;
    if (!p || !image) return missing(c);
    const svc = deps.serviceDb();
    const a = await svc.from("media_assets").select("storage_path, mime_type, kind, status").eq("workspace_id", p.workspace_id).eq("id", image.id).maybeSingle();
    if (a.error) throw fromDbError(a.error);
    const asset = a.data as { storage_path: string; mime_type: string | null; kind: string; status: string } | null;
    // a file removed from the library leaves the page too
    if (!asset || asset.kind !== "image" || asset.status !== "ready" || !/^image\/(png|jpeg|gif|webp)$/.test(asset.mime_type ?? "")) return missing(c);
    const file = await svc.storage.from("media").download(asset.storage_path);
    if (file.error) return missing(c);
    return new Response(await file.data.arrayBuffer(), { headers: { "content-type": asset.mime_type!, "cache-control": "public, max-age=60" } });
  });

  return r;
};
