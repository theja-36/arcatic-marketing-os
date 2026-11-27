import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const STRATEGY = "55555555-5555-4555-8555-555555555555";

const campaign = { name: "Launch", startsOn: "2026-12-07", endsOn: "2026-12-20", channels: ["instagram"], contentTypes: ["social_post"], frequency: { instagram: { perWeek: 1 } } };
const topic = { title: "Meet the roast", channel: "instagram", contentType: "social_post", plannedFor: "2026-12-08", slotKey: "2026-12-08:instagram:0" };

function setup(tables: Record<string, unknown[]> = {}) {
  const user = fakeDb({ brands: [{}], campaigns: [{ id: "c1" }], campaign_topics: [], ...tables });
  const svc = fakeDb({});
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "editor", brandRestricted: false }),
    userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => { throw new Error("no jobs here"); }) as never,
  };
  const app = buildApp(deps);
  const post = async (payload: unknown) => {
    const res = await app.request(`/v1/workspaces/${WS}/brands/${BRAND}/campaigns/from-wizard`, { method: "POST", body: JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
    return { status: res.status, json: await res.json() };
  };
  const writes = () => [...user.ops, ...svc.ops].filter((o) => o.op !== "select");
  return { post, writes };
}

describe("creating a campaign from the builder", () => {
  it("saves the campaign and its topics as ideas, without starting any generation", async () => {
    const { post, writes } = setup();
    const { status, json } = await post({ campaign, topics: [topic] });
    expect(status).toBe(201);
    expect(json).toMatchObject({ id: "c1", topics: 1 });
    expect(writes().map((o) => `${o.op} ${o.table}`)).toEqual(["insert campaigns", "insert campaign_topics"]);
    expect(writes()[0]!.payload).toMatchObject({ status: "draft", strategy_id: null, plan_key: null });
    expect((writes()[1]!.payload as unknown[])[0]).toMatchObject({ campaign_id: "c1", status: "idea", origin: "human", slot_key: "2026-12-08:instagram:0", planned_for: "2026-12-08" });
  });

  it("ties it to the strategy's brief, but only a strategy of this brand", async () => {
    const own = setup({ strategies: [{ id: STRATEGY }] });
    expect((await own.post({ campaign, strategyId: STRATEGY, planKey: "launch", topics: [] })).status).toBe(201);
    expect(own.writes()[0]!.payload).toMatchObject({ status: "planned", strategy_id: STRATEGY, plan_key: "launch" });
    const linked = setup({ strategies: [{ id: STRATEGY }] });
    await linked.post({ campaign, strategyId: STRATEGY, planKey: "launch", topics: [topic] });
    expect((linked.writes()[1]!.payload as unknown[])[0]).toMatchObject({ strategy_id: STRATEGY });

    const foreign = setup({ strategies: [] });
    expect((await foreign.post({ campaign, strategyId: STRATEGY, planKey: "launch", topics: [] })).status).toBe(404);
    expect(foreign.writes()).toEqual([]);
  });

  it("says when that brief already has a campaign", async () => {
    const { post } = setup({ strategies: [{ id: STRATEGY }], campaigns: { __error: { code: "23505", message: "duplicate" } } as never });
    const { status, json } = await post({ campaign, strategyId: STRATEGY, planKey: "launch", topics: [] });
    expect(status).toBe(409);
    expect(json.error.message).toMatch(/already has a campaign/);
  });

  it("leaves no half-made campaign when the topics can't be saved", async () => {
    const { post, writes } = setup({ campaign_topics: { __error: { code: "23514", message: "bad" } } as never });
    expect((await post({ campaign, topics: [topic] })).status).toBeGreaterThanOrEqual(400);
    expect(writes().map((o) => `${o.op} ${o.table}`)).toEqual(["insert campaigns", "insert campaign_topics", "delete campaigns"]);
  });

  it("refuses topics outside the campaign before writing anything", async () => {
    const { post, writes } = setup();
    expect((await post({ campaign, topics: [{ ...topic, plannedFor: "2027-03-01" }] })).status).toBe(422);
    expect(writes()).toEqual([]);
  });
});
