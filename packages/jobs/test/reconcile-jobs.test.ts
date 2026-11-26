import { describe, expect, it } from "vitest";
import { reconcileStuckJobs, type WorkflowState } from "../src/reconcile-jobs.js";
import { memDb } from "./mem-db.js";

const NOW = Date.parse("2026-11-26T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const job = (id: string, status: string, idleMinutes: number, over: Record<string, unknown> = {}) => ({ id, status, credit_reservation_id: `hold-${id}`, updated_at: ago(idleMinutes), created_at: ago(idleMinutes), ...over });
const held = () => ({ status: "released" });

function setup(jobs: Array<Record<string, unknown>>, states: Record<string, WorkflowState>, release: (a: Record<string, unknown>) => unknown = held) {
  const released: string[] = [];
  const m = memDb({ generation_jobs: jobs as never }, { release_reservation: (a) => { released.push(a.p_reservation as string); return release(a); } });
  const run = () => reconcileStuckJobs(m.db, async (id) => states[id] ?? "missing", NOW);
  const row = (id: string) => (m.tables.generation_jobs as Array<Record<string, unknown>>).find((r) => r.id === id)!;
  return { run, row, released, m };
}

describe("stuck job reconciliation (audit D-09)", () => {
  it("fails running jobs whose workflow is gone and releases their hold; leaves live ones alone", async () => {
    const s = setup([job("dead", "running", 30), job("alive", "running", 90), job("fresh", "running", 2), job("stopping", "cancelling", 30)], { dead: "closed", alive: "running", fresh: "missing", stopping: "missing" });
    expect(await s.run()).toEqual({ failed: 1, cancelled: 1 });
    expect(s.row("dead")).toMatchObject({ status: "failed", error: { retryable: true } });
    expect(s.row("stopping").status).toBe("cancelled");
    expect(s.row("alive").status).toBe("running");
    expect(s.row("fresh").status).toBe("running");
    expect(s.released.sort()).toEqual(["hold-dead", "hold-stopping"]);
  });

  it("gives queued jobs six hours before treating a missing workflow as lost", async () => {
    const s = setup([job("waiting", "queued", 60), job("lost", "queued", 7 * 60)], {});
    expect(await s.run()).toEqual({ failed: 1, cancelled: 0 });
    expect(s.row("waiting").status).toBe("queued");
    expect(s.row("lost").status).toBe("failed");
  });

  it("does not claim a job was free when its hold cannot be released", async () => {
    const s = setup([job("ran", "running", 30)], { ran: "closed" }, () => { throw new Error("conflict: reservation already settled"); });
    await s.run();
    expect(String((s.row("ran").error as { message: string }).message)).toMatch(/credit history/);
  });

  it("changes nothing when Temporal cannot be reached", async () => {
    const s = setup([job("a", "running", 30)], {});
    await expect(reconcileStuckJobs(s.m.db, async () => { throw new Error("unavailable"); }, NOW)).rejects.toThrow("unavailable");
    expect(s.row("a").status).toBe("running");
    expect(s.released).toEqual([]);
  });
});
