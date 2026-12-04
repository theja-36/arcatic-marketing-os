import { describe, expect, it } from "vitest";
import { processLagoWebhook } from "../src/billing.js";
import { memDb } from "./mem-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const plans = [
  { key: "starter", name: "Starter", monthly_credits: 300, price_minor: 149900, currency: "INR", limits: { max_brands: 1, max_seats: 2, max_connected_accounts: 5 }, lago_plan_code: "arcatic_starter" },
  { key: "growth", name: "Growth", monthly_credits: 1500, price_minor: 499900, currency: "INR", limits: { max_brands: 3, max_seats: 5, max_connected_accounts: 15 }, lago_plan_code: "arcatic_growth" },
  { key: "agency", name: "Agency", monthly_credits: 6000, price_minor: 1499900, currency: "INR", limits: { max_brands: 15, max_seats: 20, max_connected_accounts: 75 }, lago_plan_code: "arcatic_agency" },
];
function seed(sub: Record<string, unknown>, usage: Record<string, number> = {}) {
  const grants: Array<Record<string, unknown>> = [];
  const m = memDb({ workspaces: [{ id: WS }], plans, invoices: [], credit_topups: [], subscriptions: [{ workspace_id: WS, status: "active", past_due_since: null, ...sub }] }, {
    grant_credits: (a) => { grants.push(a); return { id: grants.length }; },
    entitlement_usage: () => usage,
  });
  return { ...m, grants };
}
const invoice = (fees: unknown[], o: Record<string, unknown> = {}) => ({
  lago_id: "inv-1", number: "ARC-001", invoice_type: "subscription", status: "finalized", payment_status: "succeeded", currency: "INR",
  fees_amount_cents: 499900, total_amount_cents: 589882, issuing_date: "2026-11-17", file_url: null, customer: { external_id: WS }, fees, ...o,
});

describe("plan credits come from the plan the invoice bills (billing group)", () => {
  it("an old growth invoice paid after an upgrade to agency is worth growth's credits", async () => {
    const m = seed({ plan_key: "agency" });
    await processLagoWebhook(m.db, { webhook_type: "invoice.payment_status_updated", invoice: invoice([{ item: { type: "subscription", code: "arcatic_growth" }, amount_cents: 499900 }]) as never });
    expect(m.grants.map((g) => g.p_amount)).toEqual([1500]);
  });
  it("a starter renewal paid before subscription.started moves plan_key is worth starter's credits", async () => {
    const m = seed({ plan_key: "agency" });
    await processLagoWebhook(m.db, { webhook_type: "invoice.payment_status_updated", invoice: invoice([{ item: { type: "subscription", code: "arcatic_starter" }, amount_cents: 149900 }], { fees_amount_cents: 149900 }) as never });
    expect(m.grants.map((g) => g.p_amount)).toEqual([300]);
  });
  it("usage charges on the invoice earn no plan credits", async () => {
    const m = seed({ plan_key: "growth" });
    await processLagoWebhook(m.db, { webhook_type: "invoice.payment_status_updated", invoice: invoice([
      { item: { type: "subscription", code: "arcatic_growth" }, amount_cents: 249950 },
      { item: { type: "charge", code: "arcatic_credits" }, amount_cents: 249950 },
    ]) as never });
    expect(m.grants.map((g) => g.p_amount)).toEqual([750]);
  });
  it("an invoice of usage charges only earns nothing", async () => {
    const m = seed({ plan_key: "growth" });
    await processLagoWebhook(m.db, { webhook_type: "invoice.payment_status_updated", invoice: invoice([{ item: { type: "charge", code: "arcatic_credits" }, amount_cents: 499900 }]) as never });
    expect(m.grants).toEqual([]);
  });
});

describe("an unpaid start stays incomplete (billing group)", () => {
  it("subscription.started with Lago status active doesn't activate a plan waiting for its first payment", async () => {
    const m = seed({ plan_key: "agency", status: "incomplete" });
    await processLagoWebhook(m.db, { webhook_type: "subscription.started", subscription: { lago_id: "s2", external_id: WS, external_customer_id: WS, plan_code: "arcatic_agency", status: "active" } });
    expect(m.tables.subscriptions![0]).toMatchObject({ status: "incomplete" });
    await processLagoWebhook(m.db, { webhook_type: "invoice.payment_status_updated", invoice: { lago_id: "inv-9", number: "ARC-9", invoice_type: "subscription", status: "finalized", payment_status: "succeeded", currency: "INR", fees_amount_cents: 1499900, total_amount_cents: 1769882, issuing_date: "2026-12-04", file_url: null, customer: { external_id: WS }, fees: [{ item: { type: "subscription", code: "arcatic_agency" }, amount_cents: 1499900 }] } as never });
    expect(m.tables.subscriptions![0]).toMatchObject({ status: "active" });
  });
  it("an already active plan is still kept active by subscription events", async () => {
    const m = seed({ plan_key: "growth", status: "active" });
    await processLagoWebhook(m.db, { webhook_type: "subscription.updated", subscription: { lago_id: "s2", external_id: WS, external_customer_id: WS, plan_code: "arcatic_growth", status: "active" } });
    expect(m.tables.subscriptions![0]).toMatchObject({ status: "active" });
  });
});
