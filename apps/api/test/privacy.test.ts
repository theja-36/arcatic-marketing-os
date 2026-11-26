import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { WORKSPACE_TABLES, exportWorkspace } from "../src/privacy.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";

function setup(role: Membership["role"], apiKey = false) {
  const user = fakeDb({ workspaces: [{ id: WS, name: "W" }], connected_accounts: [{ id: "c1", workspace_id: WS, handle: "@a", vault_secret_id: "v-secret" }], publishing_connections: [{ id: "p1", workspace_id: WS, secret_id: "s-secret" }] });
  const svc = fakeDb();
  const deps: ApiDeps = {
    corsOrigins: [], jobs: (async () => ({})) as never, verifyJwt: async () => ({ sub: "u1" }), resolveMembership: async () => ({ role, brandRestricted: false }),
    resolveApiKey: async () => (apiKey ? { kind: "api_key", keyId: "k", workspaceId: WS, role, scopes: [] } : null), userDb: () => user.db, serviceDb: () => svc.db,
  };
  const app = buildApp(deps);
  return { get: (path: string) => app.request(`/v1${path}`, { headers: { authorization: apiKey ? "Bearer ak_live_x" : "Bearer t" } }), user, svc };
}

describe("data export (audit D-05)", () => {
  it("gives an admin a download with every table, no secret columns, and records it", async () => {
    const s = setup("admin");
    const res = await s.get(`/workspaces/${WS}/export`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/attachment; filename="arcatic-workspace-/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(text).not.toMatch(/v-secret|s-secret|vault_secret_id|secret_id/);
    const body = JSON.parse(text);
    expect(body.complete).toBe(true);
    expect(Object.keys(body.tables)).toHaveLength(WORKSPACE_TABLES.length + 1);
    expect(body.tables.connected_accounts.rows[0]).toMatchObject({ handle: "@a" });
    expect(s.svc.ops.find((o) => o.table === "audit_logs")!.payload).toMatchObject({ action: "export", actor_id: "u1", workspace_id: WS });
    expect(s.user.ops).toEqual([]);   // reads only
  });

  it("lets the web app (another origin) read the file name", async () => {
    const app = buildApp({ corsOrigins: ["https://app.test"], jobs: (async () => ({})) as never, verifyJwt: async () => ({ sub: "u1" }), resolveMembership: async () => ({ role: "owner", brandRestricted: false }), resolveApiKey: async () => null, userDb: () => fakeDb().db, serviceDb: () => fakeDb().db });
    const res = await app.request("/v1/me/export", { headers: { authorization: "Bearer t", origin: "https://app.test" } });
    expect(res.headers.get("access-control-expose-headers")).toContain("content-disposition");
  });

  it("refuses editors and API keys, and limits repeats", async () => {
    expect((await setup("editor").get(`/workspaces/${WS}/export`)).status).toBe(403);
    expect((await setup("owner", true).get(`/workspaces/${WS}/export`)).status).toBe(403);
    const s = setup("owner");
    await s.get(`/workspaces/${WS}/export`); await s.get(`/workspaces/${WS}/export`);
    expect((await s.get(`/workspaces/${WS}/export`)).status).toBe(429);
  });

  it("exports the caller's own account data", async () => {
    const res = await setup("viewer").get("/me/export");
    expect(res.status).toBe(200);
    expect((await res.json()).kind).toBe("account");
  });

  it("says which tables are truncated or unreadable instead of dropping them", async () => {
    const page = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
    const db = { from: (table: string) => { const q: any = { select: () => q, eq: () => q, order: () => q, range: async () => (table === "audit_logs" ? { data: null, error: { code: "42501" } } : { data: table === "brands" ? page : [], error: null }) }; return q; } };
    const out = await exportWorkspace(db, WS, new Date(), 2000);
    expect(out.complete).toBe(false);
    expect(out.tables.brands).toMatchObject({ truncated: true });
    expect(out.tables.brands!.rows).toHaveLength(2000);
    expect(out.tables.audit_logs).toMatchObject({ unavailable: "not permitted for your role" });
  });
});
