import { describe, expect, it } from "vitest";
import { memDb } from "../../../packages/jobs/test/mem-db.js";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "22222222-2222-4222-8222-222222222222";
const HIDDEN = "33333333-3333-4333-8333-333333333333";   // a brand the caller can't see
const FOLDER = "44444444-4444-4444-8444-444444444444";
const ASSET = "55555555-5555-4555-8555-555555555555";
const KEY = Buffer.alloc(32, 7).toString("base64");

/** 1×1 PNG header: enough for the sniffer and imageDimensions. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);

function setup(o: { override?: string } = {}) {
  const m = memDb({
    brands: [{ id: BRAND, workspace_id: WS }],
    brand_members: o.override ? [{ workspace_id: WS, brand_id: BRAND, user_id: "u1", role: o.override }] : [],
    media_collections: [{ id: FOLDER, workspace_id: WS, name: "Folder" }],
    media_assets: [{ id: ASSET, workspace_id: WS, brand_id: BRAND, kind: "image", status: "ready", storage_path: `${WS}/${BRAND}/${ASSET}/old.png`, title: "Old", metadata: {} }],
  });
  const removed: string[] = [];
  const fetched: string[] = [];
  const started: unknown[] = [];
  const storage = {
    from: () => ({
      createSignedUploadUrl: async () => ({ data: { signedUrl: "https://storage.test/up", token: "t" }, error: null }),
      createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://storage.test/${p}` }, error: null }),
      remove: async (p: string[]) => (removed.push(...p), { data: null, error: null }),
    }),
  };
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, encryptionKey: KEY,
    resolveMembership: async () => ({ role: "editor", brandRestricted: false }), userDb: () => m.db, serviceDb: () => ({ ...m.db, storage }) as never,
    jobs: (async () => ({ importDriveMedia: async (a: unknown) => (started.push(a), {}) })) as never,
    fetchImpl: (async (u: string) => (fetched.push(u), new Response(PNG, { status: 206 }))) as never,
  };
  const app = buildApp(deps);
  const call = (path: string, payload: unknown) => app.request(`/v1/workspaces/${WS}${path}`, {
    method: "POST", body: JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json", "idempotency-key": "k-123456789" },
  });
  const drive = (extra: object) => call("/media/import-drive", { accessToken: "x".repeat(30), files: [{ id: "file-id-0123", name: "a.png" }], ...extra });
  return { call, drive, tables: m.tables, removed, fetched, started };
}

describe("replacing a brand's file honours the brand role override", () => {
  const newPath = `${WS}/${BRAND}/${ASSET}/r1-new.png`;

  it("refuses a workspace editor who is only a viewer on that brand, and changes nothing", async () => {
    const t = setup({ override: "viewer" });
    expect((await t.call(`/media/${ASSET}/replace`, { filename: "new.png", mimeType: "image/png", bytes: 100 })).status).toBe(403);
    expect((await t.call(`/media/${ASSET}/replace/finalize`, { path: newPath })).status).toBe(403);
    expect(t.tables.media_assets![0]!.storage_path).toBe(`${WS}/${BRAND}/${ASSET}/old.png`);
    expect(t.removed).toEqual([]);
    expect(t.fetched).toEqual([]);
  });

  it("still lets an editor with no override replace the file", async () => {
    const t = setup();
    expect((await t.call(`/media/${ASSET}/replace`, { filename: "new.png", mimeType: "image/png", bytes: 100 })).status).toBe(201);
    expect((await t.call(`/media/${ASSET}/replace/finalize`, { path: newPath })).status).toBe(200);
    expect(t.tables.media_assets![0]!.storage_path).toBe(newPath);
    expect(t.removed).toHaveLength(1);   // the old file (memDb hands out live rows, so its path can't be compared here)
  });
});

describe("Drive import checks the brand and folder before handing off to the service-role job", () => {
  it("refuses a brand the caller can't see", async () => {
    const t = setup();
    expect((await t.drive({ brandId: HIDDEN })).status).toBe(404);
    expect(t.tables.ephemeral_secrets ?? []).toEqual([]);
    expect(t.started).toEqual([]);
  });

  it("refuses a brand where the caller's override can't create media", async () => {
    const t = setup({ override: "viewer" });
    expect((await t.drive({ brandId: BRAND })).status).toBe(403);
    expect(t.tables.ephemeral_secrets ?? []).toEqual([]);
  });

  it("refuses a folder that isn't in this workspace", async () => {
    const t = setup();
    expect((await t.drive({ collectionId: "66666666-6666-4666-8666-666666666666" })).status).toBe(404);
    expect(t.tables.ephemeral_secrets ?? []).toEqual([]);
  });

  it("accepts a visible brand and folder", async () => {
    const t = setup();
    expect((await t.drive({ brandId: BRAND, collectionId: FOLDER })).status).toBe(202);
    expect(t.tables.ephemeral_secrets).toHaveLength(1);
  });
});
