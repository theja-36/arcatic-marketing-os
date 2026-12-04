"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CircleX, EyeOff, Image as ImageIcon, ImagePlus, Play, TriangleAlert, Upload as UploadIcon, X } from "lucide-react";
import { CHANNEL_RULES, validateTarget, type PublishChannel } from "@arcatic/core";
import { Button, Card } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useSignedUrl, type MediaAsset } from "@/lib/media";
import { uploadFile } from "@/lib/upload";
import { DRAFT_ACCEPT, notAttachable, untilProcessed } from "@/lib/draft-upload";
import { canMakeJpeg, makeJpegCopy } from "@/lib/jpeg";
import { MediaPicker } from "@/components/media/MediaPicker";
import { MediaThumb } from "@/components/media/MediaThumb";
import { VideoPlayer } from "@/components/media/VideoPlayer";
import type { AttachedFile } from "./types";

const MAX = 20;
/** Said instead of "sent with the post" on a landing page. */
export const PAGE_PICTURES = "Pictures show on the web page, in this order. Videos aren't shown.";
const extension = (f: AttachedFile) => (f.mime_type?.split("/")[1] ?? "").replace("quicktime", "mov");

/** What the publish check would say about these files, so it is known before approval. The publish check stays the authority. */
function mediaIssues(channel: PublishChannel, ids: string[], files: Record<string, AttachedFile>) {
  const media = ids.flatMap((id) => { const f = files[id]; return f ? [{ assetId: id, kind: f.kind as "image" | "video", ext: extension(f), width: f.width, height: f.height }] : []; });
  return media.length ? validateTarget({ channel, text: "-", media, settings: {} }).issues.filter((i) => i.field === "media") : [];
}
const facts = (f: AttachedFile) => [f.kind, f.width && f.height ? `${f.width}×${f.height}` : null, extension(f).toUpperCase()].filter(Boolean).join(" · ");

function AttachedVideo({ workspaceId, file, name }: { workspaceId: string; file: AttachedFile; name: string }) {
  const url = useSignedUrl(workspaceId, file.id);
  const poster = useSignedUrl(workspaceId, file.id, { poster: true, enabled: !!file.metadata?.poster_path });
  return url ? <VideoPlayer src={url} poster={poster} label={name} className="max-h-72 rounded-[10px]" /> : <div className="skeleton h-40 w-full rounded-[10px]" />;
}

type Upload = { key: string; name: string; note: string; failed?: boolean };

