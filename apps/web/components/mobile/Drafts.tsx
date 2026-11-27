"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, canSubmitContent, channelName, channelsForContentType, docText, type ContentDoc, type ContentStatus } from "@arcatic/core";
import { Badge, Button, Card } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { Attachments, PAGE_PICTURES } from "@/components/content/Attachments";
import { BlockEditor } from "@/components/content/BlockEditor";
import { Checklist } from "@/components/content/Checklist";
import { PublishPanel } from "@/components/publish/PublishPanel";
import { LandingPageCard } from "@/components/publish/LandingPageCard";
import type { AttachedFile, Item, Version } from "@/components/content/types";

type Options = { canCreate: boolean; brands: Array<{ id: string; name: string }> };
type Row = { id: string; type: string; channel: string | null; title: string | null; status: string; updated_at: string };

const select = "h-11 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 text-base";
const EDITABLE = new Set(["draft", "changes_requested", "in_review", "approved", "rejected", "failed"]);
const label = (type: string) => CONTENT_TYPE_DEFS[type as keyof typeof CONTENT_TYPE_DEFS]?.label ?? type;
const tone = (s: string) => (s === "approved" ? "success" : s === "in_review" ? "accent" : s === "changes_requested" || s === "rejected" || s === "failed" ? "danger" : "neutral");

/** Drafts that can still be changed, the ones sent back first. Tapping one opens it for editing on the phone. */
export function DraftList({ ws, brand, onBrand, onOpen }: { ws: string; brand: string; onBrand: (id: string) => void; onOpen: (brandId: string, contentId: string) => void }) {
  const options = useApi<Options>(`/workspaces/${ws}/quick-create/options`);
  const brandId = brand || options.data?.brands[0]?.id || "";
  const list = useApi<{ data: Row[]; next_cursor?: string | null }>(brandId ? `/workspaces/${ws}/brands/${brandId}/content?limit=100` : null);
  if (options.error) return <p className="p-4 text-sm text-[var(--danger)]" role="alert">{options.error}</p>;
  if (!options.data) return <p className="p-4 text-sm text-[var(--text-muted)]">Loading…</p>;
  if (!brandId) return <p className="p-4 text-sm text-[var(--text-muted)]">Add a brand in the full app first.</p>;
  const rows = (list.data?.data ?? []).filter((r) => EDITABLE.has(r.status)).sort((a, b) => Number(b.status === "changes_requested") - Number(a.status === "changes_requested"));
  return (
    <div className="flex flex-col gap-3 p-4">
      <label className="flex flex-col gap-1 text-sm">Brand
        <select className={select} value={brandId} onChange={(e) => onBrand(e.target.value)}>{options.data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      </label>
      {list.error && <p className="text-sm text-[var(--danger)]" role="alert">{list.error}</p>}
      {!list.data && !list.error && <p className="text-sm text-[var(--text-muted)]">Loading…</p>}
      {list.data && rows.length === 0 && <Card className="p-6 text-center text-sm text-[var(--text-muted)]">No drafts to edit. Scheduled and published posts aren&apos;t listed.</Card>}
      {list.data?.next_cursor && <p className="text-xs text-[var(--text-muted)]">Only the 100 most recently changed items are looked through. Older drafts are in the full app.</p>}
      {rows.map((r) => (
        <button key={r.id} type="button" className="text-left" onClick={() => onOpen(brandId, r.id)}>
          <Card className="flex flex-col gap-1 p-3 text-sm">
            <span className="font-medium">{r.title ?? "Untitled"}</span>
            <span className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]"><Badge tone={tone(r.status)}>{r.status.replace("_", " ")}</Badge>{label(r.type)}{r.channel && ` · ${channelName(r.channel)}`}</span>
          </Card>
        </button>
      ))}
    </div>
  );
}

/** Files that belong to how a version was made (video, exported design, generated images), not attached by a person. */
const madeFiles = (v: Version | null | undefined) => new Set([v?.body?.video?.assetId, v?.body?.scene?.exportAssetId, ...(v?.body?.images ?? [])].filter(Boolean) as string[]);
const attachedFiles = (v: Version | null | undefined) => { const made = madeFiles(v); return (v?.media_asset_ids ?? []).filter((id) => !made.has(id)); };

type Kept = { version: number; doc: ContentDoc; media: string[] };
const keptKey = (contentId: string) => `arcatic:edit:${contentId}`;
function readKept(contentId: string): Kept | null {
  try { return JSON.parse(localStorage.getItem(keptKey(contentId)) ?? "null") as Kept | null; } catch { return null; }
}
const forget = (contentId: string) => { try { localStorage.removeItem(keptKey(contentId)); } catch { /* private mode */ } };

