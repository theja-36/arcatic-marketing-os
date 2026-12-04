"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, TONE_OPTIONS, channelName, channelsForContentType, contentCost, docText, regenerableIds, type ContentDoc, type ContentType, type Scene } from "@arcatic/core";
import { Archive, ArchiveRestore, ArrowLeft, Check, ChevronDown, CircleAlert, CircleCheck, Clapperboard, ClipboardCheck, Clock, Download, FolderOpen, History, Languages, Layers, RefreshCw, Send, Sparkles } from "lucide-react";
import { Badge, Button, Card, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { useAiPrice } from "@/lib/ai";
import { useSignedUrl } from "@/lib/media";
import { downloadFromApi } from "@/lib/download";
import { ProviderNotice } from "@/components/ProviderNotice";
import { JobProgress } from "@/components/plan/JobProgress";
import { BlockEditor } from "@/components/content/BlockEditor";
import { Checklist } from "@/components/content/Checklist";
import { VisualEditor } from "@/components/content/VisualEditor";
import { PublishPanel } from "@/components/publish/PublishPanel";
import { LandingPageCard } from "@/components/publish/LandingPageCard";
import { Feedback } from "@/components/content/Feedback";
import { PlatformPreview } from "@/components/content/PlatformPreview";
import { IdeasPanel } from "@/components/content/IdeasPanel";
import { SeoPanel } from "@/components/content/SeoPanel";
import type { AttachedFile, Item, Version } from "@/components/content/types";
import { Attachments, PAGE_PICTURES } from "@/components/content/Attachments";
import { VideoPlayer } from "@/components/media/VideoPlayer";
import { LoadFailed } from "@/components/LoadFailed";
import { costLabel, shortCost } from "@/lib/credits";
import { channelDot } from "@/lib/channels";
import { celebrate } from "@/components/art/Celebrate";

// docs/29 rule 8: draft neutral · in review accent · changes requested warning · approved and published success · scheduled info · failed danger
const statusTone = (s: string) => (s === "approved" || s === "published" ? "success" : s === "in_review" ? "accent" : s === "changes_requested" ? "warning" : s === "failed" ? "danger" : s === "scheduled" ? "info" : "neutral");
const said = (s: string) => { const t = s.replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const EDITS = [["improve", "Improve"], ["simplify", "Simplify"], ["shorten", "Shorten"], ["expand", "Expand"], ["fix_grammar", "Fix grammar"]] as const;

function VideoAttachment({ workspaceId, brandId, video }: { workspaceId: string; brandId: string; video: { assetId: string; projectId: string } }) {
  const url = useSignedUrl(workspaceId, video.assetId);
  return (
    <div className="flex flex-col gap-2.5">
      {url ? <video src={url} controls preload="metadata" className="max-h-96 w-full rounded-[12px] bg-black" /> : <div className="skeleton h-48 rounded-[12px]" />}
      <Link href={`/w/${workspaceId}/b/${brandId}/videos/${video.projectId}`} className="inline-flex items-center gap-1 self-start text-[13px] font-medium text-[var(--accent-ink)] hover:underline"><Clapperboard size={14} aria-hidden />Edit in the video editor (then send again)</Link>
    </div>
  );
}

function ProjectSelect({ workspaceId, brandId, contentId, value, onChanged }: { workspaceId: string; brandId: string; contentId: string; value: string | null; onChanged: () => void }) {
  const projects = useApi<{ data: Array<{ id: string; name: string }> }>(`/workspaces/${workspaceId}/brands/${brandId}/projects`);
  if (!projects.data?.data.length && !value) return null;
  return (
    <Card className="p-4 sm:p-5">
      <label className="flex items-center gap-3 text-sm"><span className="inline-flex shrink-0 items-center gap-2 font-medium"><FolderOpen size={16} aria-hidden className="text-[var(--text-subtle)]" />Project</span>
        <select className="field h-10 min-w-0 flex-1" value={value ?? ""}
          onChange={(e) => void api(`/workspaces/${workspaceId}/brands/${brandId}/content/${contentId}/project`, { method: "PUT", body: JSON.stringify({ projectId: e.target.value || null }) }).then(onChanged)}>
          <option value="">None</option>{projects.data?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
    </Card>
  );
}

function GeneratedImages({ workspaceId, ids }: { workspaceId: string; ids: string[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    ids.forEach((id) => api<{ url: string }>(`/workspaces/${workspaceId}/media/${id}/url`).then((r) => setUrls((u) => ({ ...u, [id]: r.url }))).catch(() => undefined));
  }, [workspaceId, ids]);
  return <div className="grid grid-cols-2 gap-3">{ids.map((id) => (urls[id] ? <img key={id} src={urls[id]} alt="Generated" className="w-full rounded-[12px]" /> : <div key={id} className="skeleton aspect-square rounded-[12px]" />))}</div>;
}

/** A card's title, the same everywhere on this screen. */
const Title = ({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) => (
  <h3 className="flex items-center gap-2 font-display text-[17px] font-medium leading-tight">{icon && <span aria-hidden className="text-[var(--text-subtle)] [&_svg]:size-[17px]">{icon}</span>}{children}</h3>
);

/** Long-form types that get the SEO / answer-engine panel. */
const SEO_TYPES = new Set(["blog", "landing_page", "case_study", "press_release", "newsletter", "document", "product_copy"]);

/** Files that belong to how a version was made (video, exported design, generated images) rather than attached by a person. */
const madeFiles = (v: Version | null | undefined) => new Set([v?.body?.video?.assetId, v?.body?.scene?.exportAssetId, ...(v?.body?.images ?? [])].filter(Boolean) as string[]);
const attachedFiles = (v: Version | null | undefined) => { const made = madeFiles(v); return (v?.media_asset_ids ?? []).filter((id) => !made.has(id)); };

export default function Editor() {
  const { workspaceId, brandId, contentId } = useParams<{ workspaceId: string; brandId: string; contentId: string }>();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const price = useAiPrice(workspaceId);
  const { data, reload, error } = useApi<Item>(`${base}/content/${contentId}`);
  const versions = useApi<{ data: Version[] }>(`${base}/content/${contentId}/versions`);
  const kitInfo = useApi<{ brand: { name: string }; kit: { facts: Record<string, { value: unknown; status: string } | undefined> } }>(`${base}/kit`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const role = ws.data?.role ?? "";
  const canEdit = ["owner", "admin", "editor", "contributor"].includes(role);
  const canDecide = ["owner", "admin", "editor", "reviewer"].includes(role);
  const [doc, setDoc] = useState<ContentDoc>();
  const [scene, setScene] = useState<Scene>();
  const [discards, setDiscards] = useState(0);   // the canvas is drawn once per version, so a discard redraws it
  const [media, setMedia] = useState<string[]>([]);
  const [picked, setPicked] = useState<Record<string, AttachedFile>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState("");
  const [instruction, setInstruction] = useState("");
  const [tone, setTone] = useState<string>(TONE_OPTIONS[0]);
  const [lang, setLang] = useState("te");
  const [comment, setComment] = useState("");
  const [job, setJob] = useState<{ id: string; label: string }>();
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  const v = data?.version;
  useEffect(() => { setDoc(v?.body?.doc); setScene(v?.body?.scene); setMedia(attachedFiles(v)); setSelected(new Set()); }, [v?.id]);  // eslint-disable-line react-hooks/exhaustive-deps
  const files: Record<string, AttachedFile> = { ...picked, ...Object.fromEntries((data?.files ?? []).map((f) => [f.id, f])) };
  // the preview shows the first file that would be sent: the exported design or made video, else what's attached
  const previewId = v?.body?.scene?.exportAssetId ?? v?.body?.video?.assetId ?? media.find((id) => files[id]?.kind === "image" || files[id]?.kind === "video");
  const previewVideo = !!previewId && (previewId === v?.body?.video?.assetId || files[previewId]?.kind === "video");
  const previewUrl = useSignedUrl(workspaceId, previewId);
  const previewPoster = useSignedUrl(workspaceId, previewId, { poster: true, enabled: previewVideo && !!files[previewId!]?.metadata?.poster_path });
  useEffect(() => {
    const ch = supabase().channel(`content:${contentId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "content_items", filter: `id=eq.${contentId}` }, () => { void reload(); void versions.reload(); })
      .subscribe();
    return () => void supabase().removeChannel(ch);
  }, [contentId]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <LoadFailed what="This piece of content" message={error} />;
  if (!data) return (
    <div aria-busy="true" aria-label="Opening the draft">
      <Skeleton className="mb-4 h-4 w-24" /><Skeleton className="h-9 w-2/3 max-w-lg" /><div className="mt-3 flex gap-2"><Skeleton className="h-6 w-20" /><Skeleton className="h-6 w-16" /><Skeleton className="h-6 w-24" /></div>
      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-3"><Skeleton className="h-28 rounded-[14px]" /><Skeleton className="h-40 rounded-[14px]" /><Skeleton className="h-24 rounded-[14px]" /></div>
        <div className="flex flex-col gap-4"><Skeleton className="h-80 rounded-[16px]" /><Skeleton className="h-28 rounded-[16px]" /></div>
      </div>
    </div>
  );
  const def = CONTENT_TYPE_DEFS[data.type as keyof typeof CONTENT_TYPE_DEFS];
  const editable = canEdit && data.editable && !job;
  const mediaChanged = !!v?.body && !!doc && JSON.stringify(media) !== JSON.stringify(attachedFiles(v));
  const dirty = !!v?.body && (JSON.stringify(doc) !== JSON.stringify(v.body.doc) || JSON.stringify(scene) !== JSON.stringify(v.body.scene) || mediaChanged);
  const pending = data.approvals.find((a) => a.status === "pending");
  const isImage = def?.category === "image";
  // drafts that can be posted somewhere that takes files, and landing pages (videos and AI images carry their own)
  const isPage = data.type === "landing_page";
  const attachable = isPage || (!isImage && def?.category !== "video" && channelsForContentType(data.type).some((c) => c !== "email"));
  const showAttachments = !!doc && (attachable || attachedFiles(v).length > 0);
  // channels this draft could be copied to: text types only, and not one that already has a live copy
  const otherChannels = def?.category === "text" ? ((def.channels ?? []) as readonly string[]).filter((c) => c !== data.channel && !data.translations.some((t) => t.channel === c && t.type === data.type && t.language === data.language && t.status !== "archived")) : [];

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setMsg(undefined);
    try {
      await fn();
      if (ok) setMsg({ text: ok });
      await reload();
      await versions.reload();
    } catch (e) {
      setMsg({ err: true, text: e instanceof ApiError && e.code === "conflict" ? e.message : (e as Error).message });
    }
  };
  const save = (sceneOverride?: Scene) => run(() => api(`${base}/content/${contentId}/versions`, { method: "POST", body: JSON.stringify({ baseVersion: v!.version, doc, scene: sceneOverride ?? scene, ...(mediaChanged && { mediaAssetIds: [...(v!.media_asset_ids ?? []).filter((id) => madeFiles(v).has(id)), ...media] }) }) }), "Saved as a new version.");
  const startJob = async (path: string, payload: unknown, label: string) => {
    setMsg(undefined);
    try {
      const r = await api<{ job: { id: string } }>(`${base}/content/${contentId}/${path}`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify(payload) });
      setJob({ id: r.job.id, label });
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    }
  };
  const blockIds = selected.size ? [...selected] : undefined;
  const rewritable = doc ? regenerableIds(doc, blockIds).length : 0;   // regenerating only touches the AI's own unlocked blocks

  const decide = (decision: "approved" | "changes_requested" | "rejected", ok: string) => run(async () => {
    await api(`${base}/approvals/${pending!.id}/decide`, { method: "POST", body: JSON.stringify({ decision, comment: decision === "approved" ? comment || undefined : comment }) });
    if (decision === "approved") celebrate();   // the server has recorded it
  }, ok);
  const B = `/w/${workspaceId}/b/${brandId}`;
  const chip = "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-xs font-medium";

  return (
    <div>
      <Link href={`${B}/content`} className="mb-3 inline-flex items-center gap-1 rounded-[8px] text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]"><ArrowLeft size={14} aria-hidden />Content</Link>
      <PageHeader eyebrow={def?.label ?? data.type} title={data.title ?? "Untitled"}
        description={
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={statusTone(data.status)}>{said(data.status)}</Badge>
              {data.channel && <span className={cn(chip, "bg-[var(--surface-2)] text-[var(--text-muted)]")}><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(data.channel) }} />{channelName(data.channel)}</span>}
              <Badge>{LANGUAGES[data.language as keyof typeof LANGUAGES] ?? data.language}</Badge>
              {v && <span className={cn(chip, "tabular bg-[var(--surface-2)] text-[var(--text-muted)]")}>v{v.version}</span>}
              {data.source_item_id && !data.source_ref && <Link href={`${B}/content/${data.source_item_id}`} className="rounded-[7px] hover:opacity-80"><Badge tone="accent">{data.metadata?.adapted_from_version ? "copied from another channel" : "translation of original"}</Badge></Link>}
              {data.source_ref && (data.source_ref.kind === "content"
                ? <Link href={`${B}/content/${data.source_ref.id}`} className="rounded-[7px] hover:opacity-80"><Badge tone="accent">made from “{data.source_ref.title}”</Badge></Link>
                : <Link href={`${B}/knowledge?source=${data.source_ref.id}`} className="rounded-[7px] hover:opacity-80"><Badge tone="accent">made from “{data.source_ref.title}”</Badge></Link>)}
              {data.translations.map((t) => <Link key={t.id} href={`${B}/content/${t.id}`} className="rounded-[7px] hover:opacity-80"><Badge tone="accent">{t.language === data.language && t.channel ? `${channelName(t.channel)} version` : `${LANGUAGES[t.language as keyof typeof LANGUAGES] ?? t.language} version`}</Badge></Link>)}
            </div>
            {!isImage && v && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]"><Download size={14} aria-hidden />Export this draft:</span>
                {(["md", "txt", "json"] as const).map((f) => (
                  <Button key={f} variant="secondary" size="sm" className="px-2.5!" onClick={() => void downloadFromApi(`${base}/content/${contentId}/export?format=${f}`).catch((e: Error) => setMsg({ err: true, text: e.message }))}>.{f}</Button>
                ))}
                <span className="text-xs text-[var(--text-subtle)]">Saved version v{v.version}; unsaved edits are not included.</span>
              </div>
            )}
          </div>
        } />

      <div className="flex flex-col gap-5">
        {job && <JobProgress workspaceId={workspaceId} jobId={job.id} label={job.label} onDone={(j) => {
          setJob(undefined);
          const out = j.output as { contentItemId?: string } | null;
          if (j.status === "succeeded" && out?.contentItemId && out.contentItemId !== contentId) setMsg({ text: "Translation created — open it from the badges above." });
          else if (j.status !== "succeeded") setMsg({ err: true, text: j.error?.message ?? "Failed; credits were released." });
          void reload(); void versions.reload();
        }} />}
        {msg && (
          <p role="status" className={cn("pop flex items-start gap-2 rounded-[12px] px-4 py-2.5 text-sm",
            msg.err ? "bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_11%,var(--surface))] text-[var(--text)]")}>
            {msg.err ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--success)]" />}{msg.text}
          </p>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* the writing surface and the tools that change the words */}
          <div className="flex min-w-0 flex-col gap-4">
            {scene && <Card><VisualEditor key={`${v?.id}-${discards}`} scene={scene} workspaceId={workspaceId} brandId={brandId} readOnly={!editable} onChange={setScene} onExported={(id) => { const s = { ...scene, exportAssetId: id }; setScene(s); void save(s); }} /></Card>}
            {v?.body?.video && <Card><VideoAttachment workspaceId={workspaceId} brandId={brandId} video={v.body.video} /></Card>}
            {isImage && v?.body?.images && <Card><GeneratedImages workspaceId={workspaceId} ids={v.body.images} /></Card>}
            {doc && !isImage && <BlockEditor doc={doc} type={data.type} onChange={setDoc} issues={v?.validation_report?.issues ?? []} selected={selected} onSelect={setSelected} readOnly={!editable} />}
            {showAttachments && <Attachments key={contentId} workspaceId={workspaceId} brandId={brandId} channel={data.channel} ids={media} files={files} readOnly={!editable} afterDesign={!!v?.body?.scene} intro={isPage ? PAGE_PICTURES : undefined}
              onChange={(ids, added) => { if (added) setPicked((p) => ({ ...p, ...Object.fromEntries(added.map((a) => [a.id, a])) })); setMedia(ids); }}
              onUploaded={(a) => { setPicked((p) => ({ ...p, [a.id]: a })); setMedia((list) => (list.includes(a.id) ? list : [...list, a.id])); }} />}
            {editable && dirty && (
              <div className="pop sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-2 rounded-[14px] bg-[var(--surface)] p-2.5 pl-4 shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-3)]">
                <span className="mr-auto inline-flex items-center gap-2 text-sm font-medium"><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--warning)]" />Unsaved changes</span>
                <Button variant="ghost" onClick={() => { setDoc(v?.body?.doc); setScene(v?.body?.scene); setMedia(attachedFiles(v)); setDiscards((n) => n + 1); }}>Discard</Button>
                <Button onClick={() => save()}>Save version</Button>
              </div>
            )}
            {v?.body?.variants?.length ? (
              <Card className="flex flex-col gap-3">
                <Title icon={<Layers />}>Other versions the AI wrote</Title>
                {v.body.variants.map((d, i) => (
                  <div key={i} className="rounded-[12px] bg-[var(--bg)] p-3.5 text-sm shadow-[inset_0_0_0_1px_var(--border)]">
                    <p className="whitespace-pre-wrap leading-relaxed">{docText(d)}</p>
                    {editable && <Button variant="soft" size="sm" className="mt-2.5" onClick={() => run(() => api(`${base}/content/${contentId}/variants/${i}/use`, { method: "POST" }), "Switched to that version.")}>Use this one</Button>}
                  </div>
                ))}
              </Card>
            ) : null}

            {canEdit && data.editable && !isImage && v && (
              <Card className="flex flex-col gap-4">
                <div>
                  <Title icon={<Sparkles />}>AI tools</Title>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">{selected.size ? `Applies to ${selected.size} selected block(s).` : "Applies to all blocks you haven't locked."} Your edits are kept when regenerating.</p>
                </div>
                <ProviderNotice workspaceId={workspaceId} need="ai" what="Regenerating or editing with AI" />
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input placeholder="Direction, e.g. more festive" value={focus} onChange={(e) => setFocus(e.target.value)} aria-label="Regeneration focus" />
                    <Button variant="secondary" className="shrink-0" disabled={!!job || dirty || !rewritable} onClick={() => startJob("regenerate", { focus: focus || undefined, blockIds }, "Regenerating")}><RefreshCw size={15} aria-hidden />Regenerate</Button>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[var(--text-subtle)]">
                    {rewritable ? `Regenerating ${rewritable} block${rewritable === 1 ? "" : "s"} uses ${costLabel(price(contentCost(data.type as ContentType, { mode: "regenerate" })))}.` : `Nothing to regenerate: ${selected.size ? "the selected blocks are" : "every block is"} hand-written or locked.`}
                    {" "}Each edit below uses {shortCost(price(contentCost(data.type as ContentType, { mode: "transform" })))} (fixing grammar half that); a translation {shortCost(price(contentCost(data.type as ContentType, { mode: "translate" })))}.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick edits">
                  {EDITS.map(([t, label]) => (
                    <Button key={t} variant="secondary" size="sm" disabled={!!job || dirty} onClick={() => startJob("transform", { transform: t, blockIds }, t.replace("_", " "))}>{label}</Button>
                  ))}
                </div>
                <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (instruction.trim()) void startJob("transform", { transform: "rewrite", instruction: instruction.trim(), blockIds }, "Editing").then(() => setInstruction("")); }}>
                  <Input placeholder="Ask AI to edit, e.g. add a section on delivery areas" value={instruction} maxLength={500} onChange={(e) => setInstruction(e.target.value)} aria-label="Edit instruction" />
                  <Button type="submit" variant="secondary" className="shrink-0" disabled={!!job || dirty || !instruction.trim()}>Apply</Button>
                </form>
                <div className="grid gap-2 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
                  <div className="flex gap-2">
                    <select className="field h-10 min-w-0 flex-1 text-sm" value={tone} onChange={(e) => setTone(e.target.value)} aria-label="Tone">{TONE_OPTIONS.map((t) => <option key={t}>{t}</option>)}</select>
                    <Button variant="ghost" className="shrink-0" disabled={!!job || dirty} onClick={() => startJob("transform", { transform: "tone", tone, blockIds }, "Changing tone")}>Change tone</Button>
                  </div>
                  <div className="flex gap-2">
                    <select className="field h-10 min-w-0 flex-1 text-sm" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Translate to">{Object.entries(LANGUAGES).filter(([k]) => k !== data.language).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                    <Button variant="ghost" className="shrink-0" disabled={!!job} onClick={() => startJob("translate", { targetLanguage: lang }, "Translating")}><Languages size={15} aria-hidden />Translate</Button>
                  </div>
                </div>
                {dirty && <p className="text-[13px] text-[var(--warning)]">Save your edits before using AI tools.</p>}
              </Card>
            )}
            {data.type === "brainstorm" && doc && canEdit && <IdeasPanel workspaceId={workspaceId} brandId={brandId} contentId={contentId} doc={doc} />}
            {SEO_TYPES.has(data.type) && <SeoPanel base={base} contentId={contentId} doc={doc} editable={editable} dirty={dirty} onDocChange={setDoc} />}
          </div>

          {/* how it will look, whether it is ready, and getting it out */}
          <div className="flex min-w-0 flex-col gap-4">
            {doc && !isImage && (() => {
              const cols = (kitInfo.data?.kit.facts["visual.colors"]?.value ?? []) as Array<{ hex: string; role: string }>;
              const shown = previewId ? files[previewId] : undefined;
              return <PlatformPreview doc={doc} channel={data.channel} type={data.type} brandName={kitInfo.data?.brand.name ?? "Brand"} primary={cols.find((c) => c.role === "primary")?.hex} accent={cols.find((c) => c.role === "accent")?.hex}
                image={previewUrl && !previewVideo ? { src: previewUrl, alt: shown?.alt_text ?? shown?.title ?? "Exported design" } : undefined}
                video={previewUrl && previewVideo ? <VideoPlayer src={previewUrl} poster={previewPoster} label={shown?.title ?? "the video"} className="max-h-96" /> : undefined}
                mediaNote={attachable ? "No picture or video yet. Add one under Images and video." : undefined} />;
            })()}
            <Checklist report={v?.validation_report ?? null} dirty={dirty} />

            <Card className="flex flex-col gap-3">
              <Title icon={<ClipboardCheck />}>Approval</Title>
              {pending ? (
                canDecide ? (
                  <>
                    <textarea className="field min-h-20 py-2.5 text-sm leading-relaxed" placeholder="Comment (required to request changes)" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Review comment" />
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => decide("approved", "Approved.")}><Check size={16} aria-hidden />Approve</Button>
                      <Button variant="secondary" onClick={() => decide("changes_requested", "Changes requested.")}>Request changes</Button>
                      <Button variant="ghost" onClick={() => decide("rejected", "Rejected.")}>Reject</Button>
                    </div>
                  </>
                ) : <p className="flex items-center gap-2 rounded-[10px] bg-[var(--accent-soft)] px-3 py-2.5 text-sm text-[var(--text)]"><Clock size={16} aria-hidden className="shrink-0 text-[var(--accent-ink)]" />Waiting for review.</p>
              ) : data.status === "approved" ? <p className="flex items-start gap-2 rounded-[10px] bg-[color-mix(in_srgb,var(--success)_11%,var(--surface))] px-3 py-2.5 text-sm"><CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--success)]" />Approved. Any new edit sends it back to draft.</p>
                : canEdit && v ? (
                  <>
                    <Button className="w-full" disabled={dirty || !v.validation_report?.passed} onClick={() => run(() => api(`${base}/content/${contentId}/submit`, { method: "POST", body: "{}" }), "Submitted for review.")}><Send size={16} aria-hidden />Submit for approval</Button>
                    {!v.validation_report?.passed && <p className="text-[13px] text-[var(--text-muted)]">Fix the checklist errors first.</p>}
                    {v.validation_report?.passed && dirty && <p className="text-[13px] text-[var(--text-muted)]">Save your edits first.</p>}
                  </>
                ) : null}
              {data.approvals.filter((a) => a.status !== "pending").length > 0 && (
                <ul className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-3">
                  {data.approvals.filter((a) => a.status !== "pending").slice(0, 3).map((a) => (
                    <li key={a.id} className="text-[13px] text-[var(--text-muted)]">{a.status.replace("_", " ")}{a.comment ? `: “${a.comment}”` : ""} · {a.decided_at ? new Date(a.decided_at).toLocaleString() : ""}</li>
                  ))}
                </ul>
              )}
            </Card>

            {isPage
              ? v && <LandingPageCard workspaceId={workspaceId} brandId={brandId} contentId={contentId} status={data.status} version={v.version} hasButton={!!v.body?.doc?.blocks.some((b) => b.kind === "cta" && b.text.trim())} dirty={dirty} canPublish={["owner", "admin", "editor"].includes(role)} />
              : <PublishPanel workspaceId={workspaceId} brandId={brandId} contentId={contentId} contentType={data.type} title={data.title} canPublish={["owner", "admin", "editor"].includes(role)} />}

            {canEdit && !isImage && v && otherChannels.length > 0 && (
              <Card className="flex flex-col gap-2.5">
                <h3 className="font-display text-[17px] font-medium leading-tight">Other channels</h3>
                <p className="text-[13px] leading-relaxed text-[var(--text-muted)]">Copies this saved version into its own draft, checked against that channel&apos;s limits. Edit, approve and schedule it separately.</p>
                <div className="flex flex-wrap gap-1.5">
                  {otherChannels.map((c) => (
                    <Button key={c} variant="secondary" size="sm" disabled={dirty} onClick={() => void api<{ id: string }>(`${base}/content/${contentId}/adapt`, { method: "POST", body: JSON.stringify({ channel: c }) })
                      .then((r) => router.push(`${B}/content/${r.id}`))
                      .catch((e: Error) => setMsg({ err: true, text: e.message }))}><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c) }} />{channelName(c)}</Button>
                  ))}
                </div>
                {dirty && <p className="text-[13px] text-[var(--warning)]">Save your edits before copying.</p>}
              </Card>
            )}
            {canEdit && <ProjectSelect workspaceId={workspaceId} brandId={brandId} contentId={contentId} value={data.project_id ?? null} onChanged={() => void reload()} />}

            {v?.origin === "ai" || v?.model ? <Feedback workspaceId={workspaceId} brandId={brandId} contentId={contentId} /> : null}

            <Card className="flex flex-col gap-3">
              <Title icon={<History />}>History</Title>
              {versions.loading && !versions.data ? <div className="space-y-2"><Skeleton className="h-5" /><Skeleton className="h-5 w-2/3" /></div> : (
                <ul className="-mx-1 flex max-h-64 flex-col overflow-auto text-sm">
                  {versions.data?.data.map((x) => (
                    <li key={x.id} className={cn("flex items-center justify-between gap-2 rounded-[8px] px-2 py-1.5", x.version === v?.version && "bg-[var(--surface-2)]")}>
                      <span className="min-w-0"><span className="tabular font-medium">v{x.version}</span><span className="text-[var(--text-muted)]"> · {x.origin === "human" ? "you" : x.transform ? x.transform.replace(/[:@]/g, " ") : "AI"}{x.validation_report && !x.validation_report.passed ? " · needs fixes" : ""}</span></span>
                      {editable && x.version !== v?.version && <button type="button" className="shrink-0 rounded-[6px] px-1.5 py-0.5 text-[13px] font-medium text-[var(--accent-ink)] hover:underline" onClick={() => run(() => api(`${base}/content/${contentId}/restore/${x.version}`, { method: "POST" }), `Restored v${x.version}.`)}>Restore</button>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {v && (
              <details className="group rounded-[16px] bg-[var(--surface)] p-5 text-sm shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium [&::-webkit-details-marker]:hidden">How this was made<ChevronDown size={16} aria-hidden className="text-[var(--text-subtle)] transition-transform duration-[var(--dur)] group-open:rotate-180" /></summary>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                  <dt className="text-[var(--text-muted)]">Model</dt><dd className="break-words">{v.model ?? "—"}</dd>
                  <dt className="text-[var(--text-muted)]">Template</dt><dd className="break-words">{v.prompt_template ?? "—"}</dd>
                  <dt className="text-[var(--text-muted)]">Brand Kit</dt><dd>{v.brand_context_version ? `v${v.brand_context_version}` : "—"}</dd>
                  <dt className="text-[var(--text-muted)]">Knowledge cited</dt><dd>{v.source_chunk_ids?.length ?? 0} passage(s)</dd>
                  <dt className="text-[var(--text-muted)]">Credits</dt><dd className="tabular">{v.credits_cost ?? 0}</dd>
                </dl>
                {v.prompt && <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-[10px] bg-[var(--surface-2)] p-3 text-xs leading-relaxed">{v.prompt}</pre>}
              </details>
            )}
            {canEdit && <Button variant="ghost" className="self-start" onClick={() => run(() => api(`${base}/content/${contentId}/${data.status === "archived" ? "unarchive" : "archive"}`, { method: "POST" }), data.status === "archived" ? "Restored." : "Archived.")}>{data.status === "archived" ? <ArchiveRestore size={16} aria-hidden /> : <Archive size={16} aria-hidden />}{data.status === "archived" ? "Restore from archive" : "Archive"}</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
