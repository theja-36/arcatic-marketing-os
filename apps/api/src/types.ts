import type { RateLimiter, RateLimits } from "./middleware/rate-limit.js";
import type { HostPacer, Permission, Role } from "@arcatic/core";
import type { Db } from "@arcatic/database";
import type { Embedder } from "@arcatic/integrations";
import type { JobStarter } from "@arcatic/jobs";
import type { ProviderFlags } from "./providers.js";

export type Principal =
  | { kind: "user"; userId: string; token: string }
  | { kind: "api_key"; keyId: string; workspaceId: string; role: Role; scopes: string[] };

export interface Membership {
  role: Role;
  brandRestricted: boolean;
}

/** Everything external the API touches, injectable for tests. */
export interface ApiDeps {
  /** One structured line per request (method, route pattern, status, duration). */
  accessLog?: (line: { requestId: string; method: string; route: string; status: number; ms: number }) => void;
  /** Request limits; defaults apply when omitted. */
  rateLimits?: RateLimits;
  /** How many reverse proxies are in front (for the client address). 0 = ignore X-Forwarded-For. */
  trustedProxyHops?: number;
  verifyJwt(token: string): Promise<{ sub: string } | null>;
  resolveApiKey(rawKey: string): Promise<Extract<Principal, { kind: "api_key" }> | null>;
  resolveMembership(workspaceId: string, userId: string): Promise<Membership | null>;
  /** RLS-scoped client for a user token. */
  userDb(token: string): Db;
  /** Service-role client — callers must filter by workspace_id. */
  serviceDb(): Db;
  jobs(): Promise<JobStarter>;
  /** Which external providers are configured; when set, work that needs a missing one is refused up front. */
  providers?: ProviderFlags;
  /** by the provider on an image model; when set, a model whose service is missing is refused */
  imageBackends?: Record<string, boolean>;
  /** DNS lookup for SSRF checks (injectable for tests). */
  resolveHost?(hostname: string): Promise<string[]>;
  /** query embeddings for knowledge search; null → keyword search only */
  embedder?: Embedder | null;
  /** outbound fetch for URL imports (injectable for tests) */
  fetchImpl?: typeof fetch;
  /** spacing between requests to other people's sites; the process-wide one when left out */
  pacer?: HostPacer;
  encryptionKey?: string;
  corsOrigins: string[];
  /** PUBLISH_MODE, shown to people before they schedule; the worker is what enforces it */
  publishMode?: import("@arcatic/core").SendMode;
  /** DATA_PURGE_MODE, shown to an owner who schedules deletion; the worker does the removing */
  purgeMode?: import("@arcatic/core").SendMode;
  /** Postiz backend base URL (POSTIZ_URL); the public API lives under /public/v1 */
  postizUrl?: string;
  /** web app origin, used for redirects back from connect flows (APP_URL) */
  appUrl?: string;
  /** Lago (billing); null → paid plans unavailable */
  lago?: import("@arcatic/integrations").LagoClient | null;
  /** HMAC key of the Lago webhook endpoint (signature algorithm `hmac`) */
  lagoWebhookKey?: string;
  /** payment provider Lago charges through ("cashfree" | "stripe" | …) and its connection code */
  lagoPaymentProvider?: string;
  lagoPaymentProviderCode?: string;
  /** staff tooling (/admin): refunds and adjustments */
  adminToken?: string;
  /** ads-sync sidecar (official Google Ads / Meta SDKs); null when not deployed */
  ads?: import("@arcatic/integrations").AdsSyncClient | null;
  /** Web Push sender (VAPID) and transactional mailer; null → in-app notifications only */
  push?: import("@arcatic/integrations").WebPushSender | null;
  mailer?: import("@arcatic/integrations").Mailer | null;
  /** public URL of this API (for push receipts) and the secret that signs them */
  apiPublicUrl?: string;
  receiptSecret?: string;
}

export type AppEnv = {
  Variables: {
    requestId: string;
    limiter: RateLimiter;
    principal: Principal;
    workspaceId: string;
    role: Role;
    /** the caller only sees brands they were given; such a caller may not hand out access */
    brandRestricted: boolean;
    /** RLS client for users, service client (+ explicit filters) for API keys. */
    db: Db;
  };
};

export type { Permission };
