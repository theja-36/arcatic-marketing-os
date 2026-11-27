import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { sourceCost } from "../src/routes/knowledge.js";
import { safeFetchBytes } from "@arcatic/core";
import type { ApiDeps, Membership } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";

function fakeDb(result: unknown = { data: { id: BRAND }, error: null }) {
  const builder: any = new Proxy(() => undefined, {
    get: (_t, prop) => (prop === "then" ? (res: (v: unknown) => void) => res(result) : () => builder),
    apply: () => builder,
  });
  return { from: () => builder, rpc: () => builder, storage: { from: () => builder } } as any;
}

const resolveHost = async (h: string) => (h.endsWith(".internal.test") ? ["10.1.2.3"] : ["93.184.216.34"]);
const png = () => {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, 800);
  new DataView(b.buffer).setUint32(20, 600);
  return b;
};

function deps(role: Membership["role"], over: Partial<ApiDeps> = {}): ApiDeps {
  return {
    corsOrigins: [],
    verifyJwt: async () => ({ sub: "user-1" }),
    resolveApiKey: async () => null,
    resolveMembership: async () => ({ role, brandRestricted: false }),
    userDb: () => fakeDb(),
    serviceDb: () => fakeDb({ data: null, error: null }),
    jobs: vi.fn(async () => { throw new Error("no temporal in tests"); }),
    resolveHost,
    pacer: { wait: async () => {} },
    ...over,
  };
}
const req = (app: ReturnType<typeof buildApp>, path: string, payload: unknown, headers: Record<string, string> = {}) =>
  app.request(`/v1/workspaces/${WS}${path}`, { method: "POST", body: JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json", ...headers } });

describe("knowledge routes", () => {
  it("requires an Idempotency-Key to add a source", async () => {
    const res = await req(buildApp(deps("editor")), `/brands/${BRAND}/sources`, { type: "text", title: "Notes", body: "hello" });
    expect(res.status).toBe(422);
  });
  it("refuses URLs that resolve to private addresses", async () => {
    const res = await req(buildApp(deps("editor")), `/brands/${BRAND}/sources`, { type: "url", url: "https://wiki.internal.test/page" }, { "idempotency-key": "k-0000001" });
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/private or reserved/);
  });
  it("blocks viewers from adding sources and validates per-type fields", async () => {
    expect((await req(buildApp(deps("viewer")), `/brands/${BRAND}/sources`, { type: "text", title: "x", body: "y" }, { "idempotency-key": "k-0000002" })).status).toBe(403);
    const bad = await req(buildApp(deps("editor")), `/brands/${BRAND}/sources`, { type: "crawl", url: "https://x.in", limit: 5000 }, { "idempotency-key": "k-0000003" });
    expect(bad.status).toBe(422);
  });
  it("reserves for the worst case per source type", () => {
    expect(sourceCost({ type: "crawl", url: "https://x.in", limit: 25, tags: [], visibility: "brand" })).toEqual({ estimate: 2.5, max: 3.75 });
    expect(sourceCost({ type: "media", mediaAssetId: BRAND, language: "auto", maxMinutes: 60, tags: [], visibility: "brand" })).toEqual({ estimate: 15, max: 45 });
    expect(sourceCost({ type: "drive" }, 100_000_000).max).toBe(22.5);   // capped at 300 pages
    expect(sourceCost({ type: "text", title: "t", body: "x".repeat(6001), tags: [], visibility: "brand" }).estimate).toBe(0.15);
  });
});

describe("importing past posts from a connected account", () => {
  const ACCOUNT = "55555555-5555-4555-8555-555555555555";
  const OTHER_BRAND = "66666666-6666-4666-8666-666666666666";
  const account = (over: Record<string, unknown> = {}) => ({ id: ACCOUNT, brand_id: null, display_name: "Annapurna Foods", channel: "instagram", transport: "postiz", status: "active", enabled: true, ...over });

  /** Answers by table and records inserts. */
  function tableDb(row: Record<string, unknown> | null, inserted: Array<Record<string, unknown>>) {
    const from = (table: string) => {
      let result: unknown = { data: table === "connected_accounts" ? row : { id: BRAND }, error: null };
      const b: any = new Proxy(() => undefined, {
        get: (_t, prop) => {
          if (prop === "then") return (res: (v: unknown) => void) => res(result);
          if (prop === "insert") return (r: Record<string, unknown>) => { inserted.push(r); result = { data: { id: "src-1", type: r.type, title: r.title, status: "pending" }, error: null }; return b; };
          return () => b;
        },
      });
      return b;
    };
    return { from, rpc: () => from("rpc") } as any;
  }
  const add = async (row: Record<string, unknown> | null, over: Record<string, unknown> = {}) => {
    const inserted: Array<Record<string, unknown>> = [];
    const app = buildApp(deps("editor", { userDb: () => tableDb(row, inserted) }));
    const res = await req(app, `/brands/${BRAND}/sources`, { type: "social_account", accountId: ACCOUNT, ...over }, { "idempotency-key": "k-0000009" });
    return { res, inserted };
  };

  it("stores a social reference that remembers the account, platform and period", async () => {
    const { inserted } = await add(account(), { days: 180 });
    expect(inserted[0]).toMatchObject({ type: "social_reference", title: "Posts from Annapurna Foods", parser: "plain", metadata: { platform: "instagram", accountId: ACCOUNT, days: 180 } });
  });

  it.each([
    ["an account this workspace doesn't have", null, /not found/i],
    ["another brand's account", account({ brand_id: OTHER_BRAND }), /another brand/i],
    ["a disconnected account", account({ status: "disconnected" }), /reconnect/i],
    ["an account that is switched off", account({ enabled: false }), /switched off/i],
    ["an account that isn't on the publishing service", account({ transport: "wordpress", channel: "wordpress" }), /publishing service/i],
  ])("refuses %s without creating anything", async (_name, row, message) => {
    const { res, inserted } = await add(row as Record<string, unknown> | null);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect((await res.json()).error.message).toMatch(message);
    expect(inserted).toHaveLength(0);
  });

  it("reserves for the largest import", () => {
    expect(sourceCost({ type: "social_account", accountId: ACCOUNT, days: 90, tags: [], visibility: "brand" }).estimate).toBe(0.35);
  });
});

describe("media URL import", () => {
  const missing = () => new Response("no", { status: 404 });
  /** Answers robots.txt with "no file" unless told otherwise, and everything else with `file`. */
  const site = (file: () => Response, robots: () => Response = missing) =>
    vi.fn(async (url: string, _init?: RequestInit) => (url.endsWith("/robots.txt") ? robots() : file()));
  const asked = (f: ReturnType<typeof site>) => f.mock.calls.map((c) => c[0]);
  const image = () => new Response(png(), { status: 200, headers: { "content-type": "image/png" } });
  const importUrl = (f: ReturnType<typeof site>, url = "https://cdn.example.com/logo.png") =>
    req(buildApp(deps("editor", { fetchImpl: f as never })), "/media/import-url", { url });

  it("re-checks every redirect hop (no SSRF via redirect)", async () => {
    const f = site(() => new Response(null, { status: 302, headers: { location: "http://metadata.internal.test/latest" } }));
    expect((await importUrl(f)).status).toBe(422);
    expect(asked(f)).toEqual(["https://cdn.example.com/robots.txt", "https://cdn.example.com/logo.png"]);
  });
  it("rejects SVG and non-images by content, not extension", async () => {
    const svg = site(() => new Response("<svg onload=alert(1)></svg>", { status: 200 }));
    expect((await (await importUrl(svg)).json()).error.message).toMatch(/SVG/);
    const html = site(() => new Response("<!doctype html><html></html>", { status: 200 }));
    expect((await importUrl(html, "https://cdn.example.com/a.jpg")).status).toBe(422);
  });
  it("imports a real image with its dimensions, naming itself", async () => {
    const f = site(image);
    expect((await importUrl(f, "https://cdn.example.com/hero.png")).status).toBe(201);
    for (const [, init] of f.mock.calls) expect((init!.headers as Record<string, string>)["user-agent"]).toBe("ArcaticBot/1.0 (+https://arcatic.vercel.app/bot)");
  });
  it("leaves alone a file the site's robots.txt closes to us", async () => {
    const f = site(image, () => new Response("User-agent: ArcaticBot\nDisallow: /"));
    const res = await importUrl(f);
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/robots\.txt/);
    expect(asked(f)).toEqual(["https://cdn.example.com/robots.txt"]);
  });
});

describe("safeFetchBytes", () => {
  it("enforces the size cap while streaming even without content-length", async () => {
    const stream = new ReadableStream({ start(ctl) { for (let i = 0; i < 10; i++) ctl.enqueue(new Uint8Array(1000)); ctl.close(); } });
    const f = async () => new Response(stream, { status: 200 });
    await expect(safeFetchBytes("https://x.example.com/big", { resolve: resolveHost, maxBytes: 5000, fetchImpl: f as never })).rejects.toThrow(/larger than/);
  });
  it("follows safe redirects", async () => {
    let n = 0;
    const f = async () => (n++ === 0 ? new Response(null, { status: 301, headers: { location: "/final.png" } }) : new Response(png()));
    const r = await safeFetchBytes("https://x.example.com/a", { resolve: resolveHost, maxBytes: 10_000, fetchImpl: f as never });
    expect(r.finalUrl).toBe("https://x.example.com/final.png");
  });
});