/** The images and videos a draft is sent with, in order. Changes are saved with the draft. */
export function Attachments({ workspaceId, brandId, channel, ids, files, readOnly, afterDesign, intro, onChange, onUploaded }: {
  workspaceId: string; brandId: string; channel: string | null; ids: string[]; files: Record<string, AttachedFile>;
  readOnly: boolean; afterDesign: boolean; intro?: string; onChange: (ids: string[], added?: MediaAsset[]) => void;
  /** adds to whatever is attached by then: the list may have changed while a file was on its way */
  onUploaded: (asset: MediaAsset) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [converting, setConverting] = useState<string>();
  const [error, setError] = useState<string>();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [playing, setPlaying] = useState<string>();
  const chooser = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const blocked = useRef(readOnly);
  blocked.current = readOnly;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const locked = !!converting;   // the list must not change under a conversion
  const onTheWay = uploads.filter((u) => !u.failed).length;
  const room = Math.max(0, MAX - ids.length - onTheWay);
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

  const note = (key: string, patch: Partial<Upload> | null) => setUploads((list) => (patch ? list.map((u) => (u.key === key ? { ...u, ...patch } : u)) : list.filter((u) => u.key !== key)));
  /** Each file goes to the media library; it joins this draft once it can be sent. */
  const upload = async (chosen: File[]) => {
    const taking = chosen.slice(0, room).map((file) => ({ file, key: crypto.randomUUID() }));
    setError(chosen.length > taking.length ? `A draft takes ${MAX} files; ${chosen.length - taking.length} not uploaded.` : undefined);
    setUploads((list) => [...list, ...taking.map(({ file, key }) => ({ key, name: file.name, note: "Uploading…" }))]);
    for (const { file, key } of taking) {
      try {
        let asset = (await uploadFile(workspaceId, file, brandId)) as unknown as MediaAsset;
        if (asset.status === "processing") note(key, { note: "Processing…" });
        asset = await untilProcessed(asset, async () => (await api<{ data: MediaAsset[] }>(`/workspaces/${workspaceId}/media?brandId=${brandId}&kind=${asset.kind}&limit=60`)).data.find((a) => a.id === asset.id), { wanted: () => mounted.current });
        if (!mounted.current) return;
        const why = notAttachable(asset) ?? (blocked.current ? "This draft can't be changed now. The file is in the media library." : null);
        if (why) note(key, { note: why, failed: true });
        else {
          onUploaded(asset);
          note(key, null);
        }
      } catch (e) {
        note(key, { note: (e as Error).message, failed: true });
      }
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-[17px] font-medium leading-tight">Images and video</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">
            {intro ?? (afterDesign ? "The exported design is sent first, then these files in this order." : "Sent with the post, in this order.")}
            {rule && ` ${rule.label}: ${rule.media}`}
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" disabled={locked || !room} onClick={() => chooser.current?.click()}><UploadIcon size={15} aria-hidden />Upload</Button>
            <Button variant="secondary" size="sm" disabled={locked || !room} onClick={() => setPicking(true)}><ImagePlus size={15} aria-hidden />Add from media library</Button>
            <input ref={chooser} type="file" hidden multiple accept={DRAFT_ACCEPT} aria-label="Upload images or video"
              onChange={(e) => { const chosen = [...(e.target.files ?? [])]; e.target.value = ""; if (chosen.length) void upload(chosen); }} />
          </div>
        )}
      </div>
      {ids.length === 0 ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-dashed border-[var(--border-strong)] px-4 py-5 text-[var(--text-muted)]">
          <ImageIcon size={20} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
          <p className="text-sm">Nothing attached.</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-2">
          {ids.map((id, i) => {
            const f = files[id];
            const name = f?.title ?? `File ${i + 1}`;
            return (
              <li key={id} className="flex items-start gap-3 rounded-[12px] bg-[var(--bg)] p-2.5 shadow-[inset_0_0_0_1px_var(--border)]">
                <span className="relative shrink-0">
                  {f ? <MediaThumb workspaceId={workspaceId} asset={f as MediaAsset} className="h-16 w-16 rounded-[10px]" /> : <div className="h-16 w-16 rounded-[10px] bg-[var(--surface-2)]" />}
                  {ids.length > 1 && <span aria-hidden className="tabular absolute -left-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--surface)] px-1 text-xs font-medium text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)]">{i + 1}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  {f ? (
                    <>
                      <p className="truncate text-sm font-medium" title={name}>{name}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-subtle)]">{facts(f)}</p>
                      {f.kind === "image" && !f.alt_text && <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--warning)]"><TriangleAlert size={13} aria-hidden className="shrink-0" /><span>No description (alt text). <Link className="font-medium underline underline-offset-2" href={`/w/${workspaceId}/media`}>Media library</Link></span></p>}
                    </>
                  ) : <p className="text-sm text-[var(--danger)]">This file is no longer in the media library. Remove it before publishing.</p>}
                  {f?.kind === "video" && (
                    <div className="mt-1.5 flex flex-col items-start gap-1.5">
                      <Button variant="soft" size="sm" aria-expanded={playing === id} onClick={() => setPlaying(playing === id ? undefined : id)} aria-label={`${playing === id ? "Hide" : "Play"} ${name}`}>{playing === id ? <><EyeOff size={14} aria-hidden />Hide video</> : <><Play size={14} aria-hidden />Play</>}</Button>
                      {playing === id && <AttachedVideo workspaceId={workspaceId} file={f} name={name} />}
                    </div>
                  )}
                  {!readOnly && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {ids.length > 1 && (
                        <>
                          <Button variant="ghost" size="sm" className="w-8 px-0!" disabled={locked || i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${name} earlier`}><ArrowUp size={15} aria-hidden /></Button>
                          <Button variant="ghost" size="sm" className="w-8 px-0!" disabled={locked || i === ids.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${name} later`}><ArrowDown size={15} aria-hidden /></Button>
                        </>
                      )}
                      <Button variant="ghost" size="sm" className="px-2!" disabled={locked} onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={`Remove ${name}`}><X size={14} aria-hidden />Remove</Button>
                      {channel === "instagram" && f && canMakeJpeg(f.mime_type) && (
                        <Button variant="secondary" size="sm" className="px-2.5!" disabled={locked} onClick={() => void convert(f)} aria-label={`Make a JPEG copy of ${name}`}>{converting === id ? "Converting…" : "Make a JPEG copy"}</Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {uploads.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-[13px]" aria-label="Uploads" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.key} className={u.failed ? "flex items-start gap-2 rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-3 py-2" : "flex items-start gap-2 rounded-[10px] bg-[var(--surface-2)] px-3 py-2"}>
              <span className={u.failed ? "min-w-0 flex-1 text-[var(--danger)]" : "min-w-0 flex-1 text-[var(--text-muted)]"}><span className="break-all font-medium">{u.name}</span>: {u.note}</span>
              {u.failed && <Button variant="ghost" size="sm" className="px-2!" onClick={() => note(u.key, null)} aria-label={`Dismiss ${u.name}`}>Dismiss</Button>}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-[13px] text-[var(--danger)]" role="alert">{error}</p>}
      {!readOnly && channel === "instagram" && ids.some((id) => canMakeJpeg(files[id]?.mime_type)) && <p className="text-[13px] leading-relaxed text-[var(--text-subtle)]">A JPEG copy is added to the media library and takes the original&apos;s place here; transparent areas become white. Save the draft to keep it.</p>}
      {issues.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {issues.map((i) => <p key={i.message} className={i.severity === "error" ? "flex gap-2 text-[13px] text-[var(--danger)]" : "flex gap-2 text-[13px] text-[var(--warning)]"} role="note">{i.severity === "error" ? <CircleX size={15} aria-hidden className="mt-0.5 shrink-0" /> : <TriangleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />}<span>{i.message}</span></p>)}
        </div>
      )}
      {picking && (
        <MediaPicker workspaceId={workspaceId} brandId={brandId} exclude={ids} kinds={["image", "video"]} multiple title="Attach images or video" onClose={() => setPicking(false)}
          onPick={(picked) => { const added = picked.slice(0, MAX - ids.length); onChange([...ids, ...added.map((a) => a.id)], added); setPicking(false); }} />
      )}
    </Card>
  );
}
