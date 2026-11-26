import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { ACTIVE_SUBSCRIPTION, fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const TRIAL = { ...ACTIVE_SUBSCRIPTION, plan_key: "trial" };

function setup(role: Membership["role"], tables: Record<string, unknown[]> = {}, opts: { apiKey?: boolean; updates?: Record<string, unknown[]> } = {}) {
  const svc = fakeDb({ workspaces: [{ name: "Acme" }], subscriptions: [TRIAL], deletion_requests: [{ id: "r1" }], ...tables }, {}, opts.updates);
  const deleted: string[] = [];
  svc.db.auth = { admin: { deleteUser: async (id: string) => (deleted.push(id), { error: null }) } };
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }),
    resolveApiKey: async () => (opts.apiKey ? { keyId: "k1", workspaceId: WS, role: "owner", scopes: ["*"] } as never : null),
    resolveMembership: async () => ({ role, brandRestricted: false }),
    userDb: () => svc.db, serviceDb: () => svc.db, jobs: (async () => ({})) as never, adminToken: "y".repeat(40),
  };
  const app = buildApp(deps);
  const req = (m: string, p: string, b?: unknown, auth = "Bearer t") => app.request(p, { method: m, body: b === undefined ? undefined : JSON.stringify(b), headers: { authorization: auth, "content-type": "application/json" } });
  return { req, svc, deleted };
}
const wrote = (s: ReturnType<typeof setup>, t: string) => s.svc.ops.filter((o) => o.table === t);

describe("deleting a workspace", () => {
  const path = `/v1/workspaces/${WS}/deletion`;

  it("is for owners only", async () => {
    for (const role of ["admin", "editor", "viewer"] as const) {
      const s = setup(role);
      expect((await s.req("POST", path, { confirmName: "Acme" })).status, role).toBe(403);
      expect(wrote(s, "deletion_requests")).toEqual([]);
    }
  });
  it("needs the exact name and no paid plan", async () => {
    const s = setup("owner");
    expect((await s.req("POST", path, { confirmName: "acme inc" })).status).toBe(422);
    expect((await setup("owner", { subscriptions: [ACTIVE_SUBSCRIPTION] }).req("POST", path, { confirmName: "Acme" })).status).toBe(409);
    expect(wrote(s, "deletion_requests")).toEqual([]);
  });
  it("schedules removal after the grace period and records it", async () => {
    const s = setup("owner");
    expect((await s.req("POST", path, { confirmName: "Acme" })).status).toBe(201);
    const row = wrote(s, "deletion_requests")[0]!.payload as { purge_after: string; requested_by: string };
    expect(row.requested_by).toBe("u1");
    expect(Date.parse(row.purge_after) - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    expect(wrote(s, "audit_logs")[0]!.payload).toMatchObject({ action: "request_deletion", actor_id: "u1" });
    expect(wrote(s, "workspaces")).toEqual([]);                    // nothing is removed now
  });
  it("can be cancelled until removal starts", async () => {
    expect((await setup("owner", {}, { updates: { deletion_requests: [{ id: "r1" }] } }).req("DELETE", path)).status).toBe(204);
    expect((await setup("owner", {}, { updates: { deletion_requests: [] } }).req("DELETE", path)).status).toBe(409);
  });
});

describe("deleting your account", () => {
  const me = { users: [{ email: "Someone@Example.test" }] };

  it("needs your own email address typed", async () => {
    const s = setup("owner", { ...me, workspace_members: [] });
    expect((await s.req("DELETE", "/v1/me", { confirmEmail: "other@example.test" })).status).toBe(422);
    expect(s.deleted).toEqual([]);
  });
  it("is refused while you are the only owner of a workspace", async () => {
    const s = setup("owner", { ...me, workspace_members: [{ workspace_id: WS, user_id: "u1", role: "owner", status: "active" }] });
    expect((await s.req("DELETE", "/v1/me", { confirmEmail: "someone@example.test" })).status).toBe(409);
    expect(s.deleted).toEqual([]);
  });
  it("revokes your API keys and removes the account when someone else owns the workspace too", async () => {
    const s = setup("owner", { ...me, workspace_members: [{ workspace_id: WS, user_id: "u1", role: "owner", status: "active" }, { workspace_id: WS, user_id: "u2", role: "owner", status: "active" }] });
    expect((await s.req("DELETE", "/v1/me", { confirmEmail: "someone@example.test" })).status).toBe(204);
    expect(s.deleted).toEqual(["u1"]);
    expect(wrote(s, "api_keys")[0]).toMatchObject({ op: "update" });
  });
  it("cannot be done with an API key", async () => {
    const s = setup("owner", me, { apiKey: true });
    expect((await s.req("DELETE", "/v1/me", { confirmEmail: "someone@example.test" }, "Bearer ak_live_x")).status).toBeGreaterThanOrEqual(401);
    expect(s.deleted).toEqual([]);
  });
});
