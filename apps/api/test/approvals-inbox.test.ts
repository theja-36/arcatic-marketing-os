import { docFrom } from "@arcatic/core";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";

const item = { id: "item-1", workspace_id: WS, brand_id: BRAND, type: "social_post", channel: "instagram", language: "en", title: "Sunday hours", status: "in_review", current_version_id: "v3" };
const versions = [
  { id: "v2", version: 2, body: { format: 1, doc: docFrom([["hook", "Open Sundays"], ["cta", "Order the box"]]) }, validation_report: { passed: true, issues: [] }, media_asset_ids: [] },
  { id: "v3", version: 3, body: { format: 1, doc: docFrom([["hook", "Open Sundays"], ["cta", "Order the hamper"]]) }, validation_report: { passed: true, issues: [{ severity: "warning", message: "Long hook" }] }, media_asset_ids: ["m1"] },
];
const row = (id: string, over: Record<string, unknown>) => ({ id, workspace_id: WS, brand_id: BRAND, content_item_id: "item-1", content_version_id: "v3", status: "pending", comment: null, requested_by: "u-writer", reviewer_id: null, due_at: null, decided_at: null, created_at: "2026-11-26T10:00:00Z", ...over });
const sentBack = row("a-old", { content_version_id: "v2", status: "changes_requested", comment: "Say hamper, not box", reviewer_id: "u-boss", decided_at: "2026-11-25T09:00:00Z", created_at: "2026-11-25T08:00:00Z" });
const users = [{ id: "u-writer", email: "writer@example.test", full_name: "Wren" }, { id: "u-boss", email: "boss@example.test", full_name: null }];

function setup(role: Membership["role"], tables: Record<string, unknown[]> = {}) {
  const db = fakeDb({ approvals: [row("a-new", {}), sentBack], content_items: [item], content_versions: versions, users, workspaces: [{ settings: {} }], ...tables });
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role, brandRestricted: false }), userDb: () => db.db, serviceDb: () => db.db, jobs: (async () => ({})) as never,
  };
  const app = buildApp(deps);
  return (path: string) => app.request(`/v1/workspaces/${WS}/brands/${BRAND}${path}`, { headers: { authorization: "Bearer t" } });
}

describe("approvals inbox API", () => {
  it("shows what was submitted, its checklist and what changed since it was sent back", async () => {
    const res = await setup("reviewer")("/approvals/a-new");
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.version).toMatchObject({ version: 3, validation_report: { passed: true } });
    expect(d.baseline).toMatchObject({ version: 2, decision: "changes_requested", comment: "Say hamper, not box", reviewer_name: "boss@example.test" });
    expect(d.diff.changed).toBe(1);
    expect(d.diff.blocks[1].segments).toEqual([{ op: "same", text: "Order the " }, { op: "del", text: "box" }, { op: "add", text: "hamper" }]);
    expect(d.otherChanges).toEqual(["media"]);
    expect(d.approval.requested_by_name).toBe("Wren");
    expect(d).toMatchObject({ current: true, canDecide: true, blocked: null });
  });

  it("lists the files each version would publish, and says when one is gone", async () => {
    const design = (color: string) => ({ format: 1, preset: "square", width: 1080, height: 1080, template: "bold", background: { color, imageAssetId: null, overlay: null }, layers: [], exportAssetId: null });
    const withDesign = [{ ...versions[0]!, media_asset_ids: ["m0"], body: { ...versions[0]!.body, scene: design("#000000") } }, { ...versions[1]!, body: { ...versions[1]!.body, scene: design("#ffffff") } }];
    const media_assets = [{ id: "m1", workspace_id: WS, kind: "image", status: "ready", title: "Hamper" }];
    const d = await (await setup("reviewer", { content_versions: withDesign, media_assets })("/approvals/a-new")).json();
    expect(d.files.now).toEqual([expect.objectContaining({ id: "m1", title: "Hamper" })]);
    expect(d.files.before).toEqual([{ id: "m0", missing: true }]);
    expect(d.design.changes).toEqual(["Background colour changed from #000000 to #ffffff."]);
    expect(d.otherChanges).toEqual(["design", "media"]);
  });

  it("has nothing to compare on a first review", async () => {
    const d = await (await setup("reviewer", { approvals: [row("a-new", {})] })("/approvals/a-new")).json();
    expect(d).toMatchObject({ baseline: null, diff: null, otherChanges: [], history: [], design: null, files: { before: null } });
  });

  it("explains why a decision isn't offered", async () => {
    const viewer = await (await setup("viewer")("/approvals/a-new")).json();
    expect(viewer).toMatchObject({ canDecide: false, blocked: expect.stringMatching(/role/) });
    const own = await (await setup("editor", { approvals: [row("a-new", { requested_by: "u1" })], workspaces: [{ settings: { requireSeparateApprover: true } }] })("/approvals/a-new")).json();
    expect(own).toMatchObject({ canDecide: false, blocked: expect.stringMatching(/someone else/) });
    const stale = await (await setup("editor", { content_items: [{ ...item, current_version_id: "v4" }] })("/approvals/a-new")).json();
    expect(stale).toMatchObject({ current: false, canDecide: false, blocked: expect.stringMatching(/changed after/) });
    const decided = await (await setup("editor")("/approvals/a-old")).json();
    expect(decided).toMatchObject({ canDecide: false, blocked: null, approval: { status: "changes_requested" } });
  });

  it("is a 404 for an unknown review", async () => {
    expect((await setup("reviewer")("/approvals/nope")).status).toBe(404);
  });

  it("lists submissions with who sent them and the checklist counts", async () => {
    const call = setup("reviewer", { approvals: [row("a-new", {})] });
    const { data } = await (await call("/approvals")).json();
    expect(data[0]).toMatchObject({ id: "a-new", version: 3, item: { title: "Sunday hours" }, requested_by_name: "Wren", checks: { passed: true, errors: 0, warnings: 1 } });
    expect((await call("/approvals?status=everything")).status).toBe(422);
  });
});
