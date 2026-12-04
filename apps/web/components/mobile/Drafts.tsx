"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, canSubmitContent, channelName, channelsForContentType, docText, type ContentDoc, type ContentStatus } from "@arcatic/core";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { Attachments, PAGE_PICTURES } from "@/components/content/Attachments";
import { BlockEditor } from "@/components/content/BlockEditor";
import { Checklist } from "@/components/content/Checklist";
import { PublishPanel } from "@/components/publish/PublishPanel";
import { LandingPageCard } from "@/components/publish/LandingPageCard";
import type { AttachedFile, Item, Version } from "@/components/content/types";
import { Spot } from "@/components/art/Spots";

type Options = { canCreate: boolean; brands: Array<{ id: string; name: string }> };
type Row = { id: string; type: string; channel: string | null; title: string | null; status: string; updated_at: string };

const select = "field h-11 text-base";   // 16px text stops phones zooming into a focused field
const calm = "rounded-[12px] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text-muted)]";
const bad = "rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] px-3.5 py-2.5 text-sm text-[var(--danger)]";
const heads = "rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_9%,var(--surface))] px-3.5 py-2.5 text-sm text-[var(--warning)]";
const stack = <div className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-11" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
const EDITABLE = new Set(["draft", "changes_requested", "in_review", "approved", "rejected", "failed"]);
const label = (type: string) => CONTENT_TYPE_DEFS[type as keyof typeof CONTENT_TYPE_DEFS]?.label ?? type;
const tone = (s: string) => (s === "approved" ? "success" : s === "in_review" ? "accent" : s === "changes_requested" ? "warning" : s === "rejected" || s === "failed" ? "danger" : "neutral");

