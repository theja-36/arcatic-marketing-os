import { uploadLimitMessage, uploadMaxBytes } from "@arcatic/core";

/**
 * The browser-side upload ceiling. NEXT_PUBLIC_UPLOAD_MAX_MB is baked into the bundle at build time (it must equal
 * the API's UPLOAD_MAX_MB; hosted staging on Supabase Free: 50). The API enforces it as well — this check only spares
 * people from waiting for a large upload that the server would refuse.
 */
export const UPLOAD_MAX_BYTES = uploadMaxBytes(process.env.NEXT_PUBLIC_UPLOAD_MAX_MB);
export const UPLOAD_MAX_MB = Math.round(UPLOAD_MAX_BYTES / 1048576);

/** Throws a plain-language error when the file is too large for this environment. */
export function assertFileFits(file: { size: number }, max = UPLOAD_MAX_BYTES): void {
  if (file.size > max) throw new Error(uploadLimitMessage(max));
}
