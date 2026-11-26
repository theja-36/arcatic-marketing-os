"use client";
import Link from "next/link";
import { useState } from "react";
import { CHANNEL_RULES, validateTarget, type PublishChannel } from "@arcatic/core";
import { Button, Card } from "@arcatic/ui";
import type { MediaAsset } from "@/lib/media";
import { canMakeJpeg, makeJpegCopy } from "@/lib/jpeg";
import { MediaPicker } from "@/components/media/MediaPicker";
import { MediaThumb } from "@/components/media/MediaThumb";
import type { AttachedFile } from "./types";

const MAX = 20;
const extension = (f: AttachedFile) => (f.mime_type?.split("/")[1] ?? "").replace("quicktime", "mov");

/** What the publish check would say about these files, so it is known before approval. The publish check stays the authority. */
function mediaIssues(channel: PublishChannel, ids: string[], files: Record<string, AttachedFile>) {
  const media = ids.flatMap((id) => { const f = files[id]; return f ? [{ assetId: id, kind: f.kind as "image" | "video", ext: extension(f), width: f.width, height: f.height }] : []; });
  return media.length ? validateTarget({ channel, text: "-", media, settings: {} }).issues.filter((i) => i.field === "media") : [];
}
const facts = (f: AttachedFile) => [f.kind, f.width && f.height ? `${f.width}×${f.height}` : null, extension(f).toUpperCase()].filter(Boolean).join(" · ");

/** The images and videos a draft is sent with, in order. Changes are saved with the draft. */
export function Attachments({ workspaceId, brandId, channel, ids, files, readOnly, afterDesign, onChange }: {
  workspaceId: string; brandId: string; channel: string | null; ids: string[]; files: Record<string, AttachedFile>;
  readOnly: boolean; afterDesign: boolean; onChange: (ids: string[], added?: MediaAsset[]) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [converting, setConverting] = useState<string>();
  const [error, setError] = useState<string>();
  const locked = !!converting;   // the list must not change under a conversion
  const rule = CHANNEL_RULES[channel as PublishChannel];
  const issues = rule ? mediaIssues(channel as PublishChannel, ids, files) : [];
  const move = (from: number, to: number) => {
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  const convert = async (f: AttachedFile) => {
    setConverting(f.id);
    setError(undefined);
    try {
      const copy = await makeJpegCopy(workspaceId, brandId, f);
      onChange(ids.map((id) => (id === f.id ? copy.id : id)), [copy]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConverting(undefined);
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Images and video</h3>
        {!readOnly && <Button variant="secondary" className="h-8 px-3 text-xs" disabled={locked || ids.length >= MAX} onClick={() => setPicking(true)}>Add from media library</Button>}
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {afterDesign ? "The exported design is sent first, then these files in this order." : "Sent with the post, in this order."}
        {rule && ` ${rule.label}: ${rule.media}`}
      </p>
      {ids.length === 0 ? <p className="text-sm text-[var(--text-muted)]">Nothing attached.</p> : (
        <ol className="flex flex-col gap-2">
          {ids.map((id, i) => {
            const f = files[id];
            const name = f?.title ?? `File ${i + 1}`;
            return (
              <li key={id} className="flex items-start gap-3 rounded-md border border-[var(--border)] p-2">
                {f ? <MediaThumb workspaceId={workspaceId} asset={f as MediaAsset} className="h-16 w-16 shrink-0" /> : <div className="h-16 w-16 shrink-0 rounded-md bg-[var(--surface-2)]" />}
                <div className="min-w-0 flex-1">
                  {f ? (
                    <>
                      <p className="truncate text-sm" title={name}>{name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{facts(f)}</p>
                      {f.kind === "image" && !f.alt_text && <p className="text-xs text-[var(--warning)]">No description (alt text). <Link className="underline" href={`/w/${workspaceId}/media`}>Media library</Link></p>}
                    </>
                  ) : <p className="text-sm text-[var(--danger)]">This file is no longer in the media library. Remove it before publishing.</p>}
                  {!readOnly && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {ids.length > 1 && (
                        <>
                          <Button variant="ghost" className="h-8 w-8 px-0" disabled={locked || i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${name} earlier`}>↑</Button>
                          <Button variant="ghost" className="h-8 w-8 px-0" disabled={locked || i === ids.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${name} later`}>↓</Button>
                        </>
                      )}
                      <Button variant="ghost" className="h-8 px-2 text-xs" disabled={locked} onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={`Remove ${name}`}>Remove</Button>
                      {channel === "instagram" && f && canMakeJpeg(f.mime_type) && (
                        <Button variant="secondary" className="h-8 px-2 text-xs" disabled={locked} onClick={() => void convert(f)} aria-label={`Make a JPEG copy of ${name}`}>{converting === id ? "Converting…" : "Make a JPEG copy"}</Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {error && <p className="text-xs text-[var(--danger)]" role="alert">{error}</p>}
      {!readOnly && channel === "instagram" && ids.some((id) => canMakeJpeg(files[id]?.mime_type)) && <p className="text-xs text-[var(--text-muted)]">A JPEG copy is added to the media library and takes the original&apos;s place here; transparent areas become white. Save the draft to keep it.</p>}
      {issues.map((i) => <p key={i.message} className={i.severity === "error" ? "text-xs text-[var(--danger)]" : "text-xs text-[var(--warning)]"} role="note">{i.message}</p>)}
      {picking && (
        <MediaPicker workspaceId={workspaceId} brandId={brandId} exclude={ids} kinds={["image", "video"]} multiple title="Attach images or video" onClose={() => setPicking(false)}
          onPick={(picked) => { const added = picked.slice(0, MAX - ids.length); onChange([...ids, ...added.map((a) => a.id)], added); setPicking(false); }} />
      )}
    </Card>
  );
}
