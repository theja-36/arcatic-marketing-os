import { describe, expect, it } from "vitest";
import { memDb } from "../../../packages/jobs/test/mem-db.js";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";

function setup() {
  const m = memDb({ media_assets: [{ id: "photo", workspace_id: WS, kind: "image", status: "ready", title: "Photo", metadata: {} }] });
  const storage = { from: () => ({ createSignedUploadUrl: async () => ({ data: { signedUrl: "https://storage.test/up", token: "t" }, error: null }) }) };
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role: "editor", brandRestricted: false }), userDb: () => m.db, serviceDb: () => ({ ...m.db, storage }) as never, jobs: (async () => ({})) as never,
  };
  const app = buildApp(deps);
  const call = (method: string, path: string, payload?: unknown) => app.request(`/v1/workspaces/${WS}${path}`, { method, body: payload === undefined ? undefined : JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
  const upload = (extra: object) => call("POST", "/media/upload-url", { filename: "video-text-o1.png", mimeType: "image/png", bytes: 100, ...extra });
  const titles = async () => ((await (await call("GET", "/media")).json()) as { data: Array<{ title: string }> }).data.map((a) => a.title);
  return { upload, titles, tables: m.tables };
}

describe("pictures the video editor draws for its text", () => {
  it("are marked on upload and left out of the media library", async () => {
    const { upload, titles, tables } = setup();
    expect((await upload({ purpose: "video_text" })).status).toBe(201);
    expect(tables.media_assets!.at(-1)!.metadata).toEqual({ purpose: "video_text" });
    expect(await titles()).toEqual(["Photo"]);
  });

  it("leaves ordinary uploads in the library, even with the same name, and refuses unknown purposes", async () => {
    const { upload, titles } = setup();
    await upload({});
    expect((await titles()).sort()).toEqual(["Photo", "video-text-o1.png"]);
    expect((await upload({ purpose: "anything" })).status).toBe(422);
  });
});
