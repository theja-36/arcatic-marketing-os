import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const CAMP = "55555555-5555-4555-8555-555555555555";
const STRAT = "66666666-6666-4666-8666-666666666666";
const TOPIC = "77777777-7777-4777-8777-777777777777";

function setup(role: Membership["role"], tables: Record<string, unknown[]>, starter: Partial<Record<string, unknown>> | null = {}, updates: Record<string, unknown[]> = {}) {
  const user = fakeDb(tables, {}, updates);
  const svc = fakeDb(tables, { reserve_credits: { id: "res1", status: "held" } });
  const jobs = starter === null
    ? vi.fn(async () => { throw new Error("temporal down"); })
    : vi.fn(async () => ({ signalRunner: vi.fn(async () => true), ensureRunner: vi.fn(async () => undefined), runnerState: vi.fn(async () => null), ...starter }));
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role, brandRestricted: false }), userDb: () => user.db, serviceDb: () => svc.db, jobs: jobs as never,
  };
  const app = buildApp(deps);
  const call = (method: string, path: string, payload?: unknown, headers: Record<string, string> = {}) =>
    app.request(`/v1/workspaces/${WS}/brands/${BRAND}${path}`, { method, body: payload === undefined ? undefined : JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json", ...headers } });
  return { call, user, svc, jobs };
}

const campaign = (status: string) => ({ id: CAMP, brand_id: BRAND, status, revision: 2, goal: "Orders", brief: { cta: "Order on WhatsApp" } });

describe("strategies", () => {
  it("won't generate until the Brand Kit is approved", async () => {
    const { call } = setup("editor", { brands: [{ id: BRAND, active_kit_version_id: null }] });
    const res = await call("POST", "/strategies", { channels: ["instagram"] }, { "idempotency-key": "gen-00001" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/Approve a Brand Kit/);
  });

  it("rejects weekly plans that don't start on a Monday", async () => {
    const { call } = setup("editor", { strategies: [{ id: STRAT, status: "active", revision: 1, plan: {}, starts_on: "2027-01-04", ends_on: "2027-04-04" }] });
    const res = await call("POST", `/strategies/${STRAT}/weekly-plan`, { weekStart: "2027-01-06" }, { "idempotency-key": "wk-000001" });
    expect(res.status).toBe(422);
  });

  it("validates edited plans: structure and cross-field rules", async () => {
    const { call, svc } = setup("editor", { strategies: [{ id: STRAT, status: "draft", revision: 1, plan: null, starts_on: "2027-01-04", ends_on: "2027-04-04" }] });
    expect((await call("PUT", `/strategies/${STRAT}/plan`, { revision: 1, plan: { summary: 3 } })).status).toBe(422);
    const plan = {
      summary: "s", positioning: "p", goals: [], audiences: [], pillars: [], channelMix: [], offers: [], metrics: [], assumptions: [], moments: [],
      campaigns: [{ key: "a", name: "A", theme: "", goal: "", startsOn: "2027-05-01", endsOn: "2027-05-10", audience: "", keyMessage: "", offer: "", cta: "", channels: [], contentTypes: [], pillar: "", kpis: [] }],
      weeks: [],
    };
    const res = await call("PUT", `/strategies/${STRAT}/plan`, { revision: 1, plan });
    expect(res.status).toBe(422);
    expect(JSON.stringify(await res.json())).toMatch(/outside the strategy period/);
    expect(svc.ops.some((o) => o.op === "rpc")).toBe(false);
  });
});

describe("campaign reference images", () => {
  const IMG = "88888888-8888-4888-8888-888888888888";
  const image = { id: IMG, workspace_id: WS, brand_id: BRAND, kind: "image", status: "ready", bytes: 1000 };

  it.each([
    ["another brand's image", { ...image, brand_id: "99999999-9999-4999-8999-999999999999" }],
    ["a video over 100 MB", { ...image, kind: "video", bytes: 101 * 1024 * 1024 }],
    ["an audio file", { ...image, kind: "audio" }],
    ["an unfinished upload", { ...image, status: "pending" }],
    ["an image over 5 MB", { ...image, bytes: 6 * 1024 * 1024 }],
  ])("refuses %s", async (_what, row) => {
    const { call, user } = setup("editor", { media_assets: [row] });
    const res = await call("POST", "/campaigns", { name: "Spring", referenceMediaIds: [IMG] });
    expect(res.status).toBe(422);
    expect(user.ops.some((o) => o.op === "insert")).toBe(false);
  });

  it("takes one video, not two", async () => {
    const OTHER = "77777777-7777-4777-8777-777777777777";
    const video = { ...image, kind: "video", bytes: 20 * 1024 * 1024 };
    const one = setup("editor", { media_assets: [video], campaigns: [campaign("draft")] });
    expect((await one.call("POST", "/campaigns", { name: "Spring", referenceMediaIds: [IMG] })).status).toBe(201);
    const two = setup("editor", { media_assets: [video, { ...video, id: OTHER }] });
    expect((await two.call("POST", "/campaigns", { name: "Spring", referenceMediaIds: [IMG, OTHER] })).status).toBe(422);
  });

  it("refuses an id the workspace doesn't have, and stores a usable one", async () => {
    expect((await setup("editor", { media_assets: [] }).call("POST", "/campaigns", { name: "Spring", referenceMediaIds: [IMG] })).status).toBe(422);
    const ok = setup("editor", { media_assets: [image], campaigns: [campaign("draft")] });
    expect((await ok.call("POST", "/campaigns", { name: "Spring", referenceMediaIds: [IMG] })).status).toBe(201);
    expect(JSON.stringify(ok.user.ops.find((o) => o.op === "insert"))).toContain(IMG);
  });
});

describe("campaign lifecycle", () => {
  it("pauses an active campaign and signals its runner immediately", async () => {
    const signalRunner = vi.fn(async () => true);
    const { call, svc } = setup("editor", { campaigns: [campaign("active")] }, { signalRunner });
    const res = await call("POST", `/campaigns/${CAMP}/pause`);
    expect(res.status).toBe(200);
    expect((await res.json()).runner.signalled).toBe(true);
    expect(signalRunner).toHaveBeenCalledWith(CAMP, "pause", undefined);
    expect(svc.ops.find((o) => o.op === "update" && o.table === "campaigns")?.payload).toMatchObject({ status: "paused" });
  });

  it("refuses transitions the lifecycle doesn't allow", async () => {
    const { call } = setup("editor", { campaigns: [campaign("cancelled")] });
    expect((await call("POST", `/campaigns/${CAMP}/start`)).status).toBe(409);
    const { call: call2 } = setup("editor", { campaigns: [campaign("draft")] });
    expect((await call2("POST", `/campaigns/${CAMP}/pause`)).status).toBe(409);
  });

  it("doesn't change the campaign if the scheduler is down when starting", async () => {
    const { call, svc } = setup("editor", { campaigns: [campaign("planned")] }, null);
    expect((await call("POST", `/campaigns/${CAMP}/start`)).status).toBe(502);
    expect(svc.ops.some((o) => o.op === "update")).toBe(false);
  });

  it("starts the runner before marking the campaign active", async () => {
    const order: string[] = [];
    const ensureRunner = vi.fn(async () => void order.push("runner"));
    const { call, svc } = setup("editor", { campaigns: [campaign("planned")] }, { ensureRunner });
    const origFrom = svc.db.from;
    svc.db.from = (t: string) => (order.push(`db:${t}`), origFrom(t));
    expect((await call("POST", `/campaigns/${CAMP}/start`)).status).toBe(200);
    expect(order.indexOf("runner")).toBeLessThan(order.indexOf("db:campaigns"));
  });

  it("only editors and above can run campaigns", async () => {
    const { call } = setup("contributor", { campaigns: [campaign("planned")] });
    expect((await call("POST", `/campaigns/${CAMP}/start`)).status).toBe(403);
  });

  it("rejects stale campaign edits", async () => {
    const { call } = setup("editor", { campaigns: [campaign("active")] }, {}, { campaigns: [] });   // revision filter matches no row
    const res = await call("PATCH", `/campaigns/${CAMP}`, { revision: 1, name: "New" });
    expect(res.status).toBe(409);
    expect((await res.json()).error.details.revision).toBe(2);
  });
});

describe("topics", () => {
  it("explains when a topic's format or channel can't be generated yet", async () => {
    const { call } = setup("editor", {
      campaign_topics: [{ id: TOPIC, campaign_id: CAMP, status: "approved", title: "Weekly menu", channel: "whatsapp", content_type: "social_post", generation_count: 0, content_item_id: null }],
      campaigns: [campaign("active")],
      brands: [{ languages: ["te", "en"] }],
    });
    const res = await call("POST", `/topics/${TOPIC}/generate`, undefined, { "idempotency-key": "topic-gen-1" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/can't be generated for whatsapp/);
  });

  const topicRow = (content_type: string, content_item_id: string | null = null) => ({ id: TOPIC, campaign_id: CAMP, status: "done", title: "Weekly menu", channel: "blog", content_type, generation_count: 0, content_item_id });

  it("reserves what the topic's own format costs", async () => {
    const generateContent = vi.fn(async () => undefined);
    const { call, svc } = setup("editor", { campaign_topics: [topicRow("blog")], campaigns: [campaign("active")], brands: [{ languages: ["en"] }], generation_jobs: [] }, { generateContent });
    await call("POST", `/topics/${TOPIC}/generate`, undefined, { "idempotency-key": "topic-gen-2" });
    expect(svc.ops.find((o) => o.op === "rpc" && o.table === "reserve_credits")?.payload).toMatchObject({ p_amount: 12 });   // blog: 8, plus headroom
  });

  it("won't draft over an approved draft", async () => {
    const { call, svc } = setup("editor", { campaign_topics: [topicRow("blog", "item-1")], campaigns: [campaign("active")], brands: [{ languages: ["en"] }], content_items: [{ id: "item-1", status: "approved" }] });
    const res = await call("POST", `/topics/${TOPIC}/generate`, undefined, { "idempotency-key": "topic-gen-3" });
    expect(res.status).toBe(409);
    expect((await res.json()).error.message).toMatch(/draft is approved/);
    expect(svc.ops.some((o) => o.op === "rpc")).toBe(false);
  });

  it("won't edit a topic that is being generated", async () => {
    const { call } = setup("editor", { campaign_topics: [{ id: TOPIC, campaign_id: CAMP, status: "in_production" }] });
    expect((await call("PATCH", `/topics/${TOPIC}`, { title: "x" })).status).toBe(409);
  });

  it("validates planner ranges", async () => {
    const { call } = setup("viewer", {});
    expect((await call("GET", "/plan?from=2027-02-01&to=2027-01-01")).status).toBe(422);
  });
});

describe("seasonal events stay inside the workspace (audit 2026-12-01)", () => {
  /** Records every query-builder call; an API key reads with the service role, so this filter is all that separates tenants. */
  function recordingDb() {
    const calls: Array<[string, unknown[]]> = [];
    const b: any = new Proxy(() => undefined, {
      get: (_t, prop) => (prop === "then" ? (res: (v: unknown) => void) => res({ data: [], error: null }) : (...args: unknown[]) => (calls.push([String(prop), args]), b)),
      apply: () => b,
    });
    return { db: { from: (t: string) => (calls.push(["from", [t]]), b) } as never, calls };
  }
  it("an API key's reads are limited to shared events and the key's own workspace", async () => {
    for (const path of ["/seasonal-events", `/brands/${BRAND}/plan?from=2027-01-01&to=2027-01-31`]) {
      const rec = recordingDb();
      const app = buildApp({
        corsOrigins: [], verifyJwt: async () => null, jobs: vi.fn() as never,
        resolveApiKey: async () => ({ kind: "api_key", keyId: "k1", workspaceId: WS, role: "viewer", scopes: [] }),
        resolveMembership: async () => null, userDb: () => rec.db, serviceDb: () => rec.db,
      });
      const res = await app.request(`/v1/workspaces/${WS}${path}`, { headers: { authorization: "Bearer ak_live_x.y" } });
      expect(res.status, path).toBe(200);
      const fromSeasonal = rec.calls.findIndex(([m, a]) => m === "from" && a[0] === "seasonal_events");
      const next = rec.calls.slice(fromSeasonal + 1).findIndex(([m]) => m === "from");
      const chain = rec.calls.slice(fromSeasonal + 1, next === -1 ? undefined : fromSeasonal + 1 + next);
      expect(chain, path).toContainEqual(["or", [`workspace_id.is.null,workspace_id.eq.${WS}`]]);
    }
  });
});
