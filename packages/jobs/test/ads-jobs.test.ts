import { compileBrandContext, emptyKit } from "@arcatic/core";
import { encryptSecret } from "@arcatic/database";
import type { LlmProvider } from "@arcatic/ai";
import type { AdsSyncClient } from "@arcatic/integrations";
import { describe, expect, it, vi } from "vitest";

vi.mock("@temporalio/activity", async (orig) => ({
  ...(await orig<object>()),
  Context: { current: () => ({ heartbeat: () => undefined, cancelled: new Promise(() => undefined), cancellationSignal: new AbortController().signal, info: { attempt: 1 } }) },
}));
const { createAdsActivities } = await import("../src/ads-activities.js");
const { memDb } = await import("./mem-db.js");

const WS = "11111111-1111-4111-8111-111111111111", BRAND = "b1", CONN = "conn1", KEY = Buffer.alloc(32, 7).toString("base64");
const llm = (out: (template: string) => unknown, during?: () => void): LlmProvider => ({
  async generateStructured(req) {
    during?.();
    return { output: req.schema.parse(out(String(req.metadata?.template))), model: req.model, usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 }, stopReason: "end_turn", servedByFallback: false };
  },
} as LlmProvider);
const noLlm = llm(() => ({}));
const fakeAds = () => {
  const calls: string[] = [];
  const rec = (fn: string, res: unknown) => async () => { calls.push(fn); return res; };
  return { calls, client: { googleUpdate: rec("googleUpdate", { done: [] }), metaUpdate: rec("metaUpdate", { done: [] }) } as unknown as AdsSyncClient };
};

async function seed(over: { campaign?: Record<string, unknown>; action?: Record<string, unknown>; policy?: Record<string, unknown>; spent?: number } = {}) {
  const ctx = await compileBrandContext(emptyKit(BRAND, "Annapurna"));
  return memDb({
    brands: [{ id: BRAND, workspace_id: WS, name: "Annapurna", website_url: "https://annapurna.example", active_kit_version_id: "kv1" }],
    brand_contexts: [{ kit_version_id: "kv1", workspace_id: WS, context: ctx }],
    integration_secrets: [{ id: "sec1", workspace_id: WS, purpose: "google_ads_refresh_token", ciphertext: encryptSecret("token-123", `${WS}:google_ads_refresh_token`, KEY) }],
    analytics_connections: [{ id: CONN, workspace_id: WS, provider: "google_ads", account_ref: "1234567890", secret_id: "sec1", settings: {} }],
    ad_account_policies: [{ connection_id: CONN, workspace_id: WS, manage_enabled: true, max_daily_budget_minor: 100_000, monthly_spend_cap_minor: 1_000_000, auto_pause_on_cap: true, page_id: null, instagram_user_id: null, currency: "INR", ...over.policy }],
    ad_campaigns: [{
      id: "camp1", workspace_id: WS, brand_id: BRAND, connection_id: CONN, platform: "google", name: "Tiffin search", objective: "website_traffic", status: "paused",
      brief: { offer: "First week free" }, audience: { locations: [{ key: "2356", name: "India", type: "country" }] }, creative: { headlines: ["A", "B", "C"], descriptions: ["D one", "D two"] },
      landing_url: "https://annapurna.example/tiffin", daily_budget_minor: 50_000, currency: "INR", start_date: null, end_date: null, special_ad_categories: [], revision: 2,
      external: { campaignId: "987", budgetResourceName: "b" }, source_content_item_id: null, ...over.campaign,
    }],
    ad_actions: [{ id: "act1", workspace_id: WS, campaign_id: "camp1", action: "activate", payload: {}, campaign_revision: 2, status: "approved", ...over.action }],
    performance_metrics: over.spent ? [{ workspace_id: WS, kind: "ad", metric_key: `ad:${CONN}:987`, metric_date: new Date().toISOString().slice(0, 10), spend_minor: over.spent }] : [],
  });
}

