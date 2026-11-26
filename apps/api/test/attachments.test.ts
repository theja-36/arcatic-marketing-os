import { compileBrandContext, docFrom, emptyKit, starterDoc } from "@arcatic/core";
import { describe, expect, it } from "vitest";
import { memDb } from "../../../packages/jobs/test/mem-db.js";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const ITEM = "88888888-8888-4888-8888-888888888888";
const asset = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`;
const [PHOTO, SHARED, OTHER_BRAND, UPLOADING, DOCUMENT, OTHER_WS, GONE] = [1, 2, 3, 4, 5, 6, 7].map(asset) as [string, string, string, string, string, string, string];

const file = (id: string, over: Record<string, unknown> = {}) => ({ id, workspace_id: WS, brand_id: BRAND, kind: "image", status: "ready", title: "Photo", ...over });
const doc = docFrom([["hook", "Fresh idli"], ["cta", "Order now"]]);

async function setup(role: Membership["role"], attached: string[] = [], earlier: string[] = []) {
  const m = memDb({
    brands: [{ id: BRAND, workspace_id: WS, active_kit_version_id: "kv" }],
    brand_contexts: [{ kit_version_id: "kv", context: await compileBrandContext(emptyKit(BRAND, "A")) }],
    content_items: [{ id: ITEM, workspace_id: WS, brand_id: BRAND, type: "social_post", channel: "instagram", language: "en", status: "draft", current_version_id: "v2" }],
    content_versions: [
      { id: "v1", content_item_id: ITEM, version: 1, body: { format: 1, doc }, media_asset_ids: earlier },
      { id: "v2", content_item_id: ITEM, version: 2, body: { format: 1, doc }, media_asset_ids: attached },
    ],
    media_assets: [
      file(PHOTO), file(SHARED, { brand_id: null }), file(OTHER_BRAND, { brand_id: "someone-else" }), file(UPLOADING, { status: "pending" }),
      file(DOCUMENT, { kind: "document" }), file(OTHER_WS, { workspace_id: "elsewhere" }), file(GONE, { status: "deleted" }),
    ],
  });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role, brandRestricted: false }), userDb: () => m.db, serviceDb: () => m.db, jobs: (async () => ({})) as never,
  };
  const app = buildApp(deps);
  const call = (method: string, path: string, payload?: unknown) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}/content/${ITEM}${path}`, { method, body: payload === undefined ? undefined : JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
  const newest = () => m.tables.content_versions!.at(-1)!.media_asset_ids;
  return { call, newest, tables: m.tables };
}
const save = (call: Awaited<ReturnType<typeof setup>>["call"], mediaAssetIds?: string[]) => call("POST", "/versions", { baseVersion: 2, doc, mediaAssetIds });

describe("attaching files to a draft", () => {
  it("saves this brand's and shared files in the order given, without repeats", async () => {
    const { call, newest } = await setup("editor");
    expect((await save(call, [SHARED, PHOTO, SHARED])).status).toBe(201);
    expect(newest()).toEqual([SHARED, PHOTO]);
  });

  it("removes them all when given an empty list, and keeps them when not told", async () => {
    const cleared = await setup("editor", [PHOTO]);
    await save(cleared.call, []);
    expect(cleared.newest()).toEqual([]);
    const kept = await setup("editor", [PHOTO]);
    await save(kept.call);
    expect(kept.newest()).toEqual([PHOTO]);
  });

  it.each([["another brand's", OTHER_BRAND], ["an unfinished", UPLOADING], ["a document", DOCUMENT], ["another workspace's", OTHER_WS], ["a deleted", GONE], ["an unknown", asset(9)]])(
    "refuses %s file and saves nothing", async (_, id) => {
      const { call, tables } = await setup("editor");
      expect((await save(call, [PHOTO, id])).status).toBe(422);
      expect(tables.content_versions).toHaveLength(2);
    });

  it("does not block a save because a file already attached has since been deleted", async () => {
    const { call, newest } = await setup("editor", [GONE]);
    expect((await save(call, [GONE, PHOTO])).status).toBe(201);
    expect(newest()).toEqual([GONE, PHOTO]);
  });

  it("fails the checklist when every box is blank, unless a file goes with the draft", async () => {
    const blank = starterDoc("social_post");
    const passed = async (mediaAssetIds: string[]) => {
      const { call } = await setup("editor");
      const res = (await (await call("POST", "/versions", { baseVersion: 2, doc: blank, mediaAssetIds })).json()) as { validation: { passed: boolean; issues: Array<{ code: string }> } };
      return res.validation;
    };
    const empty = await passed([]);
    expect(empty.passed).toBe(false);
    expect(empty.issues.map((i) => i.code)).toEqual(["empty"]);
    expect((await passed([PHOTO])).passed).toBe(true);
  });

  it("is refused to viewers", async () => {
    const { call } = await setup("viewer");
    expect((await save(call, [PHOTO])).status).toBe(403);
  });

  it("lists the attached files with the draft, leaving out deleted ones", async () => {
    const { call } = await setup("viewer", [PHOTO, GONE]);
    const d = (await (await call("GET", "")).json()) as { files: Array<{ id: string }> };
    expect(d.files.map((f) => f.id)).toEqual([PHOTO]);
  });

  it("brings back an earlier version's files when it is restored", async () => {
    const { call, newest } = await setup("editor", [PHOTO], [SHARED]);
    expect((await call("POST", "/restore/1")).status).toBe(201);
    expect(newest()).toEqual([SHARED]);
  });

  it("copies them to another channel's draft", async () => {
    const { call, newest } = await setup("editor", [PHOTO]);
    expect((await call("POST", "/adapt", { channel: "linkedin" })).status).toBe(201);
    expect(newest()).toEqual([PHOTO]);
  });
});
