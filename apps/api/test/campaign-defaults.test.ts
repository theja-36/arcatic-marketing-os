import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const defaults = {
  weeks: 6, channels: ["linkedin"], contentTypes: ["social_post"], frequency: { linkedin: { perWeek: 2 } },
  reviewWindowHours: 48, generationSchedule: { mode: "scheduled", leadDays: 5, maxPerDay: 10 },
};

function setup(profile: Record<string, unknown>, role: "owner" | "viewer" = "owner") {
  const user = fakeDb({ brands: [{ id: BRAND, workspace_id: WS, profile }] });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role, brandRestricted: false }),
    userDb: () => user.db, serviceDb: () => fakeDb().db, jobs: (async () => { throw new Error("no jobs here"); }) as never,
  };
  const app = buildApp(deps);
  const call = (method: string, payload?: unknown) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}/campaign-defaults`, {
    method, ...(payload !== undefined && { body: JSON.stringify(payload) }), headers: { authorization: "Bearer t", "content-type": "application/json" },
  });
  const written = () => user.ops.filter((o) => o.op !== "select");
  return { call, written };
}

describe("a brand's defaults for new campaigns", () => {
  it("are empty until saved, and a damaged stored value counts as none", async () => {
    for (const profile of [{}, { campaignDefaults: { weeks: "lots" } }]) {
      expect(await (await setup(profile).call("GET")).json()).toEqual({ defaults: null });
    }
    expect(await (await setup({ campaignDefaults: defaults }).call("GET")).json()).toEqual({ defaults });
  });

  it("are saved and forgotten without touching the rest of the brand profile", async () => {
    const saved = setup({ other: 1 });
    expect((await saved.call("PUT", defaults)).status).toBe(200);
    expect(saved.written()).toEqual([{ table: "brands", op: "update", payload: { profile: { other: 1, campaignDefaults: defaults } } }]);

    const forgotten = setup({ other: 1, campaignDefaults: defaults });
    expect((await forgotten.call("DELETE")).status).toBe(204);
    expect(forgotten.written()).toEqual([{ table: "brands", op: "update", payload: { profile: { other: 1 } } }]);
  });

  it("must be complete and in range, and need the right to change the brand", async () => {
    for (const bad of [{ ...defaults, weeks: 0 }, { ...defaults, contentTypes: [] }, { weeks: 4 }]) {
      const s = setup({});
      expect((await s.call("PUT", bad)).status).toBe(422);
      expect(s.written()).toEqual([]);
    }
    const viewer = setup({}, "viewer");
    expect((await viewer.call("PUT", defaults)).status).toBe(403);
    expect((await viewer.call("DELETE")).status).toBe(403);
    expect(viewer.written()).toEqual([]);
  });
});
