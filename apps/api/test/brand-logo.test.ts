import { describe, expect, it } from "vitest";
import { emptyKit } from "@arcatic/core";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const OTHER_BRAND = "44444444-4444-4444-8444-444444444444";
const ASSET = "55555555-5555-4555-8555-555555555555";

const picture = (over: Record<string, unknown> = {}) => ({ id: ASSET, workspace_id: WS, kind: "image", status: "ready", brand_id: BRAND, ...over });
const logoFact = { id: "visual.logoAssetId", value: ASSET, status: "approved", origin: "human", sources: [] };

function setup(media: unknown[], versions: unknown[] = []) {
  const user = fakeDb({ brands: [{ id: BRAND, workspace_id: WS, name: "A", website_url: null, languages: ["en"], active_kit_version_id: null }], media_assets: media, brand_kit_versions: versions });
  const svc = fakeDb({}, { approve_brand_kit_version: { id: "v1" } });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
    userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => { throw new Error("no jobs here"); }) as never,
  };
  const app = buildApp(deps);
  const post = (path: string, payload?: unknown) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}/kit/${path}`, {
    method: "POST", ...(payload !== undefined && { body: JSON.stringify(payload) }), headers: { authorization: "Bearer t", "content-type": "application/json" },
  });
  return { post, user, svc };
}
const choose = { baseVersion: 0, ops: [{ op: "set", path: "visual.logoAssetId", value: ASSET }] };

describe("choosing a logo from the media library", () => {
  it("saves a ready picture of this brand, or one the whole workspace shares", async () => {
    for (const row of [picture(), picture({ brand_id: null })]) {
      const { post, user } = setup([row]);
      expect((await post("ops", choose)).status).toBe(201);
      expect(user.ops.map((o) => `${o.op} ${o.table}`)).toContain("insert brand_kit_versions");
    }
  });

  it("refuses another brand's picture, a video, an unfinished upload and a file that isn't there", async () => {
    for (const media of [[picture({ brand_id: OTHER_BRAND })], [picture({ kind: "video" })], [picture({ status: "pending" })], []]) {
      const { post, user } = setup(media);
      expect((await post("ops", choose)).status).toBe(422);
      expect(user.ops.filter((o) => o.op !== "select")).toEqual([]);
    }
  });

  const draft = (facts: Record<string, unknown>) => ({ id: "v1", workspace_id: WS, brand_id: BRAND, version: 1, status: "draft", kit: { ...emptyKit(BRAND, "A"), version: 1, facts } });

  it("gives the brand the logo of the version that is approved", async () => {
    const { post, svc } = setup([picture()], [draft({ "visual.logoAssetId": logoFact })]);
    expect((await post("versions/1/approve")).status).toBe(200);
    expect(svc.ops).toContainEqual({ table: "brands", op: "update", payload: { logo_asset_id: ASSET, languages: ["en"], name: "A" } });
  });

  it("clears the brand's logo when the approved version has none, or its picture is gone", async () => {
    for (const [media, facts] of [[[picture()], {}], [[], { "visual.logoAssetId": logoFact }]] as const) {
      const { post, svc } = setup([...media], [draft(facts)]);
      expect((await post("versions/1/approve")).status).toBe(200);
      expect(svc.ops).toContainEqual({ table: "brands", op: "update", payload: { logo_asset_id: null, languages: ["en"], name: "A" } });
    }
  });

  it("gives the brand the approved version's languages, main language first", async () => {
    const version = draft({});
    const { post, svc } = setup([], [{ ...version, kit: { ...version.kit, languages: { primary: "te", supported: ["en", "te"] } } }]);
    expect((await post("versions/1/approve")).status).toBe(200);
    expect(svc.ops).toContainEqual({ table: "brands", op: "update", payload: { logo_asset_id: null, languages: ["te", "en"], name: "A" } });
  });

  it("gives the brand the name the approved version writes with", async () => {
    const version = draft({});
    const { post, svc } = setup([], [{ ...version, kit: { ...version.kit, name: "Banyan Bakehouse" } }]);
    expect((await post("versions/1/approve")).status).toBe(200);
    expect(svc.ops).toContainEqual({ table: "brands", op: "update", payload: { logo_asset_id: null, languages: ["en"], name: "Banyan Bakehouse" } });
  });
});
