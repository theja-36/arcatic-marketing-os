/**
 * Where to go after sign-in is remembered in a short-lived cookie instead of a `?next=` query on the redirect URL,
 * so the sign-in link can use the EXACT redirect URL on Supabase's allow-list
 * (`https://<web-host>/auth/callback`) — no wildcard needed. The value is still validated with `safeNext` on use.
 */
export const NEXT_COOKIE = "arcatic_next";
export const NEXT_COOKIE_MAX_AGE = 15 * 60;

export function nextCookieHeader(next: string, secure: boolean): string {
  return `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=${NEXT_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function readNextCookie(cookieHeader: string | null | undefined): string | null {
  for (const part of (cookieHeader ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === NEXT_COOKIE) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
