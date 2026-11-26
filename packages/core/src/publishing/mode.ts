/**
 * Whether this installation may write to outside platforms (posting, ad spend).
 * Anything but the exact word "live" is safe: unset means dry run, a typo stops startup.
 */
export type SendMode = "dry_run" | "live";

export function sendModeFromEnv(value: string | undefined, name: string): SendMode {
  if (value === undefined || value.trim() === "") return "dry_run";
  if (value === "live" || value === "dry_run") return value;
  throw new Error(`${name} must be dry_run or live`);
}
