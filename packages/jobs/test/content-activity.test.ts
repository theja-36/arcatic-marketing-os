import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileBrandContext, emptyKit, markHumanEdits, docFrom, type ContentDoc } from "@arcatic/core";
import type { LlmProvider } from "@arcatic/ai";
import { describe, expect, it, vi } from "vitest";

vi.mock("@temporalio/activity", () => ({ Context: { current: () => ({ heartbeat: () => undefined, cancelled: new Promise(() => undefined), cancellationSignal: new AbortController().signal }) } }));
const { generateContentActivity } = await import("../src/content-activity.js");
const { memDb } = await import("./mem-db.js");

const WS = "w1";
const BRAND = "b1";

async function setup(extra: Record<string, Array<Record<string, unknown>>> = {}) {
  const ctx = await compileBrandContext({
    ...emptyKit(BRAND, "Annapurna"),
    facts: { "vocabulary.banned": { id: "vocabulary.banned", value: ["cheap"], status: "approved", origin: "human", sources: [] } },
  });
  return memDb({
    brands: [{ id: BRAND, workspace_id: WS, active_kit_version_id: "kv1" }],
    brand_contexts: [{ kit_version_id: "kv1", workspace_id: WS, context: ctx }],
    ...extra,
  }, { search_knowledge: () => [], search_knowledge_in: () => [] });
}
const llm = (output: unknown) => {
  const fn = vi.fn();
  const p: LlmProvider = {
    async generateStructured(req) {
      fn(req);
      return { output: req.schema.parse(output), model: "claude-opus-5-5", usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 }, stopReason: "end_turn", servedByFallback: false };
    },
  };
  return { p, fn };
};
const base = { workspaceId: WS, brandId: BRAND, chargeCredits: 1, reservationId: "r" };

