import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

/** An admin limited to brand A can't change or remove what belongs to brand B or to the whole workspace. */
const WS = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";
const ACC_A = "44444444-4444-4444-8444-444444444444";
const ACC_B = "55555555-5555-4555-8555-555555555555";
const ACC_WS = "66666666-6666-4666-8666-666666666666";
const CONN_B = "77777777-7777-4777-8777-777777777777";

function setup(restricted: boolean) {
  const account = (id: string, brand_id: string | null) => ({ id, workspace_id: WS, brand_id, enabled: true, transport: "wordpress", external_id: id, secret_id: null, status: "active" });
  const shared = {
    connected_accounts: [account(ACC_A, A), account(ACC_B, B), account(ACC_WS, null)],
    analytics_connections: [{ id: CONN_B, workspace_id: WS, brand_id: B, secret_id: null }],
    schedules: [], integration_secrets: [], subscriptions: [{ plan: { limits: { max_connected_accounts: 9 } } }],
  };
  // what RLS shows the caller: a restricted admin sees only brand A
  const user = fakeDb({ ...shared, brands: restricted ? [{ id: A, workspace_id: WS }] : [{ id: A, workspace_id: WS }, { id: B, workspace_id: WS }], brand_members: restricted ? [{ workspace_id: WS, brand_id: A, user_id: "u1", role: null }] : [] });
  const svc = fakeDb(shared);
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role: "admin", brandRestricted: restricted }),
    userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => ({})) as never,
  };
  const call = (method: string, path: string, body?: unknown) => buildApp(deps).request(`/v1/workspaces/${WS}${path}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { authorization: "Bearer t", "content-type": "application/json" } });
  const writes = () => svc.ops.filter((o) => ["update", "delete", "insert", "upsert"].includes(o.op));
  return { call, writes };
}

describe("connections belong to brands", () => {
  it("a brand-restricted admin manages its own brand's account only", async () => {
    const s = setup(true);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_B}`, { enabled: false })).status).toBe(404);
    expect((await s.call("DELETE", `/connected-accounts/${ACC_B}`)).status).toBe(404);
    expect((await s.call("PUT", `/connected-accounts/${ACC_B}/posting-times`, { timezone: "Asia/Kolkata", times: [] })).status).toBe(404);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_WS}`, { enabled: false })).status).toBe(403);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_A}`, { brandId: B })).status).toBe(404);   // can't hand it to brand B
    expect((await s.call("DELETE", `/analytics/connections/${CONN_B}`)).status).toBe(404);
    expect(s.writes()).toEqual([]);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_A}`, { enabled: false })).status).toBe(200);
  });

  it("an admin with every brand still manages all of them", async () => {
    const s = setup(false);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_B}`, { enabled: false })).status).toBe(200);
    expect((await s.call("PATCH", `/connected-accounts/${ACC_WS}`, { enabled: false })).status).toBe(200);
    expect((await s.call("DELETE", `/analytics/connections/${CONN_B}`)).status).toBe(204);
  });
});
