import type { MediaAsset } from "./media";

/** What a draft can be sent with. */
export const DRAFT_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime,video/webm";

/**
 * A video is checked by a background job before it can be attached. Asks until it is ready or refused,
 * and gives back what it last saw: "processing" still means it hasn't finished.
 */
export async function untilProcessed(first: MediaAsset, load: () => Promise<MediaAsset | undefined>, opts: { tries?: number; waitMs?: number; wanted?: () => boolean } = {}): Promise<MediaAsset> {
  const { tries = 45, waitMs = 2000, wanted = () => true } = opts;
  let asset = first;
  for (let i = 0; i < tries && asset.status === "processing" && wanted(); i++) {
    await new Promise((r) => setTimeout(r, waitMs));
    // a failed check is not an answer about the file: ask again
    asset = (await load().catch(() => undefined)) ?? asset;
  }
  return asset;
}

/** Why an uploaded file can't be attached (yet), or null when it can. */
export function notAttachable(asset: Pick<MediaAsset, "kind" | "status" | "metadata">): string | null {
  if (asset.kind !== "image" && asset.kind !== "video") return "Only images and video can be attached.";
  if (asset.status === "ready") return null;
  if (asset.status === "failed") return (asset.metadata as { error?: string } | null)?.error ?? "This file couldn't be processed.";
  return "Still being processed. It's in the media library: attach it from there when it's ready.";
}
