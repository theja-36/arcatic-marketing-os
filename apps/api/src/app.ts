import { randomUUID } from "node:crypto";
import { AppError, isAppError } from "@arcatic/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { authenticate } from "./middleware/auth.js";
import { DEFAULT_LIMITS, RateLimiter, addressLimit, clientAddress, enforce, principalLimit } from "./middleware/rate-limit.js";
import { accountRoutes } from "./routes/account.js";
import { workspaceRoutes } from "./routes/workspace.js";
import { adminRoutes, webhookRoutes } from "./routes/billing.js";
import { deskRoutes } from "./routes/desk.js";
import { publicPageRoutes } from "./routes/pages.js";
import { meRoutes } from "./routes/mobile.js";
import { pushRoutes } from "./routes/push.js";
import type { ApiDeps, AppEnv } from "./types.js";

export function buildApp(deps: ApiDeps) {
  const app = new Hono<AppEnv>();
  const limits = deps.rateLimits ?? DEFAULT_LIMITS;
  const limiter = new RateLimiter();
  const hops = deps.trustedProxyHops ?? 0;

  app.use(async (c, next) => {
    const given = c.req.header("x-request-id");
    const id = given && /^[A-Za-z0-9._-]{1,100}$/.test(given) ? given : randomUUID();   // it ends up in logs
    c.set("requestId", id);
    c.set("limiter", limiter);
    c.header("x-request-id", id);
    const started = Date.now();
    await next();
    // the matched pattern, never the raw path or query string: those can carry ids and tokens
    if (deps.accessLog && !c.req.path.startsWith("/health")) deps.accessLog({ requestId: id, method: c.req.method, route: c.res.status === 404 ? "(unmatched)" : c.req.routePath, status: c.res.status, ms: Date.now() - started });
  });
  app.use(secureHeaders());
  // JSON only: files go straight to Storage with signed URLs. The largest legitimate body (a pasted knowledge text) is well under this.
  app.use(bodyLimit({ maxSize: 2 * 1024 * 1024, onError: (c) => c.json(new AppError("validation_failed", "Request body is too large.").toJSON(c.get("requestId") as string), 413) }));
  app.use("/v1/*", cors({ origin: deps.corsOrigins, allowHeaders: ["authorization", "content-type", "idempotency-key", "x-request-id"], exposeHeaders: ["content-disposition", "retry-after", "x-request-id"], credentials: false }));

  app.onError((err, c) => {
    const requestId = c.get("requestId");
    if (isAppError(err)) {
      if (err.status >= 500) console.error(JSON.stringify({ level: "error", requestId, code: err.code, msg: err.message, cause: String(err.cause ?? "") }));
      return c.json(err.toJSON(requestId), err.status as 400);
    }
    console.error(JSON.stringify({ level: "error", requestId, msg: err.message, stack: err.stack }));
    return c.json(new AppError("internal", "Something went wrong.").toJSON(requestId), 500);
  });
  app.notFound((c) => c.json(new AppError("not_found", "Route not found.").toJSON(c.get("requestId")), 404));

  app.get("/health", (c) => c.json({ ok: true }));
  app.get("/health/ready", async (c) => {
    const db = await deps.serviceDb().from("plans").select("key").limit(1);
    let temporal = true;
    try {
      await deps.jobs();
    } catch {
      temporal = false;
    }
    const ready = !db.error && temporal;
    return c.json({ db: !db.error, temporal }, ready ? 200 : 503);
  });

  // unauthenticated by user tokens: signed webhooks and staff tooling
  for (const path of ["/webhooks/*", "/admin/*", "/push/*"]) app.use(path, addressLimit(limiter, limits, hops));
  app.route("/webhooks", webhookRoutes(deps));
  app.route("/admin", adminRoutes(deps));
  app.route("/push", pushRoutes(deps));

  // published landing pages, for visitors. One view loads the page and its pictures, so the allowance is wider
  app.use("/p/*", async (c, next) => {
    enforce(c, limiter, `lp:${clientAddress(c, hops)}`, limits.publicRequests * 5);
    await next();
  });
  app.route("/p", publicPageRoutes(deps));

  const v1 = new Hono<AppEnv>();
  // an address that keeps presenting bad credentials is refused before they are even checked
  v1.use(async (c, next) => {
    const key = `a:${clientAddress(c, hops)}`;
    const wait = limiter.blocked(key, limits.authFailures);
    if (wait) {
      c.header("retry-after", String(wait));
      throw new AppError("rate_limited", `Too many failed sign-ins. Try again in ${wait} seconds.`);
    }
    await next();
    if (c.res.status === 401) limiter.take(key, limits.authFailures);
  });
  v1.use(authenticate(deps));
  v1.use(principalLimit(limiter, limits));
  v1.route("/", accountRoutes(deps));
  v1.route("/me", meRoutes(deps));
  v1.route("/desk", deskRoutes(deps));
  v1.route("/workspaces", workspaceRoutes(deps));
  app.route("/v1", v1);

  return app;
}
