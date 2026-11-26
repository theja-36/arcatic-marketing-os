import { describe, expect, it } from "vitest";
import { memDb } from "../../../packages/jobs/test/mem-db.js";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";

const post = (id: string, status: string, publish_at: string, over: Record<string, unknown> = {}) =>
  ({ id, workspace_id: WS, brand_id: BRAND, content_item_id: "item-1", connected_account_id: "acc-1", publish_at, status, enabled: true, last_error: null, external_url: null, attempts: 0, ...over });
const schedules = [
  post("later", "scheduled", "2026-12-03T10:00:00Z"),
  post("soon", "scheduled", "2026-12-01T10:00:00Z"),
  post("broke", "failed", "2026-11-20T10:00:00Z"),
  post("late", "missed", "2026-11-22T10:00:00Z"),
  post("tried", "dry_run", "2026-11-21T10:00:00Z"),
  post("dropped", "cancelled", "2026-11-23T10:00:00Z"),
  post("other-brand", "scheduled", "2026-12-02T10:00:00Z", { brand_id: "someone-else" }),
];

function call(role: Membership["role"], path: string, mode?: "dry_run" | "live") {
  const { db } = memDb({ brands: [{ id: BRAND, workspace_id: WS }], schedules, content_items: [{ id: "item-1", title: "Sunday hours" }], connected_accounts: [{ id: "acc-1", display_name: "Shop page", channel: "facebook" }] });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, publishMode: mode,
    resolveMembership: async () => ({ role, brandRestricted: false }), userDb: () => db, serviceDb: () => db, jobs: (async () => ({})) as never,
  };
  return buildApp(deps).request(`/v1/workspaces/${WS}/brands/${BRAND}${path}`, { headers: { authorization: "Bearer t" } });
}
const ids = async (path: string) => ((await (await call("viewer", path)).json()) as { data: Array<{ id: string }> }).data.map((r) => r.id);

describe("publishing queue API", () => {
  it("lists what is coming, soonest first, with the post's title and account", async () => {
    const d = (await (await call("viewer", "/queue")).json()) as { data: Array<Record<string, unknown>>; mode: string; more: boolean };
    expect(d.data.map((r) => r.id)).toEqual(["soon", "later"]);
    expect(d.data[0]).toMatchObject({ title: "Sunday hours", account: "Shop page", channel: "facebook" });
    expect(d).toMatchObject({ mode: "dry_run", more: false });
  });

  it("separates what needs attention from what is over, newest first", async () => {
    expect(await ids("/queue?list=attention")).toEqual(["late", "broke"]);
    expect(await ids("/queue?list=history")).toEqual(["dropped", "tried"]);
  });

  it("says when publishing is live, and refuses an unknown list", async () => {
    expect(await (await call("viewer", "/queue", "live")).json()).toMatchObject({ mode: "live" });
    expect((await call("viewer", "/queue?list=everything")).status).toBe(422);
  });
});
