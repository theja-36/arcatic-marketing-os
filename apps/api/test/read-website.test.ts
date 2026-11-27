import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";

type Reply = { status?: number; body?: string; type?: string; location?: string };

function setup(site: Record<string, Reply>) {
  const user = fakeDb({ brands: [{ id: BRAND, workspace_id: WS, name: "A", website_url: "https://shop.example/", languages: ["en"] }] });
  const svc = fakeDb({});
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    const r = site[url] ?? { status: 404, body: "no" };
    return new Response(r.body ?? "", { status: r.status ?? 200, headers: { "content-type": r.type ?? "text/html; charset=utf-8", ...(r.location && { location: r.location }) } });
  }) as unknown as typeof fetch;
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
    userDb: () => user.db, serviceDb: () => svc.db, jobs: (async () => { throw new Error("no jobs here"); }) as never,
    resolveHost: async (h) => (h === "internal.example" ? ["10.0.0.5"] : ["93.184.216.34"]), fetchImpl, pacer: { wait: async () => {} },
  };
  const app = buildApp(deps);
  const read = async (payload: Record<string, unknown> = { attestOwnership: true }) => {
    const res = await app.request(`/v1/workspaces/${WS}/brands/${BRAND}/kit/read-website`, { method: "POST", body: JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
    return { status: res.status, json: await res.json() };
  };
  return { read, asked, writes: () => [...user.ops, ...svc.ops].filter((o) => o.op !== "select") };
}

const home = `<html><head><meta name="description" content="Handmade soap."><link rel="stylesheet" href="/site.css"></head>
<body><a href="/about">About</a><a href="/contact">Contact</a><a href="/private/team">Team</a><a href="https://other.example/about">Other</a></body></html>`;

describe("reading a website without AI", () => {
  it("returns what the site states, reading only its own pages that robots.txt allows", async () => {
    const { read, asked, writes } = setup({
      "https://shop.example/robots.txt": { body: "User-agent: *\nDisallow: /contact", type: "text/plain" },
      "https://shop.example/": { body: home },
      "https://shop.example/about": { body: `<a href="mailto:hi@shop.example">mail</a>` },
      "https://shop.example/site.css": { body: "h1{font-family:Merriweather;color:#2a7f62}", type: "text/css" },
    });
    const { status, json } = await read();
    expect(status).toBe(200);
    expect(json.pages.map((p: { url: string }) => p.url)).toEqual(["https://shop.example/", "https://shop.example/about"]);
    expect(json.skipped).toContainEqual({ url: "https://shop.example/contact", reason: "robots.txt asks us not to read it" });
    expect(asked).not.toContain("https://shop.example/contact");
    expect(asked.every((u) => u.startsWith("https://shop.example/"))).toBe(true);
    const byPath = Object.fromEntries(json.findings.map((f: { path: string; value: unknown }) => [f.path, f.value]));
    expect(byPath.oneLiner).toBe("Handmade soap.");
    expect(byPath["profile.contact"]).toMatchObject({ email: "hi@shop.example" });
    expect(byPath["visual.fonts"]).toEqual([{ family: "Merriweather", role: "heading" }]);
    // only the ownership confirmation is recorded; nothing enters the Brand Kit until a person picks it
    expect(writes().map((o) => `${o.op} ${o.table}`)).toEqual(["upsert brand_onboarding"]);
  });

  it("needs the ownership confirmation", async () => {
    const { read, asked } = setup({});
    expect((await read({})).status).toBe(422);
    expect(asked).toEqual([]);
  });

  it("stops when robots.txt forbids the home page, and when robots.txt can't be checked", async () => {
    const blocked = setup({ "https://shop.example/robots.txt": { body: "User-agent: *\nDisallow: /", type: "text/plain" } });
    expect((await blocked.read()).json.error.message).toMatch(/robots\.txt/);
    expect(blocked.asked).toEqual(["https://shop.example/robots.txt"]);
    const broken = setup({ "https://shop.example/robots.txt": { status: 503 }, "https://shop.example/": { body: home } });
    expect((await broken.read()).status).toBe(422);
    expect(broken.asked).toEqual(["https://shop.example/robots.txt"]);
  });

  it("refuses private addresses and redirects to another site", async () => {
    const internal = setup({});
    expect((await internal.read({ attestOwnership: true, url: "https://internal.example/" })).status).toBe(422);
    expect(internal.asked).toEqual([]);

    const away = setup({ "https://shop.example/": { status: 301, location: "https://elsewhere.example/" }, "https://elsewhere.example/": { body: home } });
    const { status, json } = await away.read();
    expect(status).toBe(422);
    expect(json.error.message).toContain("elsewhere.example");
    expect(away.asked).not.toContain("https://elsewhere.example/");

    const hop = setup({ "https://shop.example/": { status: 302, location: "https://internal.example/" } });
    expect((await hop.read()).status).toBe(422);
    expect(hop.asked).not.toContain("https://internal.example/");
  });

  it("follows the www form of the same site", async () => {
    const { read } = setup({ "https://shop.example/": { status: 301, location: "https://www.shop.example/" }, "https://www.shop.example/": { body: home } });
    expect((await read()).status).toBe(200);
  });

  it("says so when the page isn't a web page", async () => {
    const { read } = setup({ "https://shop.example/": { body: "%PDF", type: "application/pdf" } });
    expect((await read()).json.error.message).toMatch(/not a web page/i);
  });
});
