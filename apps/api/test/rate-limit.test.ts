import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { RateLimiter, limitsFromEnv, DEFAULT_LIMITS } from "../src/middleware/rate-limit.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";
const limits = { requests: 5, writes: 2, jobStarts: 1, authFailures: 3, publicRequests: 2 };

function app(over: Partial<ApiDeps> = {}) {
  const verifyJwt = vi.fn(async (t: string) => (t.startsWith("good") ? { sub: t } : null));
  const a = buildApp({
    corsOrigins: [], jobs: async () => { throw new Error("unused"); }, verifyJwt, rateLimits: limits,
    resolveApiKey: async () => null, resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
    userDb: () => fakeDb({ workspaces: [{ id: WS }] }).db, serviceDb: () => fakeDb().db, ...over,
  });
  const call = (path: string, token?: string, init: RequestInit = {}) => a.request(path, { ...init, headers: { ...(token && { authorization: `Bearer ${token}` }), "content-type": "application/json", ...init.headers } });
  return { call, verifyJwt };
}

describe("rate limits (audit D-04)", () => {
  it("limits requests per principal and says when to retry; other principals are unaffected", async () => {
    const { call } = app();
    for (let i = 0; i < 5; i++) expect((await call(`/v1/workspaces/${WS}`, "good-a")).status).toBe(200);
    const res = await call(`/v1/workspaces/${WS}`, "good-a");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await res.json()).error.code).toBe("rate_limited");
    expect((await call(`/v1/workspaces/${WS}`, "good-b")).status).toBe(200);
  });

  it("limits writes more tightly than reads", async () => {
    const { call } = app();
    const write = () => call(`/v1/workspaces/${WS}`, "good-w", { method: "PATCH", body: "{}" });
    await write(); await write();
    expect((await write()).status).toBe(429);
    expect((await call(`/v1/workspaces/${WS}`, "good-w")).status).toBe(200);
  });

  it("stops checking credentials from an address that keeps failing", async () => {
    const { call, verifyJwt } = app();
    for (let i = 0; i < 3; i++) expect((await call(`/v1/workspaces/${WS}`, "nope")).status).toBe(401);
    expect((await call(`/v1/workspaces/${WS}`, "nope")).status).toBe(429);
    expect(verifyJwt).toHaveBeenCalledTimes(3);
  });

  it("limits unauthenticated endpoints, and ignores X-Forwarded-For unless a proxy is trusted", async () => {
    const hit = (call: ReturnType<typeof app>["call"], ip: string) => call("/push/receipt", undefined, { method: "POST", body: "{}", headers: { "x-forwarded-for": ip } });
    const direct = app().call;
    await hit(direct, "1.1.1.1"); await hit(direct, "2.2.2.2");
    expect((await hit(direct, "3.3.3.3")).status).toBe(429);       // spoofed addresses don't help
    const proxied = app({ trustedProxyHops: 1 }).call;
    await hit(proxied, "1.1.1.1"); await hit(proxied, "1.1.1.1");
    expect((await hit(proxied, "1.1.1.1")).status).toBe(429);
    expect((await hit(proxied, "2.2.2.2")).status).not.toBe(429);
  });

  it("refuses oversized bodies and unusable request ids", async () => {
    const { call } = app();
    expect((await call(`/v1/workspaces/${WS}`, "good-big", { method: "PATCH", body: "x".repeat(2 * 1024 * 1024 + 1) })).status).toBe(413);
    const res = await call("/health", undefined, { headers: { "x-request-id": "bad id\twith spaces" } });
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("windows reset, and env values fall back to defaults when invalid", () => {
    let t = 0;
    const l = new RateLimiter(() => t);
    expect(l.take("k", 1)).toBe(0);
    expect(l.take("k", 1)).toBe(60);
    t = 60_001;
    expect(l.take("k", 1)).toBe(0);
    expect(limitsFromEnv({ RATE_LIMIT_WRITES: "-1", RATE_LIMIT_REQUESTS: "50" })).toEqual({ ...DEFAULT_LIMITS, requests: 50 });
  });
});
