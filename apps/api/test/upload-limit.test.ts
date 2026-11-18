import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { assertUploadSize } from "../src/upload-limit.js";
import type { ApiDeps } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
function fakeDb() {
  const result = { data: [], error: null };
  const b: any = new Proxy(() => undefined, { get: (_t, p) => (p === "then" ? (r: (v: unknown) => void) => r(result) : () => b), apply: () => b });
  return { from: () => b, rpc: () => b, storage: { from: () => b } } as any;
}
const deps = (): ApiDeps => ({
  corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
  resolveMembership: async () => ({ role: "editor", brandRestricted: false }),
  userDb: () => fakeDb(), serviceDb: () => fakeDb(), jobs: vi.fn(async () => { throw new Error("n/a"); }),
});
const upload = (bytes: number) => buildApp(deps()).request(`/v1/workspaces/${WS}/media/upload-url`, {
  method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" },
  body: JSON.stringify({ filename: "clip.mp4", mimeType: "video/mp4", bytes }),
});
afterEach(() => { delete process.env.UPLOAD_MAX_MB; });

describe("upload size limit (Free-plan staging uses 50 MB)", () => {
  it("assertUploadSize: 50 MB environment", () => {
    expect(() => assertUploadSize(50 * 1048576, { UPLOAD_MAX_MB: "50" })).not.toThrow();
    expect(() => assertUploadSize(50 * 1048576 + 1, { UPLOAD_MAX_MB: "50" })).toThrow(/50 MB/);
    expect(() => assertUploadSize(400 * 1048576, {})).not.toThrow();           // default 500 MB
  });
  it("the media upload-url route refuses a 60 MB video when the environment allows 50, and accepts 40 MB", async () => {
    process.env.UPLOAD_MAX_MB = "50";
    const big = await upload(60 * 1048576);
    expect(big.status).toBe(422);
    expect(JSON.stringify(await big.json())).toMatch(/50 MB/);
    expect((await upload(40 * 1048576)).status).toBe(201);
  });
  it("without the setting the platform default (500 MB) applies", async () => {
    expect((await upload(60 * 1048576)).status).toBe(201);
  });
});
