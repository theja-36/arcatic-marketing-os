import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { providerFlags } from "../src/providers.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";

// refused work must leave nothing behind: no failed plan, no keyword set stuck on "running"
function setup() {
  const tables = { brands: [{ id: BRAND, workspace_id: WS, active_kit_version_id: "kv", languages: ["en"], channels: ["instagram"], website_url: "https://example.com" }], content_items: [{ id: "44444444-4444-4444-8444-444444444444", brand_id: BRAND, workspace_id: WS, type: "blog", title: "A post", current_version_id: "v1" }], strategies: [{ id: "s1" }], keyword_sets: [{ id: "k1" }], repurpose_runs: [{ id: "r1" }] };
  const user = fakeDb(tables);
  const svc = fakeDb(tables);
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
    userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => { throw new Error("must not be reached"); }) as never, providers: providerFlags({}), resolveHost: async () => ["93.184.216.34"],
  };
  const app = buildApp(deps);
  const post = (path: string, payload: unknown) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}${path}`, { method: "POST", body: JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json", "idempotency-key": "k-0000001" } });
  const writes = () => [...user.ops, ...svc.ops].filter((o) => o.op === "insert" || o.op === "upsert" || o.op === "update");
  return { post, writes };
}

describe("starting work that has no provider", () => {
  it.each([
    ["a strategy", "/strategies", { channels: ["instagram"] }],
    ["keyword research", "/seo/keyword-sets", { name: "k", seeds: ["coffee"] }],
    ["a repurposing run", "/repurpose", { contentItemId: "44444444-4444-4444-8444-444444444444", outputs: ["instagram_post"] }],
    ["website analysis", "/kit/analyze-website", { attestOwnership: true }],
  ])("refuses %s before writing anything", async (_name, path, payload) => {
    const { post, writes } = setup();
    const res = await post(path, payload);
    const json = await res.json();
    expect(json.error.code).toBe("not_configured");
    expect(writes()).toEqual([]);
  });
});

describe("keyword research that cannot start", () => {
  it("does not leave a keyword set stuck on running", async () => {
    const tables = { brands: [{ id: BRAND, workspace_id: WS }], keyword_sets: [{ id: "k1" }], generation_jobs: [] };
    const user = fakeDb(tables);
    const svc = fakeDb(tables, { reserve_credits: { __error: { message: "insufficient_credits" } } });
    const deps: ApiDeps = {
      corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
      userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => { throw new Error("must not be reached"); }) as never,
    };
    const res = await buildApp(deps).request(`/v1/workspaces/${WS}/brands/${BRAND}/seo/keyword-sets`, { method: "POST", body: JSON.stringify({ name: "k", seeds: ["coffee"] }), headers: { authorization: "Bearer t", "content-type": "application/json", "idempotency-key": "k-0000002" } });
    expect(res.ok).toBe(false);
    expect(svc.ops.filter((o) => o.table === "keyword_sets").map((o) => o.op)).toEqual(["insert", "delete"]);
  });
});
