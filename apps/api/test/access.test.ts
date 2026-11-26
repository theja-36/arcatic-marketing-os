import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const ME = "44444444-4444-4444-8444-444444444444";
const OWNER = "55555555-5555-4555-8555-555555555555";
const EDITOR = "66666666-6666-4666-8666-666666666666";

function setup(opts: { membership?: Membership; user?: Record<string, unknown[]>; keyRole?: "admin" | "editor" } = {}) {
  const user = fakeDb(opts.user ?? {});
  const service = fakeDb(opts.user ?? {});
  const deps: ApiDeps = {
    corsOrigins: [], jobs: vi.fn(async () => { throw new Error("unused"); }),
    verifyJwt: async () => ({ sub: ME }),
    resolveApiKey: async () => ({ kind: "api_key", keyId: "k", workspaceId: WS, role: opts.keyRole ?? "admin", scopes: [] }),
    resolveMembership: async () => opts.membership ?? { role: "editor", brandRestricted: false },
    userDb: () => user.db, serviceDb: () => service.db,
  };
  const app = buildApp(deps);
  const call = (method: string, path: string, body?: unknown, token = "jwt") =>
    app.request(`/v1/workspaces/${WS}${path}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { call, writes: () => [...user.ops, ...service.ops].filter((o) => o.op !== "rpc") };
}

const comment = { comments: [{ channel: "instagram", authorName: "A", body: "hi" }] };

describe("brand-level access (audit D-03)", () => {
  it("a brand the caller can't see is 404 and nothing is written with the service role", async () => {
    const t = setup({ user: { brands: [] } });
    for (const [method, path] of [["POST", `/brands/${BRAND}/community/import`], ["POST", `/brands/${BRAND}/projects`], ["GET", `/brands/${BRAND}/community`], ["GET", `/brands/${BRAND}`]] as const) {
      const res = await t.call(method, path, method === "POST" ? comment : undefined);
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    expect(t.writes()).toEqual([]);
  });

  it("an API key can't use a brand outside its workspace", async () => {
    const t = setup({ user: { brands: [] } });
    expect((await t.call("POST", `/brands/${BRAND}/community/import`, comment, "ak_live_x")).status).toBe(404);
    expect(t.writes()).toEqual([]);
  });

  it("a per-brand role override narrows the workspace role", async () => {
    const t = setup({ user: { brand_members: [{ brand_id: BRAND, user_id: ME, role: "viewer" }] } });
    const res = await t.call("POST", `/brands/${BRAND}/community/import`, comment);
    expect(res.status).toBe(403);
    expect(t.writes()).toEqual([]);
  });

  it("without an override the workspace role applies", async () => {
    const t = setup();
    expect((await t.call("POST", `/brands/${BRAND}/community/import`, comment)).status).toBe(201);
  });

  it("job starts that name a brand in the body are checked the same way", async () => {
    const t = setup({ user: { brands: [] } });
    const res = await t.call("POST", "/generations", { brandId: BRAND, templateKey: "social.post@1", input: {} });
    expect([404, 422]).toContain(res.status);
    expect(t.writes()).toEqual([]);
  });
});

describe("member rank (audit D-02)", () => {
  const members = [{ workspace_id: WS, user_id: OWNER, role: "owner" }, { workspace_id: WS, user_id: EDITOR, role: "editor" }];
  const admin: Membership = { role: "admin", brandRestricted: false };

  it.each(["jwt", "ak_live_x"])("an admin (%s) can't demote, suspend or remove an owner", async (token) => {
    const t = setup({ membership: admin, user: { workspace_members: members } });
    expect((await t.call("PATCH", `/members/${OWNER}`, { role: "viewer" }, token)).status).toBe(403);
    expect((await t.call("PATCH", `/members/${OWNER}`, { status: "suspended" }, token)).status).toBe(403);
    expect((await t.call("DELETE", `/members/${OWNER}`, undefined, token)).status).toBe(403);
    expect(t.writes()).toEqual([]);
  });

  it("an admin can still manage lower ranks", async () => {
    const t = setup({ membership: admin, user: { workspace_members: members } });
    expect((await t.call("DELETE", `/members/${EDITOR}`)).status).toBe(204);
  });
});
