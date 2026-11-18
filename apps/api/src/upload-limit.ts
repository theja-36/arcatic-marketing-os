import { AppError, uploadLimitMessage, uploadMaxBytes } from "@arcatic/core";

/** Refuse an upload that is larger than this environment allows (UPLOAD_MAX_MB; Free-plan staging: 50). */
export function assertUploadSize(bytes: number, env: NodeJS.ProcessEnv = process.env): void {
  const max = uploadMaxBytes(env.UPLOAD_MAX_MB);
  if (bytes > max) throw new AppError("validation_failed", uploadLimitMessage(max));
}
