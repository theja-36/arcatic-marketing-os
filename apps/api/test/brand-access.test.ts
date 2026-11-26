import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const A = "33333333-3333-4333-8333-333333333333";
const B = "22222222-2222-4222-8222-222222222222";
const ME = "44444444-4444-4444-8444-444444444444";
const THEM = "66666666-6666-4666-8666-666666666666";

function setup(membership: Membership, tables: Record<string, unknown[]> = {}) {
  const db = fakeDb({ brands: [{ id: A }, { id: B }], workspace_members: [{ user_id: THEM, role: "reviewer" }], ...tables });
  const deps: ApiDeps = {
    corsOrigins: [], jobs: vi.fn(async () => { throw new Error("unused"); }), verifyJwt: async () => ({ sub: ME }), resolveApiKey: async () => null,
    resolveMembership: async () => membership, userDb: () => db.db, serviceDb: () => db.db,
  };
  const app = buildApp(deps);
  const set = (userId: string, brandIds: string[] | null) =>
    app.request(`/v1/workspaces/${WS}/members/${userId}/brands`, { method: "PUT", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ brandIds }) });
  const writes = () => db.ops.filter((o) => o.op !== "rpc" && o.op !== "select");
  return { set, writes };
}
const admin: Membership = { role: "admin", brandRestricted: false };

describe("brand access for members", () => {
  it("limits first, then adds and removes rows, keeping the ones that stay", async () => {
    const t = setup(admin, { brand_members: [{ user_id: THEM, brand_id: B, role: "viewer" }] });
    expect((await t.set(THEM, [A])).status).toBe(200);
    expect(t.writes().map((o) => [o.table, o.op])).toEqual([["workspace_members", "update"], ["brand_members", "delete"], ["brand_members", "insert"]]);
    expect(t.writes()[0]!.payload).toEqual({ brand_restricted: true });
    expect(t.writes()[2]!.payload).toEqual([{ workspace_id: WS, user_id: THEM, brand_id: A }]);
  });

  it("null gives every brand back", async () => {
    const t = setup(admin);
    expect((await t.set(THEM, null)).status).toBe(200);
    expect(t.writes().map((o) => o.payload)).toEqual([{ brand_restricted: false }]);
  });

  it("refuses: an editor, a limited admin, yourself, an owner, an empty list, a brand from elsewhere", async () => {
    const cases: Array<[ReturnType<typeof setup>, string, string[], number]> = [
      [setup({ role: "editor", brandRestricted: false }), THEM, [A], 403],
      [setup({ role: "admin", brandRestricted: true }), THEM, [A], 403],
      [setup(admin), ME, [A], 422],
      [setup({ role: "owner", brandRestricted: false }, { workspace_members: [{ user_id: THEM, role: "owner" }] }), THEM, [A], 422],
      [setup(admin), THEM, [], 422],
      [setup(admin, { brands: [{ id: B }] }), THEM, [A], 422],
    ];
    for (const [t, user, ids, status] of cases) {
      expect((await t.set(user, ids)).status).toBe(status);
      expect(t.writes()).toEqual([]);
    }
  });
});
