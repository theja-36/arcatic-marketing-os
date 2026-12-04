import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "22222222-2222-4222-8222-222222222222";
const OTHER_BRAND = "33333333-3333-4333-8333-333333333333";
const ITEM = "44444444-4444-4444-8444-444444444444";

function setup(itemBrand: string) {
  const tables = { content_items: [{ id: ITEM, workspace_id: WS, brand_id: itemBrand }] };
  const svc = fakeDb(tables, { reserve_credits: { id: "res1", status: "held" } }, { generation_jobs: [] });
  const user = fakeDb(tables);
  const started: unknown[] = [];
  const deps: ApiDeps = {
    corsOrigins: [], encryptionKey: "", appUrl: "http://localhost:3000",
    jobs: (async () => ({ generateContent: async (a: unknown) => { started.push(a); } })) as never,
    verifyJwt: async () => ({ sub: "u1" }), resolveMembership: async () => ({ role: "editor", brandRestricted: true }),
    resolveApiKey: async () => null,
    userDb: () => user.db, serviceDb: () => svc.db,
  };
  const app = buildApp(deps);
  const send = (body: unknown) => app.request(`/v1/workspaces/${WS}/generations`, {
    method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json", "idempotency-key": randomUUID() },
    body: JSON.stringify(body),
  });
  return { send, svc, started };
}

describe("POST /generations with a contentItemId", () => {
  const generate = { brandId: BRAND, templateKey: "social.post@1", input: { topic: "x", channel: "linkedin" }, contentItemId: ITEM };

  it("refuses an item that belongs to another brand, before any credits or job", async () => {
    const s = setup(OTHER_BRAND);
    const res = await s.send(generate);
    expect(res.status).toBe(404);
    expect(s.started).toHaveLength(0);
    expect(s.svc.ops.some((o) => o.table === "reserve_credits" || o.table === "generation_jobs")).toBe(false);
  });

  it("accepts an item of the brand it names", async () => {
    const s = setup(BRAND);
    const res = await s.send(generate);
    expect(res.status).toBe(202);
    expect(s.started[0]).toMatchObject({ brandId: BRAND, contentItemId: ITEM });
  });
});
