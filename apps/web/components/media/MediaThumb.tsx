"use client";
import { CircleAlert, FileText, Film, Hourglass, Image as ImageIcon, Music } from "lucide-react";
import { cn } from "@arcatic/ui";
import { formatDuration, useSignedUrl, type MediaAsset } from "@/lib/media";

const KIND_ICON: Record<string, typeof ImageIcon> = { image: ImageIcon, video: Film, audio: Music };

/** Image → the image; video → its poster frame; audio/other → a labelled tile. */
export function MediaThumb({ workspaceId, asset, className }: { workspaceId: string; asset: MediaAsset; className?: string }) {
  const ready = asset.status === "ready";
  const isImage = asset.kind === "image";
  const hasPoster = asset.kind === "video" && !!asset.metadata?.poster_path;
  const src = useSignedUrl(workspaceId, asset.id, { poster: hasPoster, enabled: ready && (isImage || hasPoster) });
  const failed = asset.status === "failed";
  const Icon = ready ? KIND_ICON[asset.kind] ?? FileText : failed ? CircleAlert : Hourglass;
  return (
    <div className={cn("relative overflow-hidden rounded-[12px] bg-[var(--surface-2)]", className ?? "h-36 w-full")}>
      {src ? <img src={src} alt={asset.alt_text ?? asset.title ?? ""} className="h-full w-full object-cover" loading="lazy" />
        : (
          <div className={cn("flex h-full w-full flex-col items-center justify-center gap-1.5 text-[13px] capitalize", failed ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>
            <Icon size={22} strokeWidth={1.6} aria-hidden />
            {ready ? asset.kind : asset.status}
          </div>
        )}
      {asset.duration_ms ? <span className="tabular absolute bottom-1.5 right-1.5 rounded-[6px] bg-black/70 px-1.5 text-xs leading-5 text-white">{formatDuration(asset.duration_ms)}</span> : null}
    </div>
  );
}
