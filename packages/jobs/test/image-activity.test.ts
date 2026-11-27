import { compileBrandContext, emptyKit } from "@arcatic/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("@temporalio/activity", () => ({
  ApplicationFailure: { create: (f: { type: string; message: string; nonRetryable: boolean }) => Object.assign(new Error(f.message), f) },
  Context: { current: () => ({ heartbeat: () => undefined, cancelled: new Promise(() => undefined), cancellationSignal: new AbortController().signal }) },
}));
const { createImageActivities } = await import("../src/image-activity.js");
const { memDb } = await import("./mem-db.js");

const PNG = new Uint8Array(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const input = { jobId: "00000000-0000-4000-8000-000000000001", workspaceId: "w1", brandId: "b1", contentType: "image" as const, prompt: "idli on a leaf", preset: "instagram-square", count: 1, modelKey: "hosted", chargeCredits: 1 };

async function setup() {
  const ctx = await compileBrandContext(emptyKit("b1", "Annapurna"));
  return memDb({
    brands: [{ id: "b1", workspace_id: "w1", active_kit_version_id: "kv1" }],
    brand_contexts: [{ kit_version_id: "kv1", workspace_id: "w1", context: ctx }],
    ai_models: [{ key: "hosted", provider: "other", kind: "image", checkpoint: "vendor-image-1", enabled: true, commercial_use: true, license: "Vendor terms", default_params: {} }],
  });
}

describe("image generation through an image service", () => {
  it("stores what the service returned, with its licence and no made-up settings", async () => {
    const { db, tables } = await setup();
    const generate = vi.fn(async () => [PNG]);
    const r = await createImageActivities({ db, comfy: null, imageApi: { generate } as never }).generateImage(input);
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ model: "vendor-image-1", count: 1 }));
    expect(r.assetIds).toHaveLength(1);
    expect(tables.media_assets![0]).toMatchObject({ kind: "image", source: "generated", mime_type: "image/png", metadata: { license: "Vendor terms", seed: null } });
    expect(tables.content_versions![0]).toMatchObject({ origin: "ai", model: "hosted", model_params: { service: "image-api", model: "vendor-image-1" } });
  });
  it("makes nothing when the service is not configured", async () => {
    const { db, tables } = await setup();
    await expect(createImageActivities({ db, comfy: null }).generateImage(input)).rejects.toMatchObject({ type: "not_configured", nonRetryable: true });
    expect(tables.media_assets ?? []).toHaveLength(0);
  });
  it("refuses a reply that is not an image", async () => {
    const { db, tables } = await setup();
    const imageApi = { generate: async () => [new TextEncoder().encode("<html>")] } as never;
    await expect(createImageActivities({ db, comfy: null, imageApi }).generateImage(input)).rejects.toThrow();
    expect(tables.media_assets ?? []).toHaveLength(0);
  });
});