describe("executeAdAction: the monthly spend cap", () => {
  it("refuses to re-activate a campaign, or raise its budget, once the account is over its cap", async () => {
    for (const action of [{ action: "activate", payload: {} }, { action: "budget_change", payload: { dailyBudgetMinor: 80_000 } }]) {
      const m = await seed({ spent: 1_200_000, action });
      const ads = fakeAds();
      await expect(createAdsActivities({ db: m.db, llm: noLlm, ads: ads.client, encryptionKey: KEY, adsMode: "live" }).executeAdAction({ actionId: "act1" })).rejects.toMatchObject({ type: "forbidden" });
      expect(ads.calls).toEqual([]);
      expect(m.tables.ad_campaigns![0]).toMatchObject({ status: "paused", daily_budget_minor: 50_000 });
      // the refused request is finished, not left "approved" (that would block every later request)
      expect(m.tables.ad_actions![0]).toMatchObject({ status: "failed", error: expect.stringContaining("monthly spend cap") });
    }
  });

  it("still allows activation under the cap, with auto-pause off, and budget cuts or pauses over it", async () => {
    const cases = [
      { spent: 10_000, action: { action: "activate", payload: {} } },
      { spent: 1_200_000, policy: { auto_pause_on_cap: false }, action: { action: "activate", payload: {} } },
      { spent: 1_200_000, campaign: { status: "active" }, action: { action: "budget_change", payload: { dailyBudgetMinor: 20_000 } } },
      { spent: 1_200_000, campaign: { status: "active" }, action: { action: "pause", payload: {} } },
    ];
    for (const over of cases) {
      const m = await seed(over);
      const ads = fakeAds();
      const r = await createAdsActivities({ db: m.db, llm: noLlm, ads: ads.client, encryptionKey: KEY, adsMode: "live" }).executeAdAction({ actionId: "act1" });
      expect(r.status).toBe("done");
      expect(ads.calls).toEqual(["googleUpdate"]);
    }
  });
});

describe("draftAdCampaign: an edit during drafting", () => {
  const out = (t: string) => t === "ads.brief@1"
    ? { summary: "S", angles: ["a"], audiences: [{ name: "Office", description: "d", interest_names: [], keywords: [{ text: "tiffin", match: "PHRASE" }], negative_keywords: [], age_min: 22, age_max: 40, location_hints: [] }] }
    : { headlines: ["Lunch sorted", "Fresh tiffins", "First week free"], descriptions: ["Home-style lunch at your desk.", "Try a week free."], path1: "tiffin", path2: "", cited_chunk_ids: [] };

  it("fails (so the credit hold is released) instead of reporting success when nothing was saved", async () => {
    const m = await seed({ campaign: { status: "draft", external: {} } });
    m.db.rpc = async () => ({ data: [], error: null });
    // a person saves the campaign while the model is writing (revision 2 → 3)
    // (a new row object: the in-memory db hands the activity live row references)
    const model = llm(out, () => { const c = m.tables.ad_campaigns![0]!; if (c.revision === 2) m.tables.ad_campaigns![0] = { ...c, revision: 3, name: "Edited by hand" }; });
    await expect(createAdsActivities({ db: m.db, llm: model, ads: null, encryptionKey: KEY }).draftAdCampaign({ jobId: "j", workspaceId: WS, campaignId: "camp1", chargeCredits: 3 }))
      .rejects.toMatchObject({ type: "conflict" });
    expect(m.tables.ad_campaigns![0]).toMatchObject({ revision: 3, name: "Edited by hand" });
    expect((m.tables.ad_campaigns![0] as { brief: { summary?: string } }).brief.summary).toBeUndefined();
  });

  it("saves and charges when the campaign is unchanged", async () => {
    const m = await seed({ campaign: { status: "draft", external: {} } });
    m.db.rpc = async () => ({ data: [], error: null });
    const r = await createAdsActivities({ db: m.db, llm: llm(out), ads: null, encryptionKey: KEY }).draftAdCampaign({ jobId: "j", workspaceId: WS, campaignId: "camp1", chargeCredits: 3 });
    expect(r.credits).toBe(3);
    expect(m.tables.ad_campaigns![0]).toMatchObject({ revision: 3, brief: { summary: "S" } });
  });
});
