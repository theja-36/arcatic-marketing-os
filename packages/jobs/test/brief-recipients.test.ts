import { describe, expect, it } from "vitest";
import { createBriefActivities } from "../src/brief.js";
import { memDb } from "./mem-db.js";

/** The daily brief goes only to owners and admins who can open that brand. */
const WS = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";

describe("daily brief recipients", () => {
  it("skips an admin limited to another brand and keeps one limited to this brand", async () => {
    const sent: string[] = [];
    const m = memDb({
      workspaces: [{ id: WS, name: "W" }],
      brands: [{ id: A, workspace_id: WS, name: "Alpha", status: "active", deleted_at: null }],
      workspace_members: [
        { workspace_id: WS, user_id: "owner", role: "owner", status: "active", brand_restricted: false },
        { workspace_id: WS, user_id: "adminA", role: "admin", status: "active", brand_restricted: true },
        { workspace_id: WS, user_id: "adminB", role: "admin", status: "active", brand_restricted: true },
        { workspace_id: WS, user_id: "editor", role: "editor", status: "active", brand_restricted: false },
      ],
      brand_members: [{ workspace_id: WS, brand_id: A, user_id: "adminA", role: null }, { workspace_id: WS, brand_id: B, user_id: "adminB", role: null }],
    });
    const notifier = { send: async (list: Array<{ to: { userId: string } }>) => { sent.push(...list.map((x) => x.to.userId)); return list.map(() => ({})); } };
    const acts = createBriefActivities({ db: m.db, notifier: notifier as never, now: () => new Date("2026-12-04T02:00:00Z") });
    const r = await acts.buildBrief({ workspaceId: WS, brandId: A });
    expect(r.ok).toBe(true);
    expect(sent.sort()).toEqual(["adminA", "owner"]);
  });
});
