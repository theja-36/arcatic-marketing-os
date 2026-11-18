/**
 * Upload size ceiling. The platform default is 500 MB; an environment can lower it (never raise it above the
 * schema ceilings) with UPLOAD_MAX_MB on the API and NEXT_PUBLIC_UPLOAD_MAX_MB in the web build. Hosted staging on
 * Supabase's Free plan must use 50: Storage refuses anything larger there, so the API and the UI refuse it first,
 * with a clear message, instead of failing half-way through an upload.
 */
export const DEFAULT_UPLOAD_MAX_MB = 500;

export function uploadMaxBytes(raw?: string | number | null): number {
  const mb = typeof raw === "number" ? raw : raw ? Number(raw) : NaN;
  const ok = Number.isFinite(mb) && mb >= 1 && mb <= DEFAULT_UPLOAD_MAX_MB;
  return Math.floor(ok ? mb : DEFAULT_UPLOAD_MAX_MB) * 1024 * 1024;
}

export const uploadLimitMessage = (maxBytes: number) =>
  `Files larger than ${Math.round(maxBytes / 1048576)} MB aren't supported in this environment. Choose a smaller file.`;
