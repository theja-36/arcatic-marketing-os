import { describe, expect, it } from "vitest";
import { limitsInForce } from "../src/plan-limits.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const trial = { key: "trial", name: "Trial", limits: { max_brands: 1, max_seats: 2, max_connected_accounts: 3 } };
const starter = { key: "starter", name: "Starter", limits: { max_brands: 1, max_seats: 2, max_connected_accounts: 5 } };
const agency = { key: "agency", name: "Agency", limits: { max_brands: 15, max_seats: 20, max_connected_accounts: 75, video: true } };
const db = (sub: Record<string, unknown>, plan: typeof agency) => fakeDb({ subscriptions: [{ workspace_id: WS, ...sub, plan }], plans: [trial, starter, agency] }).db;

describe("limits in force", () => {
  it("an unpaid start gets the trial's limits, not the plan's", async () => {
    const r = await limitsInForce(db({ status: "incomplete", pending_plan_key: null }, agency), WS);
    expect(r.limits).toEqual(trial.limits);
    expect(r.awaitingPayment).toBe("Agency");
  });
  it("a paid plan gets its own limits", async () => {
    expect((await limitsInForce(db({ status: "active", pending_plan_key: null }, agency), WS)).limits).toEqual(agency.limits);
  });
  it("a scheduled downgrade caps counted limits now, features stay until the change", async () => {
    const r = await limitsInForce(db({ status: "active", pending_plan_key: "starter" }, agency), WS);
    expect(r.limits).toMatchObject({ max_brands: 1, max_seats: 2, max_connected_accounts: 5, video: true });
  });
});
