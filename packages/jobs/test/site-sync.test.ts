import { generateKeyPairSync, randomBytes } from "node:crypto";
import { encryptSecret } from "@arcatic/database";
import { describe, expect, it } from "vitest";
import { createAnalyticsActivities } from "../src/analytics-activities.js";
import { memDb } from "./mem-db.js";

const WS = "w1", NOW = new Date("2026-11-27T12:00:00Z"), KEY = randomBytes(32).toString("base64");
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });

function setup(allowed: boolean) {
  const m = memDb({
    analytics_connections: [{ id: "ga1", workspace_id: WS, brand_id: "b1", provider: "google_analytics", account_ref: "123456789", secret_id: "sec", status: "active", last_error: null }],
    integration_secrets: [{ id: "sec", workspace_id: WS, purpose: "google_analytics_key", ciphertext: encryptSecret(JSON.stringify({ type: "service_account", client_email: "r@check.iam.gserviceaccount.com", private_key: privateKey }), `${WS}:google_analytics_key`, KEY) }],
    campaigns: [{ id: "c1", workspace_id: WS, brand_id: "b2", name: "Monsoon Masala" }],
    performance_metrics: [], analytics_sync_runs: [],
  });
  const rows = (list: Array<[string[], number[]]>) => ({ metadata: { currencyCode: "INR" }, rows: list.map(([d, v]) => ({ dimensionValues: d.map((value) => ({ value })), metricValues: v.map((x) => ({ value: String(x) })) })) });
  const fetchImpl = (async (url: string, init: RequestInit) => {
    if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "at" }));
    if (!allowed) return new Response(JSON.stringify({ error: { message: "No access to this property." } }), { status: 403 });
    const campaigns = String(init.body).includes("sessionCampaignName");
    return new Response(JSON.stringify(campaigns ? rows([[["20261126", "monsoon-masala"], [12, 1, 50]]]) : rows([[["20261126"], [40, 31, 25, 2, 199.5, 90]]])));
  }) as unknown as typeof fetch;
  return { m, acts: createAnalyticsActivities({ db: m.db, now: () => NOW, encryptionKey: KEY, fetchImpl }) };
}

describe("Google Analytics sync", () => {
  it("stores daily site figures and campaign visits matched to our campaigns", async () => {
    const t = setup(true);
    const r = await t.acts.syncSiteMetrics({ workspaceId: WS });
    expect(r).toEqual([{ source: "google_analytics:123456789", status: "succeeded", rows: 2 }]);
    const [site, utm] = t.m.tables.performance_metrics!;
    expect(site).toMatchObject({ kind: "site", source: "google_analytics", metric_key: "site:ga1", metric_date: "2026-11-26", brand_id: "b1", visits: 40, visitors: 31, bounces: 15, conversions: 2, conversion_value_minor: 19950, extra: { actions: 90, currency: "INR" } });
    expect(utm).toMatchObject({ kind: "utm", metric_key: "utm:ga1:monsoon-masala", campaign_id: "c1", brand_id: "b2", visits: 12, conversions: 1, conversion_value_minor: 5000 });
    expect(t.m.tables.analytics_connections![0]!.last_synced_at).toBeTruthy();
  });

  it("shows the reason on the connection when Google refuses", async () => {
    const t = setup(false);
    const r = await t.acts.syncSiteMetrics({ workspaceId: WS });
    expect(r[0]).toMatchObject({ status: "failed" });
    expect(t.m.tables.analytics_connections![0]!.last_error).toBe("Google Analytics: No access to this property.");
  });
});
