import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const CAMP = "55555555-5555-4555-8555-555555555555";

function setup(updates: Record<string, unknown[]> = {}) {
  const tables = { campaigns: [{ id: CAMP, brand_id: BRAND, status: "paused", revision: 2, goal: null, brief: {} }] };
  const user = fakeDb(tables);
  const svc = fakeDb(tables, {}, updates);
  const order: string[] = [];
  const updated = () => svc.ops.some((o) => o.op === "update" && o.table === "campaigns");
  const signalRunner = vi.fn(async (_id: string, s: string) => (order.push(`signal:${s}${updated() ? " after update" : " before update"}`), true));
  const ensureRunner = vi.fn(async () => void order.push("runner"));
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role: "editor", brandRestricted: false }), userDb: () => user.db, serviceDb: () => svc.db,
    jobs: (async () => ({ signalRunner, ensureRunner, runnerState: vi.fn(async () => null) })) as never,
  };
  const app = buildApp(deps);
  const resume = () => app.request(`/v1/workspaces/${WS}/brands/${BRAND}/campaigns/${CAMP}/resume`, { method: "POST", headers: { authorization: "Bearer t" } });
  return { resume, order, signalRunner };
}

describe("resuming a campaign", () => {
  it("marks it active before waking the runner, so the runner's own re-read sees active", async () => {
    const s = setup();
    expect((await s.resume()).status).toBe(200);
    expect(s.order).toEqual(["runner", "signal:resume after update"]);
  });

  it("leaves the runner paused when the campaign changed meanwhile", async () => {
    const s = setup({ campaigns: [] });
    expect((await s.resume()).status).toBe(409);
    expect(s.signalRunner).not.toHaveBeenCalled();
  });
});
