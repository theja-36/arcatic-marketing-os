"use client";
import { useEffect, useState } from "react";
import { cn } from "@arcatic/ui";

/** A video with the browser's own controls; says so when the browser can't play the file. */
export function VideoPlayer({ src, poster, label, className }: { src: string; poster?: string; label: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <p className="p-3 text-xs text-[var(--text-muted)]" role="note">This browser can&apos;t play {label}. <a className="underline" href={src} target="_blank" rel="noreferrer">Open the file</a></p>;
  return <video src={src} poster={poster} controls playsInline preload="metadata" aria-label={label} className={cn("w-full bg-black", className)} onError={() => setFailed(true)} />;
}