/** Changing an existing draft's words and pictures on a phone, then sending it for approval. Designs and videos are changed in the full app. */
export function DraftEditor({ ws, brandId, contentId, onBack, onOpen }: { ws: string; brandId: string; contentId: string; onBack: () => void; onOpen: (brandId: string, contentId: string) => void }) {
  const base = `/workspaces/${ws}/brands/${brandId}`;
  const { data, error, reload } = useApi<Item>(`${base}/content/${contentId}`);
  const role = useApi<{ role: string }>(`/workspaces/${ws}`).data?.role ?? "";
  const [doc, setDoc] = useState<ContentDoc>();
  const [media, setMedia] = useState<string[]>([]);
  const [at, setAt] = useState<number>();   // the version `doc` was started from
  const [picked, setPicked] = useState<Record<string, AttachedFile>>({});
  const [older, setOlder] = useState<Kept>();   // words typed against a version that has since been replaced
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  const v = data?.version;
  useEffect(() => {
    if (!v?.body) return;
    const kept = readKept(contentId);
    setDoc(kept?.version === v.version ? kept.doc : v.body.doc);
    setMedia(kept?.version === v.version ? kept.media : attachedFiles(v));
    setOlder(kept && kept.version !== v.version ? kept : undefined);
    setAt(v.version);
  }, [v?.id]);  // eslint-disable-line react-hooks/exhaustive-deps

  const mediaChanged = !!v?.body && !!doc && JSON.stringify(media) !== JSON.stringify(attachedFiles(v));
  const dirty = !!v?.body && !!doc && (JSON.stringify(doc) !== JSON.stringify(v.body.doc) || mediaChanged);
  // switching apps or losing signal must not lose typed words; kept on this phone only until saved
  useEffect(() => {
    // right after a reload `doc` still belongs to the replaced version: writing it then would relabel old words as new
    if (!v || !doc || older || at !== v.version) return;
    if (!dirty) return forget(contentId);
    try { localStorage.setItem(keptKey(contentId), JSON.stringify({ version: v.version, doc, media } satisfies Kept)); } catch { /* private mode */ }
  }, [doc, media, dirty, older, at, v?.version, contentId]);  // eslint-disable-line react-hooks/exhaustive-deps

  const back = <button type="button" className="min-h-11 self-start text-sm text-[var(--accent)]" onClick={onBack}>← All drafts</button>;
  if (error) return <div className="flex flex-col gap-2 p-4">{back}<p className="text-sm text-[var(--danger)]" role="alert">{error}</p></div>;
  if (!data) return <p className="p-4 text-sm text-[var(--text-muted)]">Loading…</p>;
  const def = CONTENT_TYPE_DEFS[data.type as keyof typeof CONTENT_TYPE_DEFS];
  const editable = ["owner", "admin", "editor", "contributor"].includes(role) && data.editable && def?.category !== "image";
  const isPage = data.type === "landing_page";
  const attachable = isPage || (def?.category !== "image" && def?.category !== "video" && channelsForContentType(data.type).some((c) => c !== "email"));
  const files: Record<string, AttachedFile> = { ...picked, ...Object.fromEntries((data.files ?? []).map((f) => [f.id, f])) };
  const pending = data.approvals.some((a) => a.status === "pending");
  const decided = data.approvals.find((a) => a.status !== "pending" && a.status !== "cancelled");
  const sentBack = !pending && decided && decided.status !== "approved" ? decided.comment : null;
  const report = v?.validation_report;
  const canEdit = ["owner", "admin", "editor", "contributor"].includes(role);
  // copies for other channels already made from this draft, and the channels still without one
  const copies = data.translations.filter((t) => t.type === data.type && t.language === data.language && t.channel && t.channel !== data.channel && t.status !== "archived");
  const others = def?.category === "text" ? ((def.channels ?? []) as readonly string[]).filter((c) => c !== data.channel && !copies.some((t) => t.channel === c)) : [];

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(undefined);
    try {
      await fn();
      await reload();
      setMsg({ text: ok });
    } catch (e) {
      // the latest version is loaded below, so don't ask the person to reload
      setMsg({ err: true, text: e instanceof ApiError && e.code === "conflict" ? "Someone else changed this draft. You now see their version; your words are kept on this phone." : (e as Error).message });
      if (e instanceof ApiError && e.code === "conflict") await reload();
    } finally { setBusy(false); }
  }
  const save = () => run(async () => {
    await api(`${base}/content/${contentId}/versions`, { method: "POST", body: JSON.stringify({ baseVersion: v!.version, doc, ...(mediaChanged && { mediaAssetIds: [...(v!.media_asset_ids ?? []).filter((id) => madeFiles(v).has(id)), ...media] }) }) });
    if (!older) forget(contentId);   // words from a replaced version stay until discarded
  }, "Saved as a new version.");
  const copyTo = async (channel: string) => {
    setBusy(true);
    setMsg(undefined);
    try {
      onOpen(brandId, (await api<{ id: string }>(`${base}/content/${contentId}/adapt`, { method: "POST", body: JSON.stringify({ channel }) })).id);
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
      setBusy(false);
    }
  };
  const submit = () => run(() => api(`${base}/content/${contentId}/submit`, { method: "POST", body: "{}" }), "Sent for approval.");

  return (
    <div className="flex flex-col gap-3 p-4">
      {back}
      <div>
        <h2 className="text-base font-semibold">{data.title ?? "Untitled"}</h2>
        <p className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
          <Badge tone={tone(data.status)}>{data.status.replace("_", " ")}</Badge>{label(data.type)}{data.channel && ` · ${channelName(data.channel)}`} · {LANGUAGES[data.language as keyof typeof LANGUAGES] ?? data.language}{v && ` · v${v.version}`}
        </p>
      </div>
      {sentBack && <Card className="p-3 text-sm" role="note"><span className="font-medium">Reviewer&apos;s note:</span> {sentBack}</Card>}
      {!data.editable && <p className="text-sm text-[var(--text-muted)]">This {data.status} post can&apos;t be changed.</p>}
      {def?.category === "image" && <p className="text-sm text-[var(--text-muted)]">Pictures made by a model are changed in the full app.</p>}
      {(v?.body?.scene || v?.body?.video) && <p className="text-sm text-[var(--text-muted)]">Only the words can be changed here. Edit the {v.body.scene ? "design" : "video"} in the full app.</p>}
      {editable && data.status === "approved" && <p className="text-sm text-[var(--warning)]">Saving a change sends this approved post back to draft.</p>}
      {editable && data.status === "in_review" && <p className="text-sm text-[var(--warning)]">Saving a change withdraws it from review; send it again afterwards.</p>}
      {older && (
        <Card className="flex flex-col gap-2 p-3 text-sm" role="alert">
          <p>This draft changed since you typed. Your unsaved words from version {older.version} were not applied:</p>
          <p className="whitespace-pre-wrap rounded bg-[var(--surface-2)] p-2">{docText(older.doc)}</p>
          <Button variant="secondary" className="h-11" onClick={() => { forget(contentId); setOlder(undefined); }}>Discard them</Button>
        </Card>
      )}

      {doc && def?.category !== "image" && <BlockEditor phone doc={doc} type={data.type} onChange={setDoc} issues={dirty ? [] : report?.issues ?? []} selected={new Set()} onSelect={() => undefined} readOnly={!editable || busy} />}
      {doc && (attachable || attachedFiles(v).length > 0) && (
        <Attachments key={contentId} workspaceId={ws} brandId={brandId} channel={data.channel} ids={media} files={files} readOnly={!editable} afterDesign={!!v?.body?.scene} intro={isPage ? PAGE_PICTURES : undefined}
          onChange={(ids, added) => { if (added) setPicked((p) => ({ ...p, ...Object.fromEntries(added.map((a) => [a.id, a])) })); setMedia(ids); }}
          onUploaded={(a: MediaAsset) => { setPicked((p) => ({ ...p, [a.id]: a })); setMedia((list) => (list.includes(a.id) ? list : [...list, a.id])); }} />
      )}

      {/* says why "Send for approval" is unavailable: a missing disclaimer belongs to no single box */}
      {editable && <Checklist report={report ?? null} dirty={dirty} />}

      {editable && <Button className="h-12 text-base" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Working…" : dirty ? "Save changes" : "No changes to save"}</Button>}
      {msg && <p className={msg.err ? "text-sm text-[var(--danger)]" : "text-sm text-[var(--success)]"} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
      {editable && canSubmitContent(data.status as ContentStatus) && (
        <Button variant="secondary" className="h-11" disabled={busy || dirty || !report?.passed} onClick={() => void submit()}>Send for approval</Button>
      )}
      {v && canEdit && (copies.length > 0 || others.length > 0) && (
        <Card className="flex flex-col gap-2 p-3 text-sm">
          <h3 className="font-semibold">Other channels</h3>
          {copies.map((t) => (
            <button key={t.id} type="button" className="min-h-9 self-start text-[var(--accent)]" onClick={() => onOpen(brandId, t.id)}>Open the {channelName(t.channel!)} copy ({t.status.replace("_", " ")})</button>
          ))}
          {others.length > 0 && (
            <>
              <p className="text-xs text-[var(--text-muted)]">Copies the saved words and files into a separate draft, checked against that channel&apos;s limits. Each one is edited and approved on its own.</p>
              <div className="flex flex-wrap gap-2">
                {others.map((c) => <Button key={c} variant="secondary" className="h-11" disabled={busy || dirty} onClick={() => void copyTo(c)}>Copy for {channelName(c)}</Button>)}
              </div>
              {dirty && <p className="text-xs text-[var(--warning)]">Save your changes before copying.</p>}
            </>
          )}
        </Card>
      )}
      <Link className="inline-flex min-h-9 items-center text-sm text-[var(--accent)]" href={`/w/${ws}/b/${brandId}/content/${contentId}`}>Open the full draft</Link>
      {/* publishing sends the saved words, so it is offered only when nothing is unsaved */}
      {isPage && v && doc && <LandingPageCard workspaceId={ws} brandId={brandId} contentId={contentId} status={data.status} version={v.version} hasButton={!!v.body?.doc?.blocks.some((b) => b.kind === "cta" && b.text.trim())} dirty={dirty} canPublish={["owner", "admin", "editor"].includes(role)} />}
      {!isPage && v && doc && !dirty && <PublishPanel key={`${v.version}:${data.status}`} workspaceId={ws} brandId={brandId} contentId={contentId} contentType={data.type} title={data.title} canPublish={["owner", "admin", "editor"].includes(role)} />}
    </div>
  );
}
