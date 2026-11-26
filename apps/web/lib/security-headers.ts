/**
 * Response headers for every web page (audit D-07).
 * `script-src` keeps 'unsafe-inline' because Next.js and the theme bootstrap use inline scripts; moving to
 * per-request nonces would force every page to render dynamically. The other directives still stop framing,
 * plugin content, <base> hijacking and requests/scripts to unlisted origins.
 */
export interface HeaderEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_API_URL?: string;
  NEXT_PUBLIC_GOOGLE_CLIENT_ID?: string;
  NEXT_PUBLIC_GOOGLE_API_KEY?: string;
  NODE_ENV?: string;
}

const origin = (url?: string): string | null => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};

export function contentSecurityPolicy(env: HeaderEnv): string {
  const dev = env.NODE_ENV !== "production";
  const supabase = origin(env.NEXT_PUBLIC_SUPABASE_URL);
  const api = origin(env.NEXT_PUBLIC_API_URL);
  const drive = !!env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && !!env.NEXT_PUBLIC_GOOGLE_API_KEY;   // Google Picker only when set up
  const list = (...v: Array<string | false | null>) => v.filter(Boolean).join(" ");
  const directives: Record<string, string> = {
    "default-src": "'self'",
    "base-uri": "'self'",
    "object-src": "'none'",
    "frame-ancestors": "'none'",
    "form-action": "'self'",
    "script-src": list("'self'", "'unsafe-inline'", dev && "'unsafe-eval'", drive && "https://accounts.google.com https://apis.google.com"),
    "style-src": list("'self'", "'unsafe-inline'", drive && "https://accounts.google.com"),
    "img-src": list("'self'", "data:", "blob:", "https:", supabase),   // social avatars come from many https hosts
    "media-src": list("'self'", "blob:", supabase),
    "font-src": "'self' data:",
    "connect-src": list("'self'", api, supabase, supabase && supabase.replace(/^http/, "ws"), dev && "ws:", drive && "https://accounts.google.com https://content.googleapis.com"),
    "frame-src": drive ? "https://docs.google.com https://accounts.google.com https://content.googleapis.com" : "'none'",
    "worker-src": "'self'",
    "manifest-src": "'self'",
  };
  return Object.entries(directives).map(([k, v]) => `${k} ${v}`).join("; ");
}

export function securityHeaders(env: HeaderEnv): Array<{ key: string; value: string }> {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(env) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    ...(env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),   // ignored by browsers over http
  ];
}
