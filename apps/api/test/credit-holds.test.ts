import { addClip, emptyTimeline } from "@arcatic/core";
import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { holdTtlSeconds } from "../src/job-start.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

/**
 * Credit holds must still be "held" when the work they pay for is charged: an expired hold can't be
 * settled, so the work would be kept for free.
 */
const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const P = "99999999-9999-4999-8999-999999999999";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REQ = "44444444-4444-4444-8444-444444444444";
const H = 3600;

describe("job hold TTL", () => {
  it("outlasts each workflow's worst case plus a backed-up queue", () => {
    expect(holdTtlSeconds("ingest.media")).toBeGreaterThan(3 * 4 * H);    // transcription 4 h × 3 attempts
    expect(holdTtlSeconds("ingest.crawl")).toBeGreaterThan(2 * H + 6 * H); // 2 h poll + queue
    expect(holdTtlSeconds("render.final")).toBeGreaterThan(2 * 1.5 * H);   // renderer 90 min × 2
    expect(holdTtlSeconds("generate.image")).toBeGreaterThan(3 * H);       // GPU 60 min × 3
    expect(holdTtlSeconds("generate.social_post")).toBeGreaterThan(2 * H); // the old flat default
  });

  it("a costed job is reserved with its kind's TTL, not the 2 h default", async () => {
    const tl = addClip(emptyTimeline("instagram-reel"), { assetId: A, kind: "video", inMs: 0, outMs: 30_000, sourceDurationMs: 30_000, hasAudio: true, volume: 1, muted: false, fit: "cover", fadeIn: false });
    const tables = { video_projects: [{ id: P, status: "draft", revision: 4, timeline: tl, title: "x" }] };
    const user = fakeDb(tables);
    const svc = fakeDb(tables, { reserve_credits: { id: "r1", amount: 0.75, status: "held" } });
    const deps: ApiDeps = {
      corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "editor", brandRestricted: false }),
      userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => ({ renderVideo: vi.fn(async () => undefined) })) as never,
    };
    const res = await buildApp(deps).request(`/v1/workspaces/${WS}/brands/${BRAND}/video-projects/${P}/render`, {
      method: "POST", body: JSON.stringify({ mode: "final" }), headers: { authorization: "Bearer t", "content-type": "application/json", "idempotency-key": "render-ttl-01" },
    });
    expect(res.status).toBe(202);
    expect(svc.ops.find((o) => o.op === "rpc" && o.table === "reserve_credits")!.payload).toMatchObject({ p_ttl: `${holdTtlSeconds("render.final")} seconds` });
  });
});

describe("service approval holds", () => {
  const offering = { key: "expert_article", name: "Expert article", category: "writing", credits: 120, turnaround_hours: 120, included_revisions: 1, extra_revision_credits: 20, deliverable_type: "blog", deliverable_kind: "content", needs_source_content: false, qa_required: true, active: true, intake_fields: [] };
  const doc = { format: 1, blocks: [{ id: "b1", kind: "paragraph", text: "Finished.", origin: "human" }] };
  const request = { id: REQ, workspace_id: WS, brand_id: BRAND, offering_key: "expert_article", title: "Tiffin guide", status: "delivered", intake: {}, credits: 120, reservation_id: "hold1", extra_reservation_ids: [], revisions_included: 1, revisions_used: 0, assignee_id: "spec1", due_at: null, lock_version: 3, created_by: "u1", reference_asset_ids: [] };

  /** reserve_credits answers from `reserves` in turn (the fake db otherwise gives one canned answer per function) */
  function setup(holdStatus: string, reserves: Array<Record<string, unknown>>, settle: Record<string, unknown> = { id: "x", status: "settled" }) {
    const all = {
      service_offerings: [offering], service_events: [{ id: 1 }], service_messages: [{ id: "m1" }], notifications: [{ id: "n1" }],
      service_requests: [request], service_deliverables: [{ id: "d1", request_id: REQ, round: 1, doc, files: [], status: "delivered" }],
      content_items: [{ id: "c1" }], content_versions: [{ id: "v1" }], credit_reservations: [{ id: "hold1", status: holdStatus }],
    };
    const svc = fakeDb(all, { settle_reservation: settle });
    const rpc = svc.db.rpc;
    let n = 0;
    svc.db.rpc = (fn: string, args: unknown) => {
      if (fn !== "reserve_credits") return rpc(fn, args);
      svc.ops.push({ table: fn, op: "rpc", payload: args });
      return Promise.resolve({ data: reserves[Math.min(n++, reserves.length - 1)], error: null });
    };
    const deps: ApiDeps = {
      corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
      resolveMembership: async (ws) => (ws === WS ? { role: "owner", brandRestricted: false } : null),
      userDb: () => fakeDb(all).db, serviceDb: () => svc.db, jobs: (async () => ({})) as never,
    };
    const approve = () => buildApp(deps).request(`/v1/workspaces/${WS}/brands/${BRAND}/services/${REQ}/approve`, { method: "POST", body: "{}", headers: { authorization: "Bearer t", "content-type": "application/json" } });
    return { svc, approve };
  }
  const rpcs = (s: ReturnType<typeof setup>["svc"], fn: string) => s.ops.filter((o) => o.op === "rpc" && o.table === fn).map((o) => o.payload as Record<string, unknown>);

  it("an earlier re-hold that has expired too is not reused: a fresh hold is taken and charged", async () => {
    const a = setup("expired", [{ id: "re1", amount: 120, status: "expired" }, { id: "re2", amount: 120, status: "held" }]);
    expect((await a.approve()).status).toBe(200);
    const keys = rpcs(a.svc, "reserve_credits").map((p) => p.p_idempotency_key);
    expect(keys).toEqual([`service:${REQ}:recharge:base`, `service:${REQ}:recharge:base:after:re1`]);
    expect(rpcs(a.svc, "settle_reservation")).toEqual([expect.objectContaining({ p_reservation: "re2", p_actual: 120 })]);
  });

  it("a retry after an attempt that already charged doesn't hold or charge again", async () => {
    const a = setup("settled", [{ id: "re1", amount: 120, status: "held" }]);
    expect((await a.approve()).status).toBe(200);
    expect(rpcs(a.svc, "reserve_credits")).toHaveLength(0);
    expect(rpcs(a.svc, "settle_reservation")).toEqual([expect.objectContaining({ p_reservation: "hold1" })]);   // a no-op replay in SQL
  });
});
