import { describe, expect, it, vi } from "vitest";

vi.mock("@temporalio/activity", async (orig) => ({ ...(await orig<object>()), Context: { current: () => ({ heartbeat: () => undefined }) } }));
const { createKnowledgeActivities } = await import("../src/knowledge-activities.js");
const { memDb } = await import("./mem-db.js");

const WS = "w1", NOW = new Date("2026-11-27T12:00:00.000Z");
const input = { jobId: "j1", workspaceId: WS, brandId: "b1", sourceId: "src1", kind: "social_account" as const, reservationId: "r1", chargeCredits: 1 };
const post = (over: Record<string, unknown> = {}) => ({
  id: "p1", content: "<p>Monsoon blend is back.</p>", publishDate: "2026-11-20T09:00:00.000Z", releaseURL: "https://example.com/p/1", releaseId: "1",
  state: "PUBLISHED", error: null, group: "g", integration: { id: "pz-1", providerIdentifier: "instagram", name: "Annapurna" }, ...over,
});
function setup(posts: unknown[], over: { account?: Record<string, unknown>; metadata?: Record<string, unknown> } = {}) {
  const asked: Array<{ startDate: string; endDate: string }> = [];
  const m = memDb({
    sources: [{ id: "src1", workspace_id: WS, brand_id: "b1", type: "social_reference", title: "Posts from Annapurna", body: null, content_hash: null, chunk_count: 0, metadata: { platform: "instagram", accountId: "acc", days: 90, ...over.metadata } }],
    connected_accounts: [{ id: "acc", workspace_id: WS, brand_id: null, display_name: "Annapurna", channel: "instagram", transport: "postiz", external_id: "pz-1", status: "active", enabled: true, ...over.account }],
  });
  const acts = createKnowledgeActivities({
    db: m.db, now: () => NOW,
    postiz: async () => ({ listPosts: async (q: { startDate: string; endDate: string }) => { asked.push(q); return { posts }; } }),
  } as never);
  const source = async () => (await m.db.from("sources").select("*").eq("id", "src1").single()).data;
  return { acts, asked, source };
}

describe("importing past posts from a connected account", () => {
  it("keeps only this account's published posts from the period asked for", async () => {
    const t = setup([
      post(),
      post({ id: "p2", content: "Not yet out", state: "QUEUE" }),
      post({ id: "p3", content: "Someone else's", integration: { id: "pz-2", providerIdentifier: "x", name: "Other" } }),
    ]);
    const r = await t.acts.fetchSocialPosts(input);
    expect(t.asked).toEqual([{ startDate: "2026-08-29T12:00:00.000Z", endDate: "2026-11-27T12:00:00.000Z" }]);
    const s = await t.source();
    expect(s.body).toBe("Posted 2026-11-20 (https://example.com/p/1)\nMonsoon blend is back.");
    expect(s.parser).toBe("plain");
    expect(s.metadata).toMatchObject({ accountId: "acc", posts: 1 });
    expect(r).toEqual({ changed: true, chars: s.body.length });
  });

  it("says why when there is nothing to import, and what to do instead", async () => {
    await expect(setup([]).acts.fetchSocialPosts(input)).rejects.toThrow(/No published posts.*last 90 days.*publishing service.*Social post/);
  });

  it("stops if the account was disconnected or moved to another brand since it was added", async () => {
    await expect(setup([post()], { account: { status: "disconnected" } }).acts.fetchSocialPosts(input)).rejects.toThrow(/reconnect/i);
    await expect(setup([post()], { account: { brand_id: "b2" } }).acts.fetchSocialPosts(input)).rejects.toThrow(/another brand/i);
    await expect(setup([post()], { account: { workspace_id: "w2" } }).acts.fetchSocialPosts(input)).rejects.toThrow(/no longer connected/i);
  });
});
