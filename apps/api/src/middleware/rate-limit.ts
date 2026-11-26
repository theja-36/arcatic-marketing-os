import { AppError } from "@arcatic/core";
import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../types.js";

/**
 * Fixed-window request limits, held in this process's memory.
 * Scope: abuse and runaway-client protection for a single API instance. With several instances each
 * has its own counters, so put a shared limiter (reverse proxy / CDN) in front before scaling out.
 */
export interface RateLimits {
  /** all authenticated requests, per user or API key, per minute */
  requests: number;
  /** requests that change something, per user or API key, per minute */
  writes: number;
  /** background-job starts (they spend credits), per workspace, per minute */
  jobStarts: number;
  /** rejected sign-ins/keys per client address per minute before that address is refused */
  authFailures: number;
  /** unauthenticated endpoints (webhooks, staff tooling, push receipts), per address per minute */
  publicRequests: number;
}

export const DEFAULT_LIMITS: RateLimits = { requests: 600, writes: 120, jobStarts: 30, authFailures: 30, publicRequests: 120 };

export function limitsFromEnv(env: NodeJS.ProcessEnv): RateLimits {
  const n = (v: string | undefined, d: number) => (v && Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    requests: n(env.RATE_LIMIT_REQUESTS, DEFAULT_LIMITS.requests), writes: n(env.RATE_LIMIT_WRITES, DEFAULT_LIMITS.writes),
    jobStarts: n(env.RATE_LIMIT_JOB_STARTS, DEFAULT_LIMITS.jobStarts), authFailures: n(env.RATE_LIMIT_AUTH_FAILURES, DEFAULT_LIMITS.authFailures),
    publicRequests: n(env.RATE_LIMIT_PUBLIC, DEFAULT_LIMITS.publicRequests),
  };
}

export class RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now, private readonly windowMs = 60_000) {}

  /** Count one event. Returns how long to wait (seconds) when the limit is already used up, else 0. */
  take(key: string, limit: number): number {
    const e = this.entry(key);
    if (e.count >= limit) return Math.max(1, Math.ceil((e.resetAt - this.now()) / 1000));
    e.count++;
    return 0;
  }
  /** Like take(), but doesn't count: is this key already over the limit? */
  blocked(key: string, limit: number): number {
    const e = this.hits.get(key);
    return e && e.resetAt > this.now() && e.count >= limit ? Math.max(1, Math.ceil((e.resetAt - this.now()) / 1000)) : 0;
  }
  private entry(key: string) {
    const t = this.now();
    let e = this.hits.get(key);
    if (!e || e.resetAt <= t) {
      if (this.hits.size >= 20_000) for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
      if (this.hits.size >= 50_000) this.hits.clear();   // hard memory bound under a flood of distinct keys
      this.hits.set(key, (e = { count: 0, resetAt: t + this.windowMs }));
    }
    return e;
  }
}

export function enforce(c: Context, limiter: RateLimiter, key: string, limit: number): void {
  const wait = limiter.take(key, limit);
  if (!wait) return;
  c.header("retry-after", String(wait));
  throw new AppError("rate_limited", `Too many requests. Try again in ${wait} seconds.`);
}

/**
 * The caller's address. X-Forwarded-For is only believed when TRUST_PROXY_HOPS says how many
 * proxies we run in front (otherwise anyone could pick their own address).
 */
export function clientAddress(c: Context, trustedHops: number): string {
  if (trustedHops > 0) {
    const chain = (c.req.header("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const ip = chain[chain.length - trustedHops];
    if (ip) return ip.slice(0, 64);
  }
  try {
    return getConnInfo(c).remote.address ?? "unknown";
  } catch {
    return "unknown";   // no socket (in-process tests)
  }
}

/** Per principal, after authentication. */
export const principalLimit = (limiter: RateLimiter, limits: RateLimits) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const p = c.get("principal");
    const who = p.kind === "user" ? `u:${p.userId}` : `k:${p.keyId}`;
    enforce(c, limiter, `r:${who}`, limits.requests);
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) enforce(c, limiter, `w:${who}`, limits.writes);
    await next();
  });

export const addressLimit = (limiter: RateLimiter, limits: RateLimits, trustedHops: number) =>
  createMiddleware(async (c, next) => {
    enforce(c, limiter, `p:${clientAddress(c, trustedHops)}`, limits.publicRequests);
    await next();
  });
