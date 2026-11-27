import { createPrivateKey, createSign } from "node:crypto";
import { AppError } from "@arcatic/core";

/**
 * Google Analytics Data API v1beta (properties:runReport), signed in as a service account
 * that has been added as a Viewer on the property. Both hosts are fixed: the key file's own
 * token_uri is ignored, so a pasted file can't point the sign-in somewhere else.
 */
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DATA_URL = "https://analyticsdata.googleapis.com/v1beta";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";

export interface ServiceAccountKey { client_email: string; private_key: string; private_key_id?: string }

export function parseServiceAccountKey(json: string): ServiceAccountKey {
  const wrong = () => new AppError("validation_failed", "That isn't a service account key. Paste the whole JSON file downloaded from Google Cloud.");
  let k: Record<string, unknown>;
  try {
    k = JSON.parse(json) as Record<string, unknown>;
    if (k?.type !== "service_account" || typeof k.client_email !== "string" || typeof k.private_key !== "string") throw wrong();
    createPrivateKey(k.private_key);
  } catch {
    throw wrong();
  }
  return { client_email: k.client_email as string, private_key: k.private_key as string, ...(typeof k.private_key_id === "string" && { private_key_id: k.private_key_id }) };
}

export interface GaDay { date: string; sessions: number; totalUsers: number; engagedSessions: number; keyEvents: number; totalRevenue: number; screenPageViews: number }
export interface GaCampaignDay { date: string; campaign: string; sessions: number; keyEvents: number; totalRevenue: number }
type Report = { rows?: Array<{ dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> }>; metadata?: { currencyCode?: string } };

export class GoogleAnalyticsClient {
  private token?: string;
  constructor(private readonly opts: { key: ServiceAccountKey; propertyId: string; fetchImpl?: typeof fetch; timeoutMs?: number; now?: () => Date }) {}

  private async post<T>(url: string, init: { headers: Record<string, string>; body: string }): Promise<T> {
    const res = await (this.opts.fetchImpl ?? fetch)(url, { method: "POST", redirect: "error", ...init, signal: AbortSignal.timeout(this.opts.timeoutMs ?? 60_000) });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(text) as Record<string, unknown>; } catch { /* reported below by status */ }
    if (!res.ok) {
      const err = data.error as { message?: string } | string | undefined;
      const reason = (typeof err === "string" ? (data.error_description as string | undefined) ?? err : err?.message) ?? `HTTP ${res.status}`;
      const retryable = res.status === 429 || res.status >= 500;
      throw new AppError(res.status === 429 ? "rate_limited" : "upstream_error", `Google Analytics: ${reason}`, { retryable, details: { status: res.status } });
    }
    return data as T;
  }

  /** One token per client; a sync takes far less than its hour. */
  private async accessToken(): Promise<string> {
    if (this.token) return this.token;
    const { key } = this.opts;
    const iat = Math.floor((this.opts.now?.() ?? new Date()).getTime() / 1000);
    const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${part({ alg: "RS256", typ: "JWT", ...(key.private_key_id && { kid: key.private_key_id }) })}.${part({ iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 })}`;
    const assertion = `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url")}`;
    const r = await this.post<{ access_token?: string }>(TOKEN_URL, {
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
    });
    if (!r.access_token) throw new AppError("upstream_error", "Google Analytics: sign-in returned no token.");
    return (this.token = r.access_token);
  }

  private async report(from: string, to: string, dimensions: string[], metrics: string[]) {
    const token = await this.accessToken();
    const r = await this.post<Report>(`${DATA_URL}/properties/${encodeURIComponent(this.opts.propertyId)}:runReport`, {
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ dateRanges: [{ startDate: from, endDate: to }], dimensions: dimensions.map((name) => ({ name })), metrics: metrics.map((name) => ({ name })), limit: "100000" }),
    });
    const rows = (r.rows ?? []).map((row) => ({
      dims: (row.dimensionValues ?? []).map((v) => v.value ?? ""),
      values: Object.fromEntries(metrics.map((m, i) => [m, Number(row.metricValues?.[i]?.value ?? 0)])) as Record<string, number>,
    }));
    return { rows, currency: r.metadata?.currencyCode ?? null };
  }

  /** Days in the property's time zone, YYYY-MM-DD. */
  async daily(from: string, to: string): Promise<{ rows: GaDay[]; currency: string | null }> {
    const r = await this.report(from, to, ["date"], ["sessions", "totalUsers", "engagedSessions", "keyEvents", "totalRevenue", "screenPageViews"]);
    return { currency: r.currency, rows: r.rows.map((x) => ({ date: day(x.dims[0]!), ...(x.values as unknown as Omit<GaDay, "date">) })) };
  }

  /** Visits that arrived with a campaign name; Google's "(direct)", "(not set)" and the like are left out. */
  async campaigns(from: string, to: string): Promise<{ rows: GaCampaignDay[] }> {
    const r = await this.report(from, to, ["date", "sessionCampaignName"], ["sessions", "keyEvents", "totalRevenue"]);
    return { rows: r.rows.filter((x) => x.dims[1] && !x.dims[1].startsWith("(")).map((x) => ({ date: day(x.dims[0]!), campaign: x.dims[1]!, ...(x.values as unknown as Omit<GaCampaignDay, "date" | "campaign">) })) };
  }
}

const day = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
