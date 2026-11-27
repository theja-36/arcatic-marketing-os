import { compileBrandContext, docFrom, emptyKit } from "@arcatic/core";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const ITEM = "88888888-8888-4888-8888-888888888888";
const SLUG = "monsoon-tea-a1b2c3d4e5";

const kit = await compileBrandContext({ ...emptyKit(BRAND, "Lantern"), facts: { "compliance.disclaimers": { id: "compliance.disclaimers", value: ["Contains milk."], status: "approved", origin: "human", sources: [] } } });
const doc = docFrom([["title", "Monsoon tea"], ["headline", "Monsoon Masala is back"], ["paragraph", "Blended every Monday. Contains milk."], ["cta", "Order now"]]);
const item = { id: ITEM, brand_id: BRAND, type: "landing_page", channel: "website", status: "approved", language: "en", title: "Monsoon page", current_version_id: "v2" };
const snapshot = { title: "Monsoon tea", description: null, language: "en", brandName: "Lantern", accent: null, ctaUrl: "https://example.com/", indexable: false, blocks: [{ kind: "headline", text: "Monsoon Masala is back" }], images: [] };
const row = { slug: SLUG, version: 2, live: true, published_at: "2026-11-27T10:00:00Z", snapshot, workspace_id: WS, brand_id: BRAND, content_item_id: ITEM };

function setup(role: Membership["role"], user: Record<string, unknown[]> = {}, service: Record<string, unknown[]> = {}) {
  const u = fakeDb({
    content_items: [item], content_versions: [{ id: "v2", version: 2, body: { doc }, media_asset_ids: ["img", "clip"] }],
    brands: [{ name: "Lantern", status: "active", active_kit_version_id: "kv" }],
    media_assets: [{ id: "img", kind: "image", status: "ready", alt_text: "A tin" }, { id: "clip", kind: "video", status: "ready", alt_text: null }], ...user,
  });
  const svc = fakeDb({ brand_contexts: [{ context: kit }], landing_pages: [row], content_items: [{ status: "approved" }], brands: [{ status: "active", deleted_at: null }], workspaces: [{ deleted_at: null }], ...service });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role, brandRestricted: false }), userDb: () => u.db, serviceDb: () => svc.db, jobs: (async () => ({})) as never,
  };
  const app = buildApp(deps);
  const call = (method: string, payload?: unknown) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}/content/${ITEM}/page`, { method, body: payload === undefined ? undefined : JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
  const writes = (table: string) => svc.ops.filter((o) => o.table === table);
  return { app, call, writes };
}
const go = { ctaUrl: "https://example.com/order" };

describe("publishing a landing page", () => {
  it("publishes exactly the approved words and ready pictures, and records it", async () => {
    const { call, writes } = setup("editor");
    expect((await call("PUT", go)).status).toBe(200);
    const [insert] = writes("landing_pages");
    expect(insert!.op).toBe("insert");
    const p = insert!.payload as { slug: string; version: number; snapshot: typeof snapshot; content_item_id: string };
    expect(p.slug).toMatch(/^monsoon-tea-[0-9a-f]{10}$/);
    expect(p).toMatchObject({ version: 2, content_item_id: ITEM, workspace_id: WS });
    expect(p.snapshot.blocks.map((b) => b.kind)).toEqual(["headline", "paragraph", "cta"]);
    expect(p.snapshot.images).toEqual([{ id: "img", alt: "A tin" }]);   // the video isn't put on the page
    expect(p.snapshot.indexable).toBe(false);
    expect(writes("audit_logs")[0]!.payload).toMatchObject({ action: "landing_page.published", entity_id: ITEM, actor_type: "user" });
  });

  it("keeps the same address when published again", async () => {
    const { call, writes } = setup("editor", { landing_pages: [row] });
    expect((await call("PUT", go)).status).toBe(200);
    expect(writes("landing_pages").map((o) => o.op)).toEqual(["update"]);
    expect((writes("landing_pages")[0]!.payload as Record<string, unknown>).slug).toBeUndefined();
  });

  it("refuses a draft that isn't approved, or isn't a landing page", async () => {
    for (const status of ["draft", "in_review", "changes_requested", "archived"]) {
      const { call, writes } = setup("owner", { content_items: [{ ...item, status }] });
      expect((await call("PUT", go)).status).toBe(409);
      expect(writes("landing_pages")).toEqual([]);
    }
    expect((await setup("owner", { content_items: [{ ...item, type: "social_post" }] }).call("PUT", go)).status).toBe(422);
  });

  it("needs a safe address for the button", async () => {
    const { call, writes } = setup("editor");
    for (const body of [{}, { ctaUrl: "javascript:alert(1)" }, { ctaUrl: "http://example.com" }]) {
      const res = await call("PUT", body);
      expect(res.status).toBe(422);
      expect((await res.json()).error.details[0].path).toBe("ctaUrl");
    }
    expect(writes("landing_pages")).toEqual([]);
  });

  it("refuses when the words on the page would miss the disclaimer", async () => {
    const hidden = docFrom([["meta_description", "Contains milk."], ["headline", "Monsoon Masala is back"]]);
    const { call, writes } = setup("editor", { content_versions: [{ id: "v2", version: 2, body: { doc: hidden }, media_asset_ids: [] }] });
    const res = await call("PUT", {});
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/Contains milk/);
    expect(writes("landing_pages")).toEqual([]);
  });

  it("is for people who can publish", async () => {
    for (const role of ["contributor", "reviewer", "viewer"] as const) {
      const { call } = setup(role, { landing_pages: [row] });
      expect((await call("PUT", go)).status).toBe(403);
      expect((await call("DELETE")).status).toBe(403);
      expect((await call("GET")).status).toBe(200);
    }
  });

  it("takes a page down", async () => {
    const { call, writes } = setup("editor", { landing_pages: [row] });
    expect((await (await call("DELETE")).json()).page.live).toBe(false);
    expect(writes("landing_pages")[0]).toMatchObject({ op: "update", payload: { live: false } });
    expect(writes("audit_logs")[0]!.payload).toMatchObject({ action: "landing_page.taken_down" });
  });
});

describe("a visitor", () => {
  it("opens a live page without signing in; nothing on it can run or load from elsewhere", async () => {
    const res = await setup("viewer").app.request(`/p/${SLUG}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/html/);
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(await res.text()).toContain("<h1>Monsoon Masala is back</h1>");
  });

  it.each([
    ["taken down", { landing_pages: [{ ...row, live: false }] }],
    ["archived", { content_items: [{ status: "archived" }] }],
    ["its brand archived", { brands: [{ status: "archived", deleted_at: null }] }],
    ["its workspace deleted", { workspaces: [{ deleted_at: "2026-11-01T00:00:00Z" }] }],
    ["its workspace waiting to be deleted", { deletion_requests: [{ id: "d" }] }],
  ])("sees nothing once the page is %s", async (_, service) => {
    const res = await setup("viewer", {}, service).app.request(`/p/${SLUG}`);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("Monsoon");
  });

  it("gets nothing for a made-up address or a picture that isn't on the page", async () => {
    const { app } = setup("viewer");
    expect((await app.request("/p/..%2Fv1%2Fme")).status).toBe(404);
    expect((await app.request(`/p/${SLUG}/img/0`)).status).toBe(404);
    expect((await app.request(`/p/${SLUG}/img/x`)).status).toBe(404);
  });
});