/** Drafts that can still be changed, the ones sent back first. Tapping one opens it for editing on the phone. */
export function DraftList({ ws, brand, onBrand, onOpen }: { ws: string; brand: string; onBrand: (id: string) => void; onOpen: (brandId: string, contentId: string) => void }) {
  const options = useApi<Options>(`/workspaces/${ws}/quick-create/options`);
  const brandId = brand || options.data?.brands[0]?.id || "";
  const list = useApi<{ data: Row[]; next_cursor?: string | null }>(brandId ? `/workspaces/${ws}/brands/${brandId}/content?limit=100` : null);
  if (options.error) return <p className={bad} role="alert">{options.error}</p>;
  if (!options.data) return stack;
  if (!brandId) return <p className={calm}>Add a brand in the full app first.</p>;
  const rows = (list.data?.data ?? []).filter((r) => EDITABLE.has(r.status)).sort((a, b) => Number(b.status === "changes_requested") - Number(a.status === "changes_requested"));
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-[13px] font-medium">Brand
        <select className={select} value={brandId} onChange={(e) => onBrand(e.target.value)}>{options.data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      </label>
      {list.error && <p className={bad} role="alert">{list.error}</p>}
      {!list.data && !list.error && <div className="flex flex-col gap-2" aria-busy="true"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>}
      {list.data && rows.length === 0 && <EmptyState art={<Spot name="notebook" />} title="No drafts to edit" body="Drafts sent back or still being written show up here; scheduled and published posts aren't listed." />}
      {list.data?.next_cursor && <p className="text-[13px] text-[var(--text-muted)]">Only the 100 most recently changed items are looked through. Older drafts are in the full app.</p>}
      {rows.map((r, i) => (
        <button key={r.id} type="button" onClick={() => onOpen(brandId, r.id)} style={{ "--i": Math.min(i, 5) } as React.CSSProperties}
          className="rise flex min-h-16 items-center gap-3 rounded-[16px] bg-[var(--surface)] p-4 text-left text-sm shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)] transition-colors duration-[var(--dur)] active:bg-[var(--surface-2)]">
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="font-medium leading-snug">{r.title ?? "Untitled"}</span>
            <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-muted)]"><Badge tone={tone(r.status)}>{r.status.replace("_", " ")}</Badge>{label(r.type)}{r.channel && ` · ${channelName(r.channel)}`}</span>
          </span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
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

  const back = <button type="button" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 self-start rounded-[10px] px-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--surface-2)]" onClick={onBack}><ArrowLeft size={16} aria-hidden />All drafts</button>;
  if (error) return <div className="flex flex-col gap-2">{back}<p className={bad} role="alert">{error}</p></div>;
  if (!data) return <div className="flex flex-col gap-3">{back}{stack}</div>;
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
    <div className="flex flex-col gap-3">
      {back}
      <div>
        <h2 className="font-display text-[20px] font-medium leading-snug">{data.title ?? "Untitled"}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
          <Badge tone={tone(data.status)}>{data.status.replace("_", " ")}</Badge>{label(data.type)}{data.channel && ` · ${channelName(data.channel)}`} · {LANGUAGES[data.language as keyof typeof LANGUAGES] ?? data.language}{v && ` · v${v.version}`}
        </p>
      </div>
      {sentBack && <p className={heads} role="note"><span className="font-medium">Reviewer&apos;s note:</span> <span className="text-[var(--text)]">{sentBack}</span></p>}
      {!data.editable && <p className={calm}>This {data.status} post can&apos;t be changed.</p>}
      {def?.category === "image" && <p className={calm}>Pictures made by a model are changed in the full app.</p>}
      {(v?.body?.scene || v?.body?.video) && <p className={calm}>Only the words can be changed here. Edit the {v.body.scene ? "design" : "video"} in the full app.</p>}
      {editable && data.status === "approved" && <p className={heads}>Saving a change sends this approved post back to draft.</p>}
      {editable && data.status === "in_review" && <p className={heads}>Saving a change withdraws it from review; send it again afterwards.</p>}
      {older && (
        <Card className="flex flex-col gap-2 p-4 text-sm" role="alert">
          <p className="font-medium text-[var(--warning)]">This draft changed since you typed. Your unsaved words from version {older.version} were not applied:</p>
          <p className="whitespace-pre-wrap rounded-[10px] bg-[var(--surface-2)] p-3">{docText(older.doc)}</p>
          <Button variant="secondary" size="lg" onClick={() => { forget(contentId); setOlder(undefined); }}>Discard them</Button>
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

      {editable && <Button size="lg" className="w-full" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Working…" : dirty ? "Save changes" : "No changes to save"}</Button>}
      {msg && <p className={cn("rise rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_9%,var(--surface))] text-[var(--success)]")} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
      {editable && canSubmitContent(data.status as ContentStatus) && (
        <Button variant="secondary" size="lg" className="w-full" disabled={busy || dirty || !report?.passed} onClick={() => void submit()}>Send for approval</Button>
      )}
      {v && canEdit && (copies.length > 0 || others.length > 0) && (
        <Card className="flex flex-col gap-2.5 p-4 text-sm">
          <h3 className="font-display text-[17px] font-medium">Other channels</h3>
          {copies.map((t) => (
            <button key={t.id} type="button" className="min-h-11 self-start font-medium text-[var(--accent-ink)]" onClick={() => onOpen(brandId, t.id)}>Open the {channelName(t.channel!)} copy ({t.status.replace("_", " ")})</button>
          ))}
          {others.length > 0 && (
            <>
              <p className="text-[13px] text-[var(--text-muted)]">Copies the saved words and files into a separate draft, checked against that channel&apos;s limits. Each one is edited and approved on its own.</p>
              <div className="flex flex-wrap gap-2">
                {others.map((c) => <Button key={c} variant="secondary" size="lg" disabled={busy || dirty} onClick={() => void copyTo(c)}>Copy for {channelName(c)}</Button>)}
              </div>
              {dirty && <p className="text-[13px] text-[var(--warning)]">Save your changes before copying.</p>}
            </>
          )}
        </Card>
      )}
      <Link className="inline-flex min-h-11 items-center self-start text-sm font-medium text-[var(--accent-ink)]" href={`/w/${ws}/b/${brandId}/content/${contentId}`}>Open the full draft</Link>
      {/* publishing sends the saved words, so it is offered only when nothing is unsaved */}
      {isPage && v && doc && <LandingPageCard workspaceId={ws} brandId={brandId} contentId={contentId} status={data.status} version={v.version} hasButton={!!v.body?.doc?.blocks.some((b) => b.kind === "cta" && b.text.trim())} dirty={dirty} canPublish={["owner", "admin", "editor"].includes(role)} />}
      {!isPage && v && doc && !dirty && <PublishPanel key={`${v.version}:${data.status}`} workspaceId={ws} brandId={brandId} contentId={contentId} contentType={data.type} title={data.title} canPublish={["owner", "admin", "editor"].includes(role)} />}
    </div>
  );
}
