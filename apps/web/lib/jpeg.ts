"use client";
import { api } from "./api";
import { signedUrl, type MediaAsset } from "./media";
import { uploadFile } from "./upload";

/**
 * Instagram takes JPEG only. A still PNG or WebP is drawn onto white in the browser and uploaded as a new
 * library file, so the person and the reviewer see exactly what will be posted. The original is not changed.
 */
export const canMakeJpeg = (mime: string | null | undefined) => mime === "image/png" || mime === "image/webp";

/** Animated PNG and WebP would silently lose every frame but the first. */
export function isAnimated(bytes: Uint8Array): boolean {
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) === "RIFF" && tag(8) === "WEBP") return tag(12) === "VP8X" && ((bytes[20] ?? 0) & 0x02) !== 0;
  if (tag(1) !== "PNG\r") return false;
  // PNG chunks: length, type, data, checksum. An animation control chunk comes before the first image data.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8; at + 8 <= bytes.length; at += 12 + view.getUint32(at)) {
    if (tag(at + 4) === "acTL") return true;
    if (tag(at + 4) === "IDAT") return false;
  }
  return false;
}

async function draw(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";   // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("This image is too large to convert in the browser."))), "image/jpeg", 0.92));
}

export async function makeJpegCopy(workspaceId: string, brandId: string, source: { id: string; title: string | null; alt_text: string | null }): Promise<MediaAsset> {
  const res = await fetch(await signedUrl(workspaceId, source.id));
  if (!res.ok) throw new Error("The image couldn't be read from the library.");
  const blob = await res.blob();
  if (isAnimated(new Uint8Array(await blob.arrayBuffer()))) throw new Error("This image is animated; a JPEG can't hold that.");
  const name = (source.title ?? "image").replace(/\.(png|webp)$/i, "").slice(0, 180);
  const asset = await uploadFile(workspaceId, new File([await draw(blob)], `${name}.jpg`, { type: "image/jpeg" }), brandId);
  // carry the description over; the copy is still usable if this isn't allowed for the person
  return api<MediaAsset>(`/workspaces/${workspaceId}/media/${asset.id}`, { method: "PATCH", body: JSON.stringify({ title: `${name} (JPEG)`, ...(source.alt_text && { altText: source.alt_text }) }) })
    .catch(() => asset as unknown as MediaAsset);
}
