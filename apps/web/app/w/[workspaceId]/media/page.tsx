"use client";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { Check, CircleX, CloudUpload, ExternalLink, Folder, FolderOpen, FolderPlus, Hourglass, Images, Link2, Pencil, Replace, Search, Trash2, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Segmented, Select, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { driveConfigured, pickDriveFiles } from "@/lib/google-drive";
import { formatDuration, replaceFile, useSignedUrl, type Collection, type MediaAsset } from "@/lib/media";
import { formatBytes, uploadFile } from "@/lib/upload";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { confirmAction } from "@/components/shell/Confirm";
import { MediaThumb } from "@/components/media/MediaThumb";

const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,video/*,audio/*";
const SOURCE_LABEL: Record<string, string> = { url_import: "from URL", drive: "from Drive", render: "rendered", ai: "AI", upload: "" };
const KINDS = [{ value: "", label: "All kinds" }, { value: "image", label: "Images" }, { value: "video", label: "Video" }, { value: "audio", label: "Audio" }, { value: "document", label: "Documents" }];

function Preview({ workspaceId, asset, folders, onChanged, onClose }: { workspaceId: string; asset: MediaAsset; folders: Collection[]; onChanged: (msg: string) => void; onClose: () => void }) {
  const url = useSignedUrl(workspaceId, asset.id, { enabled: asset.status === "ready" });
  const [title, setTitle] = useState(asset.title ?? "");
  const [alt, setAlt] = useState(asset.alt_text ?? "");
  const [tags, setTags] = useState(asset.tags.join(", "));
  const [err, setErr] = useState("");
  const replaceRef = useRef<HTMLInputElement>(null);
  const base = `/workspaces/${workspaceId}/media/${asset.id}`;
  async function act(fn: () => Promise<unknown>, ok: string) {
    setErr("");
    try { await fn(); onChanged(ok); } catch (e) { setErr((e as Error).message); }
  }
  const frame = "max-h-80 w-full rounded-[12px]";
  return (
    <Card className="pop flex flex-col gap-4 p-5 lg:sticky lg:top-24">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 truncate font-display text-[17px] font-medium leading-snug">{asset.title}</h2>
        <Button variant="ghost" size="sm" className="-mr-2 -mt-1 w-8 px-0" onClick={onClose} aria-label="Close preview"><X size={16} aria-hidden /></Button>
      </div>
      {asset.status !== "ready" ? (
        <p className={cn("flex items-center gap-2 rounded-[12px] bg-[var(--surface-2)] p-4 text-sm", asset.status === "failed" ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>
          {asset.status === "failed" ? <CircleX size={16} aria-hidden /> : <Hourglass size={16} aria-hidden />}{asset.status === "failed" ? "This file couldn't be processed." : "Processing…"}
        </p>
      ) : !url && asset.kind !== "document" ? <Skeleton className="h-48 rounded-[12px]" />
        : asset.kind === "image" ? url && <img src={url} alt={asset.alt_text ?? ""} className={cn(frame, "bg-[var(--surface-2)] object-contain")} />
        : asset.kind === "video" ? url && <video src={url} controls preload="metadata" className={cn(frame, "bg-black")} />
        : asset.kind === "audio" ? url && <audio src={url} controls className="w-full" />
        : <p className="rounded-[12px] bg-[var(--surface-2)] p-4 text-sm text-[var(--text-muted)]">No preview for this file type.</p>}
      <div className="tabular flex flex-wrap gap-1.5">
        {asset.width && <Badge>{asset.width}×{asset.height}</Badge>}
        {asset.duration_ms ? <Badge>{formatDuration(asset.duration_ms)}</Badge> : null}
        {asset.bytes ? <Badge>{formatBytes(asset.bytes)}</Badge> : null}
        {asset.kind === "video" && asset.status === "ready" && <Badge>{asset.metadata?.hasAudio ? "has sound" : "no sound"}</Badge>}
      </div>
      <form className="flex flex-col gap-3 border-t border-[var(--border)] pt-4" onSubmit={(e) => { e.preventDefault(); void act(() => api(base, { method: "PATCH", body: JSON.stringify({ title, altText: alt || null, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }) }), "Saved."); }}>
        <Field label="Name" htmlFor="media-name"><Input id="media-name" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} /></Field>
        {asset.kind === "image" && <Field label="Description (alt text)" htmlFor="media-alt" hint="What the picture shows, for people who can't see it."><Input id="media-alt" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={500} /></Field>}
        <Field label="Tags" htmlFor="media-tags"><Input id="media-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="logo, diwali, product" /></Field>
        <Field label="Folder" htmlFor="media-folder">
          <Select id="media-folder" value={asset.collection_id ?? ""}
            onChange={(e) => void act(() => api(base, { method: "PATCH", body: JSON.stringify({ collectionId: e.target.value || null }) }), "Moved.")}>
            <option value="">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary">Save details</Button>
          {url && <a href={url} target="_blank" rel="noreferrer" className={buttonClass("ghost")}><ExternalLink size={15} aria-hidden />Open</a>}
          {["image", "video", "audio"].includes(asset.kind) && asset.status === "ready" && <Button type="button" variant="ghost" onClick={() => replaceRef.current?.click()}><Replace size={15} aria-hidden />Replace file</Button>}
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <Button type="button" variant="danger" size="sm" onClick={() => { void (async () => {
            if (await confirmAction({ title: "Delete this file?", body: "Videos and posts that use it will lose it.", confirm: "Delete", tone: "danger" })) void act(() => api(base, { method: "DELETE" }).then(onClose), "Deleted.");
          })(); }}><Trash2 size={14} aria-hidden />Delete</Button>
        </div>
        <input ref={replaceRef} type="file" hidden accept={asset.kind === "image" ? "image/png,image/jpeg,image/gif,image/webp" : `${asset.kind}/*`}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void act(() => replaceFile(workspaceId, asset.id, f), "File replaced; everything that uses it now shows the new version."); }} />
      </form>
      {err && <p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{err}</p>}
    </Card>
  );
}

export default function MediaLibrary() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string>("");   // "" all, "none", or id
  const term = q.trim();
  const params = new URLSearchParams({ limit: "60", ...(kind && { kind }), ...(term.startsWith("#") ? term.length > 1 && { tag: term.slice(1) } : term && { q: term }), ...(folder && { collectionId: folder }) });
  const list = useApi<{ data: MediaAsset[] }>(`/workspaces/${workspaceId}/media?${params}`);
  const cols = useApi<{ data: Collection[] }>(`/workspaces/${workspaceId}/media/collections`);
  const folders = cols.data?.data ?? [];
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string>();
  const [renaming, setRenaming] = useState<string>();
  const uploadRef = useRef<HTMLInputElement>(null);
  const current = folders.find((f) => f.id === folder);
  const openAsset = list.data?.data.find((a) => a.id === open);
  const assets = list.data?.data ?? [];

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(undefined);
    try {
      await fn();
      setMsg({ text: ok });
      await Promise.all([list.reload(), cols.reload()]);
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const inFolder = current ? current.id : undefined;
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function importDrive() {
    const { token, files } = await pickDriveFiles({ mimeTypes: "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/x-wav,audio/aac" });
    if (!files.length) return;
    const r = await api<{ data: Array<{ error?: { message: string } }> }>(`/workspaces/${workspaceId}/media/import-drive`, {
      method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ accessToken: token, files, collectionId: inFolder }),
    });
    const failed = r.data.filter((x) => x.error).length;
    if (failed) throw new Error(`${files.length - failed} importing; ${failed} couldn't start.`);
  }

  return (
    <div>
      <PageHeader title="Media library" art={<Spot name="photos" />}
        description="Logos, product photos, videos, music and voice-overs, kept in one place for every post and video." />

      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* the whole box is the file input, so a click opens the chooser and files can be dropped on it */}
          <label className={cn("group relative flex min-h-[132px] cursor-pointer items-center gap-4 rounded-[16px] border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-5 transition-colors duration-[var(--dur)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] focus-within:border-[var(--accent)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--accent)_22%,transparent)] lg:col-span-7", busy && "pointer-events-none opacity-60")}>
            <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent-ink)] transition-colors duration-[var(--dur)] group-hover:bg-[var(--surface)]"><CloudUpload size={22} /></span>
            <span className="min-w-0">
              <span className="block font-display text-[17px] font-medium leading-snug">Upload images, video or audio{current ? ` to “${current.name}”` : ""}</span>
              <span className="mt-1 block text-[13px] text-[var(--text-muted)]">Click to choose files, or drop them here. PNG, JPEG, GIF, WebP, any video or audio.</span>
            </span>
            <input ref={uploadRef} type="file" multiple accept={ACCEPT} disabled={busy} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void run(async () => { for (const f of files) await uploadFile(workspaceId, f, undefined, inFolder); }, `${files.length} file(s) uploaded. Videos and audio take a moment to process.`); }} />
          </label>

          <Card className="flex flex-col justify-center gap-3 p-5 lg:col-span-5">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(`/workspaces/${workspaceId}/media/import-url`, { method: "POST", body: JSON.stringify({ url }) }).then(() => setUrl("")), "Image imported."); }}>
              <div className="relative min-w-0 flex-1">
                <Link2 size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
                <Input type="url" required placeholder="https://… image URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Image URL" className="pl-9" />
              </div>
              <Button type="submit" variant="secondary" disabled={busy}>Import</Button>
            </form>
            {driveConfigured && <Button variant="secondary" disabled={busy} onClick={() => void run(importDrive, "Importing from Google Drive…")}><Images size={16} aria-hidden />Google Drive</Button>}
            <p className="text-[13px] text-[var(--text-subtle)]">Bring a picture in from a web address{driveConfigured ? " or from Google Drive" : ""}.</p>
          </Card>
        </div>

        {msg && (
          <p className={cn("flex items-start gap-2 rounded-[12px] px-4 py-3 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]")} role="status">
            {msg.err ? <CircleX size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}
          </p>
        )}

        <div className={cn("grid gap-5", openAsset ? "lg:grid-cols-[200px_minmax(0,1fr)_320px]" : "lg:grid-cols-[200px_minmax(0,1fr)]")}>
          <nav className="flex flex-col gap-0.5 text-sm" aria-label="Folders">
            {[{ id: "", name: "All files" }, { id: "none", name: "Not in a folder" }, ...folders].map((f) => {
              const on = folder === f.id;
              const Icon = f.id === "" ? Images : on ? FolderOpen : Folder;
              return (
                <button key={f.id || "all"} onClick={() => { setFolder(f.id); setSelected(new Set()); setRenaming(undefined); }} aria-current={on ? "true" : undefined}
                  className={cn("flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-left transition-colors duration-[var(--dur)]", on ? "bg-[var(--surface)] font-medium text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]")}>
                  <Icon size={16} aria-hidden className={cn("shrink-0", on && "text-[var(--accent-ink)]")} /><span className="truncate">{f.name}</span>
                </button>
              );
            })}
            <form className="mt-3 flex gap-1" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget.elements.namedItem("name") as HTMLInputElement; const name = el.value; void run(() => api(`/workspaces/${workspaceId}/media/collections`, { method: "POST", body: JSON.stringify({ name }) }).then(() => { el.value = ""; }), `Folder “${name}” created.`); }}>
              <input name="name" placeholder="New folder" required maxLength={120} className="field field-sm" aria-label="New folder name" />
              <Button type="submit" variant="ghost" size="sm" className="w-8 px-0" aria-label="Create folder"><FolderPlus size={16} aria-hidden /></Button>
            </form>
            {current && (renaming === current.id ? (
              <form className="mt-2 flex flex-col gap-1.5 rounded-[10px] bg-[var(--surface-2)] p-2" onSubmit={(e) => { e.preventDefault(); const name = ((e.currentTarget.elements.namedItem("rename") as HTMLInputElement).value).trim(); if (name) void run(() => api(`/workspaces/${workspaceId}/media/collections/${current.id}`, { method: "PATCH", body: JSON.stringify({ name }) }).then(() => setRenaming(undefined)), "Renamed."); }}>
                <input name="rename" defaultValue={current.name} required maxLength={120} className="field field-sm" aria-label="Rename folder" autoFocus />
                <div className="flex gap-1"><Button type="submit" size="sm">Save</Button><Button type="button" variant="ghost" size="sm" onClick={() => setRenaming(undefined)}>Cancel</Button></div>
              </form>
            ) : (
              <div className="mt-2 flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setRenaming(current.id)}><Pencil size={14} aria-hidden />Rename</Button>
                <Button variant="ghost" size="sm" className="hover:text-[var(--danger)]" onClick={() => { void (async () => {
                  if (await confirmAction({ title: `Delete folder “${current.name}”?`, body: "Files in it stay in the library.", confirm: "Delete folder", tone: "danger" })) void run(() => api(`/workspaces/${workspaceId}/media/collections/${current.id}`, { method: "DELETE" }).then(() => setFolder("")), "Folder deleted.");
                })(); }}><Trash2 size={14} aria-hidden />Delete</Button>
              </div>
            ))}
          </nav>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative min-w-0 sm:w-64">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
                <Input placeholder="Search by name, or #tag" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" className="pl-9" />
              </div>
              <div className="-mx-1 overflow-x-auto px-1"><Segmented label="Kind" value={kind} onChange={setKind} options={KINDS} /></div>
            </div>
            {selected.size > 0 && (
              <div className="pop flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--accent-soft)] px-3 py-2 text-sm">
                <span className="tabular font-medium text-[var(--accent-ink)]">{selected.size} selected</span>
                <select className="field field-sm w-auto" defaultValue="" aria-label="Move selected to folder"
                  onChange={(e) => { const v = e.target.value; e.target.value = ""; if (v) void run(() => api(`/workspaces/${workspaceId}/media/move`, { method: "POST", body: JSON.stringify({ ids: [...selected], collectionId: v === "none" ? null : v }) }).then(() => setSelected(new Set())), "Moved."); }}>
                  <option value="" disabled>Move to…</option><option value="none">No folder</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>Clear</Button>
              </div>
            )}
            {list.error ? (
              <p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />The library couldn&apos;t be loaded: {list.error}. Reload the page to try again.</p>
            ) : list.loading && !list.data ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex flex-col gap-2"><div aria-hidden className="skeleton aspect-[4/3] w-full rounded-[12px]" /><div aria-hidden className="skeleton h-4 w-3/4" /></div>)}</div>
            ) : assets.length === 0 ? (
              <EmptyState art={<Spot name="photos" />} title="Nothing here yet" body="Upload logos, product photos, videos, music and voice-overs, or import from a URL or Google Drive."
                action={<Button variant="secondary" disabled={busy} onClick={() => uploadRef.current?.click()}><CloudUpload size={16} aria-hidden />Upload files</Button>} />
            ) : (
              <ul className={cn("grid grid-cols-2 gap-4 sm:grid-cols-3", openAsset ? "2xl:grid-cols-4" : "xl:grid-cols-4")}>
                {assets.map((a, i) => {
                  const on = open === a.id, picked = selected.has(a.id);
                  return (
                    <li key={a.id} className={cn("group relative", i < 6 && "rise")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                      <button type="button" onClick={() => setOpen(a.id)} aria-pressed={on}
                        className={cn("flex w-full flex-col gap-2 rounded-[16px] p-1.5 text-left transition-[background-color,box-shadow] duration-[var(--dur)] ease-[var(--ease)]",
                          on ? "bg-[var(--surface)] shadow-[inset_0_0_0_2px_var(--accent),var(--shadow-1)]" : picked ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface)] hover:shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]")}>
                        <MediaThumb workspaceId={workspaceId} asset={a} className="aspect-[4/3] w-full" />
                        <span className="flex flex-col gap-1.5 px-1 pb-1">
                          <span className="truncate text-sm font-medium" title={a.title ?? ""}>{a.title}</span>
                          <span className="flex flex-wrap gap-1">
                            {a.status !== "ready" && <Badge tone={a.status === "failed" ? "danger" : "warning"}>{a.status}</Badge>}
                            <Badge>{a.kind}</Badge>
                            {SOURCE_LABEL[a.source] ? <Badge>{SOURCE_LABEL[a.source]}</Badge> : null}
                          </span>
                        </span>
                      </button>
                      <label className={cn("absolute left-3 top-3 grid h-7 w-7 cursor-pointer place-items-center rounded-[8px] bg-[var(--surface)] shadow-[var(--shadow-1)] transition-opacity duration-[var(--dur)]", picked || selected.size > 0 ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100")}>
                        <input type="checkbox" className="h-4 w-4" checked={picked} onClick={(e) => e.stopPropagation()} onChange={() => toggle(a.id)} aria-label={`Select ${a.title}`} />
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {openAsset && <div className="min-w-0"><Preview key={openAsset.id + openAsset.status} workspaceId={workspaceId} asset={openAsset} folders={folders} onClose={() => setOpen(undefined)} onChanged={(t) => { setMsg({ text: t }); void list.reload(); }} /></div>}
        </div>
      </div>
    </div>
  );
}
