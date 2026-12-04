"use client";
import { useEffect, useState } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@arcatic/ui";

/** A video with the browser's own controls; says so when the browser can't play the file. */
export function VideoPlayer({ src, poster, label, className }: { src: string; poster?: string; label: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) {
    return (
      <p className="flex items-start gap-2 rounded-[12px] bg-[var(--surface-2)] p-3 text-[13px] text-[var(--text-muted)]" role="note">
        <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
        <span>This browser can&apos;t play {label}. <a className="font-medium text-[var(--accent-ink)] hover:underline" href={src} target="_blank" rel="noreferrer">Open the file</a></span>
      </p>
    );
  }
  return <video src={src} poster={poster} controls playsInline preload="metadata" aria-label={label} className={cn("w-full bg-black", className)} onError={() => setFailed(true)} />;
}
