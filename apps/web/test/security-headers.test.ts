import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../lib/security-headers";

const env = { NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co/", NEXT_PUBLIC_API_URL: "https://api.example.test", NODE_ENV: "production" };
const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `))?.slice(name.length + 1) ?? "";

describe("security headers (audit D-07)", () => {
  it("allows only our API and Supabase (https + wss), forbids framing and plugins", () => {
    const csp = contentSecurityPolicy(env);
    expect(directive(csp, "connect-src")).toBe("'self' https://api.example.test https://abc.supabase.co wss://abc.supabase.co");
    expect(directive(csp, "frame-ancestors")).toBe("'none'");
    expect(directive(csp, "object-src")).toBe("'none'");
    expect(directive(csp, "script-src")).not.toContain("unsafe-eval");
    expect(csp).not.toContain("google");
  });

  it("uses ws for a local http Supabase and allows eval only in development", () => {
    const csp = contentSecurityPolicy({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NODE_ENV: "development" });
    expect(directive(csp, "connect-src")).toContain("ws://127.0.0.1:54321");
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
  });

  it("opens the Google Picker origins only when it is configured", () => {
    const csp = contentSecurityPolicy({ ...env, NEXT_PUBLIC_GOOGLE_CLIENT_ID: "id", NEXT_PUBLIC_GOOGLE_API_KEY: "key" });
    expect(directive(csp, "script-src")).toContain("https://apis.google.com");
    expect(directive(csp, "frame-src")).toContain("https://docs.google.com");
  });

  it("sends HSTS in production only", () => {
    const has = (e: typeof env) => securityHeaders(e).some((h) => h.key === "Strict-Transport-Security");
    expect(has(env)).toBe(true);
    expect(has({ ...env, NODE_ENV: "development" })).toBe(false);
  });
});
