import { describe, expect, it } from "vitest";
import { NEXT_COOKIE, nextCookieHeader, readNextCookie } from "../lib/next-cookie";
import { safeNext } from "../lib/safe-next";

describe("post-sign-in destination cookie", () => {
  it("round-trips a path with a query", () => {
    const h = nextCookieHeader("/m/abc?tab=inbox&service=1", true);
    expect(h).toContain("SameSite=Lax"); expect(h).toContain("Secure"); expect(h).toContain("Max-Age=900");
    expect(readNextCookie(`other=1; ${h.split(";")[0]}; z=2`)).toBe("/m/abc?tab=inbox&service=1");
  });
  it("is absent or garbled → null", () => {
    expect(readNextCookie(undefined)).toBeNull();
    expect(readNextCookie("a=b")).toBeNull();
    expect(readNextCookie(`${NEXT_COOKIE}=%E0%A4%A`)).toBeNull();
  });
  it("a hostile value in the cookie is still neutralised by safeNext", () => {
    const base = "https://staging.example.com/auth/callback";
    for (const evil of ["https://evil.com", "//evil.com", "/\\evil.com"]) {
      expect(safeNext(readNextCookie(`${NEXT_COOKIE}=${encodeURIComponent(evil)}`), base)).toBe("/");
    }
  });
});
