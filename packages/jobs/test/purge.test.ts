import { describe, expect, it, vi } from "vitest";
import { purgeDeleted } from "../src/purge.js";
import { memDb } from "./mem-db.js";

const NOW = new Date("2026-12-20T00:00:00Z");
const LONG_AGO = "2026-11-01T00:00:00Z";
const RECENT = "2026-12-10T00:00:00Z";

function seed(over: Record<string, Array<Record<string, unknown>>> = {}) {
  const m = memDb({
    deletion_requests: [
      { id: "r1", workspace_id: "w1", purge_after: LONG_AGO },
      { id: "r2", workspace_id: "w2", purge_after: "2027-01-01T00:00:00Z" },
      { id: "r3", workspace_id: "w3", purge_after: LONG_AGO, cancelled_at: LONG_AGO },
    ],
    workspaces: [{ id: "w1" }, { id: "w2" }, { id: "w3" }],
    subscriptions: [{ workspace_id: "w1", plan_key: "trial", status: "active" }],
    service_requests: [{ id: "s1", workspace_id: "w1" }],
    brands: [{ id: "b1", workspace_id: "w2", deleted_at: LONG_AGO }, { id: "b2", workspace_id: "w2", deleted_at: RECENT }, { id: "b3", workspace_id: "w2", deleted_at: null }],
    performance_metrics: [{ workspace_id: "w2", brand_id: "b1" }, { workspace_id: "w2", brand_id: "b3" }],
    analytics_events: [{ workspace_id: "w2", brand_id: "b1" }],
    audit_logs: [{ workspace_id: "w1", after: { name: "x" }, before: null }],
    ...over,
  });
  for (const key of ["w1/_/a1/file.png", "w1/b9/a2/file.png", "s1/r0/brief.pdf", "w2/b1/a3/file.png", "w2/b3/a4/file.png"]) m.storage.set(key, new Uint8Array(1));
  return m;
}
const ids = (rows: Array<Record<string, unknown>> | undefined) => (rows ?? []).map((r) => r.id);

describe("purge of deleted data", () => {
  it("removes nothing in dry run, and counts what would go", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const m = seed();
    expect(await purgeDeleted(m.db, "dry_run", NOW)).toMatchObject({ workspaces: 0, brands: 0, files: 4, waiting: 2, failed: 0 });
    expect(m.storage.size).toBe(5);
    expect(ids(m.tables.workspaces)).toEqual(["w1", "w2", "w3"]);
    expect(ids(m.tables.brands)).toEqual(["b1", "b2", "b3"]);
    expect(m.tables.deletion_requests![0]).not.toHaveProperty("purge_started_at");
  });

  it("removes only what is due: files, rows, and the contents of audit entries", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const m = seed();
    expect(await purgeDeleted(m.db, "live", NOW)).toMatchObject({ workspaces: 1, brands: 1, files: 4, failed: 0 });
    expect([...m.storage.keys()]).toEqual(["w2/b3/a4/file.png"]);
    expect(ids(m.tables.workspaces)).toEqual(["w2", "w3"]);       // w2 still in grace, w3 cancelled
    expect(ids(m.tables.brands)).toEqual(["b2", "b3"]);           // b2 deleted too recently
    expect(m.tables.performance_metrics).toEqual([{ workspace_id: "w2", brand_id: "b3" }]);
    expect(m.tables.analytics_events).toEqual([]);
    expect(m.tables.audit_logs![0]).toMatchObject({ workspace_id: "w1", after: null });
    expect(m.tables.deletion_requests![0]).toMatchObject({ purged_at: NOW.toISOString(), purge_started_at: NOW.toISOString() });
  });

  it("keeps a workspace that still has a paid plan", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const m = seed({ subscriptions: [{ workspace_id: "w1", plan_key: "growth", status: "active" }] });
    expect(await purgeDeleted(m.db, "live", NOW)).toMatchObject({ workspaces: 0, waiting: 1 });
    expect(ids(m.tables.workspaces)).toContain("w1");
    expect(m.storage.has("w1/_/a1/file.png")).toBe(true);
    expect(m.tables.deletion_requests![0]!.last_error).toMatch(/paid plan/);
  });

  it("keeps the rows when the files cannot be removed, so it is retried", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const m = seed();
    const real = m.db.storage.from;
    m.db.storage.from = (b: string) => ({ ...real(b), remove: async () => ({ data: null, error: { message: "unavailable" } }) });
    expect(await purgeDeleted(m.db, "live", NOW)).toMatchObject({ workspaces: 0, brands: 0, failed: 2 });
    expect(ids(m.tables.workspaces)).toContain("w1");
    expect(ids(m.tables.brands)).toContain("b1");
    expect(m.tables.deletion_requests![0]!.last_error).toMatch(/could not remove files/);
  });
});
