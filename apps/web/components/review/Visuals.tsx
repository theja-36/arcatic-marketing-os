"use client";
import type { Scene } from "@arcatic/core";
import { Badge, Card } from "@arcatic/ui";
import { VisualEditor } from "@/components/content/VisualEditor";
import { VideoPlayer } from "@/components/media/VideoPlayer";
import { useSignedUrl } from "@/lib/media";

export type ReviewFile = { id: string; missing?: boolean; kind?: string; status?: string; title?: string | null; alt_text?: string | null; mime_type?: string | null; metadata?: { poster_path?: string } | null };
export type ReviewDesign = { now: Scene | null; before: Scene | null; changes: string[] };

/** The whole file, uncropped: a reviewer must see everything that would go out. */
function Preview({ workspaceId, file }: { workspaceId: string; file: ReviewFile }) {
  const ready = !file.missing && file.status === "ready";
  const image = file.kind === "image" || file.kind === "logo";
  const video = file.kind === "video";
  const src = useSignedUrl(workspaceId, file.id, { enabled: ready && (image || video) });
  const poster = useSignedUrl(workspaceId, file.id, { poster: true, enabled: ready && video && !!file.metadata?.poster_path });
  const name = file.title ?? "Untitled file";
  const note = file.missing ? "This file is no longer available." : !ready ? `This file isn’t ready (${file.status}).` : !image && !video ? `No preview for this kind of file (${file.kind}).` : null;
  return (
    <>
      {note ? <p className="flex min-h-24 items-center justify-center rounded-[10px] bg-[var(--surface-2)] p-3 text-center text-sm text-[var(--text-muted)]">{note}</p>
        : !src ? <div className="skeleton min-h-24 rounded-[10px]" aria-label={`Loading ${name}`} />
        : video ? <VideoPlayer src={src} poster={poster} label={name} className="max-h-80 rounded-[10px]" />
        : <a href={src} target="_blank" rel="noreferrer" aria-label={`Open ${name} full size`} className="block rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"><img className="max-h-80 w-full rounded-[10px] bg-[var(--surface-2)] object-contain" src={src} alt={file.alt_text ?? name} /></a>}
      {!file.missing && <p className="break-words text-[13px] text-[var(--text-muted)]">{name}{image && !file.alt_text ? " · no alt text" : ""}</p>}
    </>
  );
}

export function Files({ workspaceId, now, before, version }: { workspaceId: string; now: ReviewFile[]; before: ReviewFile[] | null; version: number | null }) {
  const had = new Set(before?.map((f) => f.id));
  const removed = before?.filter((f) => !now.some((n) => n.id === f.id)) ?? [];
  const added = before ? now.filter((f) => !had.has(f.id)) : [];
  if (!now.length && !removed.length) return null;
  const grid = (list: ReviewFile[], badge: (f: ReviewFile) => string | null) => (
    <ul className="grid gap-3 sm:grid-cols-2">
      {list.map((f) => (
        <li key={f.id} className="flex min-w-0 flex-col gap-1.5">
          <Preview workspaceId={workspaceId} file={f} />
          {badge(f) && <span><Badge tone={badge(f) === "removed" ? "danger" : "success"}>{badge(f)}</Badge></span>}
        </li>
      ))}
    </ul>
  );
  return (
    <Card className="flex flex-col gap-3">
      <h3 className="font-display text-[17px] font-semibold leading-tight">Files to be published</h3>
      {before && version !== null && !added.length && !removed.length && <p className="text-sm text-[var(--text-muted)]">Same files as version {version}.</p>}
      {now.length ? grid(now, (f) => (before && !had.has(f.id) ? "new" : null)) : <p className="text-sm">This version has no files.</p>}
      {removed.length > 0 && (
        <>
          <h4 className="mt-1 border-t border-[var(--border)] pt-3 text-sm font-medium text-[var(--text-muted)]">No longer included</h4>
          {grid(removed, () => "removed")}
        </>
      )}
    </Card>
  );
}

function Canvas({ label, scene, workspaceId, brandId, width }: { label: string; scene: Scene; workspaceId: string; brandId: string; width: number }) {
  const words = scene.layers.flatMap((l) => (l.type === "text" && l.text ? [l.text] : []));
  return (
    <figure className="flex min-w-0 flex-col gap-1" style={{ flex: `0 1 ${width}px` }}>
      <figcaption className="text-[13px] font-medium text-[var(--text-muted)]">{label}</figcaption>
      <div className="max-w-full overflow-x-auto">
        <VisualEditor scene={scene} workspaceId={workspaceId} brandId={brandId} maxWidth={width} readOnly onChange={() => {}} onExported={() => {}} />
      </div>
      {words.length > 0 && <p className="sr-only">Text on the design: {words.map((w) => w.replace(/\.+$/, "")).join(". ")}</p>}
    </figure>
  );
}

export function Design({ workspaceId, brandId, design, version, baselineVersion }: { workspaceId: string; brandId: string; design: ReviewDesign; version: number; baselineVersion: number | null }) {
  const { now, before, changes } = design;
  const compare = !!before && !!now && changes.length > 0;
  return (
    <Card className="flex flex-col gap-3">
      <h3 className="font-display text-[17px] font-semibold leading-tight">Design</h3>
      {compare ? <ul className="list-disc pl-5 text-sm leading-relaxed marker:text-[var(--text-subtle)]">{changes.map((c, i) => <li key={i} className="break-words">{c}</li>)}</ul>
        : before && now ? <p className="text-sm text-[var(--text-muted)]">The design is the same as in version {baselineVersion}.</p>
        : before ? <p className="text-sm">The design was removed after version {baselineVersion}.</p>
        : baselineVersion !== null ? <p className="text-sm">This design is new since version {baselineVersion}.</p> : null}
      <div className="flex flex-wrap gap-4">
        {compare && <Canvas label={`Before · version ${baselineVersion}`} scene={before} workspaceId={workspaceId} brandId={brandId} width={280} />}
        {now && <Canvas label={`Submitted · version ${version}`} scene={now} workspaceId={workspaceId} brandId={brandId} width={280} />}
      </div>
      {now && !now.exportAssetId && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_11%,var(--surface))] px-3 py-2 text-sm">This design hasn’t been exported, so it has no image to publish yet.</p>}
    </Card>
  );
}