describe("generateContentActivity", () => {
  it("creates an item and version with provenance, validation and topic link; retries are idempotent", async () => {
    const { db, tables } = await setup({ campaign_topics: [{ id: "t1", workspace_id: WS, status: "in_production" }] });
    const { p, fn } = llm({ variants: [{ hook: "Cheap idli", body: "Hot by 7am", cta: "Order", hashtags: ["#idli"], alt_text: "", cited_chunk_ids: [] }] });
    const input = { ...base, jobId: "j1", templateKey: "social.post@1", input: { channel: "instagram", topic: "Breakfast" }, topicId: "t1" };
    const r = await generateContentActivity(db, p, null, input);
    expect(r.validationPassed).toBe(false);   // banned word
    const v = tables.content_versions![0]!;
    expect(v).toMatchObject({ version: 1, origin: "ai", prompt_template: "social.post@1", model: "claude-opus-5-5", generation_job_id: "j1" });
    expect((v.body as { doc: ContentDoc }).doc.blocks[0]!.text).toBe("Cheap idli");
    expect((v.validation_report as { issues: Array<{ code: string; blockId: string }> }).issues[0]).toMatchObject({ code: "banned_word", blockId: "b1" });
    expect(tables.content_items![0]).toMatchObject({ type: "social_post", channel: "instagram", status: "draft", current_version_id: v.id, topic_id: "t1" });
    expect(tables.campaign_topics![0]).toMatchObject({ status: "done", content_item_id: tables.content_items![0]!.id });
    const again = await generateContentActivity(db, p, null, input);
    expect(again.contentVersionId).toBe(v.id);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("adds only accepted, matching learnings to the prompt and records which were used", async () => {
    const { db, tables } = await setup({ insights: [
      { id: "i1", workspace_id: WS, brand_id: BRAND, status: "accepted", guidance: "Keep Instagram text around 200 characters.", applies_to: { channel: "instagram" }, decided_at: "2026-11-10" },
      { id: "i2", workspace_id: WS, brand_id: BRAND, status: "accepted", guidance: "Use at most 3 hashtags on X.", applies_to: { channel: "x" }, decided_at: "2026-11-11" },
      { id: "i3", workspace_id: WS, brand_id: BRAND, status: "new", guidance: "Post more videos.", applies_to: { channel: "instagram" }, decided_at: null },
    ] });
    const { p, fn } = llm({ variants: [{ hook: "Idli", body: "Hot by 7am", cta: "Order", hashtags: ["#idli"], alt_text: "", cited_chunk_ids: [] }] });
    await generateContentActivity(db, p, null, { ...base, jobId: "j9", templateKey: "social.post@1", input: { channel: "instagram", topic: "Breakfast" } });
    const user = fn.mock.calls[0]![0].user as string;
    expect(user).toContain("<learnings>");
    expect(user).toContain("Keep Instagram text around 200 characters.");
    expect(user).not.toContain("hashtags on X");
    expect(user).not.toContain("Post more videos");
    expect(tables.content_versions!.at(-1)!.insight_ids).toEqual(["i1"]);
  });

  it("uses a picked source even when search matches nothing, and never another member's private one", async () => {
    const source = (id: string, more: Record<string, unknown> = {}) => ({ id, workspace_id: WS, brand_id: BRAND, parent_source_id: null, title: id, url: null, status: "ready", visibility: "brand", owner_id: "u1", ...more });
    const chunk = (id: string, source_id: string, content: string) => ({ id, brand_id: BRAND, source_id, ordinal: 0, content, page_url: null });
    const { db } = await setup({
      sources: [source("post"), source("theirs", { visibility: "private", owner_id: "u2" }), source("mine", { visibility: "private" }), source("other", { brand_id: "b2" })],
      knowledge_chunks: [chunk("c1", "post", "Bruno naps on the cardamom sacks."), chunk("c2", "theirs", "Secret supplier price."), chunk("c3", "mine", "My own tasting note."), chunk("c4", "other", "Another brand's text.")],
    });
    const { p, fn } = llm({ variants: [{ hook: "Idli", body: "Hot by 7am", cta: "Order", hashtags: [], alt_text: "", cited_chunk_ids: ["c1"] }] });
    await generateContentActivity(db, p, null, { ...base, jobId: "j10", requestedBy: "u1", referenceSourceIds: ["post", "theirs", "mine", "other"], templateKey: "social.post@1", input: { channel: "instagram", topic: "This Monday" } });
    const user = fn.mock.calls[0]![0].user as string;
    expect(user).toContain("Bruno naps on the cardamom sacks.");
    expect(user).toContain("My own tasting note.");
    expect(user).not.toContain("Secret supplier price.");
    expect(user).not.toContain("Another brand's text.");
  });

  it("regenerate keeps human-edited blocks byte-for-byte and records what changed", async () => {
    const ai = docFrom([["hook", "Fresh idli"], ["body", "Soft and hot."], ["cta", "Order now"]]);
    const edited = markHumanEdits(ai, { format: 1, blocks: ai.blocks.map((b) => (b.id === "b2" ? { ...b, text: "Made with my grandmother's recipe." } : b)) }).doc;
    const { db, tables } = await setup({
      content_items: [{ id: "ci1", workspace_id: WS, brand_id: BRAND, type: "social_post", channel: "instagram", language: "en", current_version_id: "v1", status: "approved" }],
      content_versions: [{ id: "v1", workspace_id: WS, content_item_id: "ci1", version: 1, body: { format: 1, doc: edited }, media_asset_ids: ["photo"] }],
    });
    const { p } = llm({ blocks: [{ id: "b1", text: "Breakfast, sorted" }, { id: "b2", text: "MODEL TRIED TO CHANGE THIS" }, { id: "b3", text: "Message us" }] });
    await generateContentActivity(db, p, null, { ...base, jobId: "j2", templateKey: "social.post@1", input: {}, mode: "regenerate", contentItemId: "ci1", focus: "festive" });
    const v2 = tables.content_versions!.find((v) => v.version === 2)!;
    const doc = (v2.body as { doc: ContentDoc }).doc;
    expect(doc.blocks.map((b) => [b.text, b.origin])).toEqual([["Breakfast, sorted", "ai"], ["Made with my grandmother's recipe.", "human"], ["Message us", "ai"]]);
    expect(v2).toMatchObject({ origin: "ai_edit", base_version: 1, transform: "regenerate", regenerated_block_ids: ["b1", "b3"], media_asset_ids: ["photo"] });
    expect(tables.learning_signals![0]).toMatchObject({ signal: "regenerate", details: { focus: "festive", blocks: ["b1", "b3"] } });
    expect(tables.content_items![0]!.current_version_id).toBe(v2.id);
  });

  it("translation creates a linked item in the target language", async () => {
    const { db, tables } = await setup({
      content_items: [{ id: "ci1", workspace_id: WS, brand_id: BRAND, type: "social_post", channel: "instagram", language: "en", current_version_id: "v1", status: "draft" }],
      content_versions: [{ id: "v1", workspace_id: WS, content_item_id: "ci1", version: 3, body: { format: 1, doc: docFrom([["hook", "Fresh idli"]]) }, media_asset_ids: ["photo"] }],
    });
    const { p } = llm({ blocks: [{ id: "b1", text: "తాజా ఇడ్లీ" }] });
    const r = await generateContentActivity(db, p, null, { ...base, jobId: "j3", templateKey: "social.post@1", input: {}, mode: "translate", targetLanguage: "te", contentItemId: "ci1" });
    const item = tables.content_items!.find((i) => i.id === r.contentItemId)!;
    expect(item).toMatchObject({ language: "te", source_item_id: "ci1", type: "social_post" });
    expect(tables.content_versions!.find((v) => v.id === r.contentVersionId)).toMatchObject({ version: 1, origin: "ai", base_version: null, media_asset_ids: ["photo"] });
  });

  it("saves nothing when the model hands the text back unchanged or in the wrong language", async () => {
    const start = () => setup({
      content_items: [{ id: "ci1", workspace_id: WS, brand_id: BRAND, type: "social_post", channel: "instagram", language: "en", current_version_id: "v1", status: "draft" }],
      content_versions: [{ id: "v1", workspace_id: WS, content_item_id: "ci1", version: 1, body: { format: 1, doc: docFrom([["hook", "Fresh idli"]]) }, media_asset_ids: [] }],
    });
    for (const [text, expected] of [["Fresh idli", /unchanged/], ["Hot idli", /language you asked for/]] as const) {
      const { db, tables } = await start();
      const { p } = llm({ blocks: [{ id: "b1", text }] });
      await expect(generateContentActivity(db, p, null, { ...base, jobId: "j4", templateKey: "social.post@1", input: {}, mode: "translate", targetLanguage: "te", contentItemId: "ci1" })).rejects.toThrow(expected);
      expect(tables.content_items).toHaveLength(1);
      expect(tables.content_versions).toHaveLength(1);
    }
  });

  it("saves nothing when a new draft comes back with no words", async () => {
    const { db, tables } = await setup();
    const { p } = llm({ title_options: [""], hook: "", scenes: [{ visual: "", voiceover: "", on_screen_text: "" }], cta: "", description: "", chapters: [], cited_chunk_ids: [] });
    await expect(generateContentActivity(db, p, null, { ...base, jobId: "j-empty", templateKey: "video.script@1", input: { channel: "youtube", topic: "Breakfast" } })).rejects.toThrow(/empty answer/);
    const dots = llm({ title_options: ["..."], hook: "...", scenes: [{ visual: "", voiceover: "", on_screen_text: "" }], cta: "...", description: "…", chapters: [], cited_chunk_ids: [] });
    await expect(generateContentActivity(db, dots.p, null, { ...base, jobId: "j-dots", templateKey: "video.script@1", input: { channel: "youtube", topic: "Breakfast" } })).rejects.toThrow(/empty answer/);
    expect(tables.content_items ?? []).toHaveLength(0);
    expect(tables.content_versions ?? []).toHaveLength(0);
  });

  it("keeps the kind asked for when kinds share a writing template", async () => {
    const { db, tables } = await setup();
    const { p } = llm({ title_options: ["Idli"], hook: "Hot idli", scenes: [{ visual: "Steam", voiceover: "Soft and hot", on_screen_text: "Idli" }], cta: "Order", description: "", chapters: [], cited_chunk_ids: [] });
    await generateContentActivity(db, p, null, { ...base, jobId: "j-short", templateKey: "video.script@1", contentType: "short_video", input: { channel: "instagram", topic: "Breakfast", format: "short" } });
    // a kind that doesn't use this template is ignored
    await generateContentActivity(db, p, null, { ...base, jobId: "j-odd", templateKey: "video.script@1", contentType: "email", input: { channel: "youtube", topic: "Breakfast" } });
    expect(tables.content_items!.map((i) => i.type)).toEqual(["short_video", "yt_script"]);
  });

  const post = { templateKey: "social.post@1", input: { channel: "instagram", topic: "Breakfast" } };
  const answer = { variants: [{ hook: "Idli", body: "Hot by 7am", cta: "Order", hashtags: ["#idli"], alt_text: "", cited_chunk_ids: [] }] };

  it.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("shows a video reference to the model as still frames, and says they are frames", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ref-video-"));
    const file = join(dir, "v.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=duration=3:size=320x240:rate=10", "-pix_fmt", "yuv420p", file]);
    const bytes = new Uint8Array(readFileSync(file));
    rmSync(dir, { recursive: true });
    const { db } = await setup({ media_assets: [{ id: "vid", workspace_id: WS, brand_id: BRAND, kind: "video", status: "ready", storage_path: "v.mp4", bytes: bytes.byteLength }] });
    await db.storage.from("media").upload("v.mp4", bytes);
    const { p, fn } = llm(answer);
    await generateContentActivity(db, p, null, { ...base, ...post, jobId: "jv", referenceMediaIds: ["vid"] });
    const req = fn.mock.calls[0]![0] as { images: Array<{ mediaType: string; data: string }>; user: string };
    expect(req.images.map((i) => i.mediaType)).toEqual(["image/jpeg", "image/jpeg", "image/jpeg"]);
    expect(new Set(req.images.map((i) => i.data)).size).toBe(3);
    expect(req.user).toContain("Pictures 1 to 3 are still frames");
  }, 20_000);

  it("never shows the model another brand's file", async () => {
    const { db } = await setup({ media_assets: [{ id: "other", workspace_id: WS, brand_id: "b2", kind: "image", status: "ready", storage_path: "o.png", bytes: 10 }] });
    await db.storage.from("media").upload("o.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]));
    const { p, fn } = llm(answer);
    await expect(generateContentActivity(db, p, null, { ...base, ...post, jobId: "jo", referenceMediaIds: ["other"] })).rejects.toThrow(/this brand's library/);
    expect(fn).not.toHaveBeenCalled();
  });

  it("captions require a reference image", async () => {
    const { db } = await setup();
    const { p } = llm({});
    await expect(generateContentActivity(db, p, null, { ...base, jobId: "j4", templateKey: "social.caption@1", input: { channel: "instagram" } })).rejects.toThrow(/Choose the image/);
  });
});
