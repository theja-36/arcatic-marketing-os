"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  EXPORT_PRESETS, addAudio, addClip, addOverlay, pictureBox, replaceAudio, setExportPreset, setOverlayImage, splitClip, staleTextOverlays, timelineDuration, updateOverlay, validateTimeline,
  type ExportPreset, type Timeline,
} from "@arcatic/core";
import { ArrowLeft, AudioLines, Check, CircleX, Clapperboard, ExternalLink, Film, Image as ImageIcon, Music, Save, Scissors, Send, Shapes, Sparkles, Stamp, TriangleAlert, Type, Undo2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, PageHeader, Select, Textarea, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useSignedUrl, type MediaAsset } from "@/lib/media";
import { useApi } from "@/lib/use-api";
import { MediaPicker } from "@/components/media/MediaPicker";
import { JobProgress } from "@/components/plan/JobProgress";
import { Inspector } from "@/components/video/Inspector";
import { Stage } from "@/components/video/Stage";
import { TimelineStrip, type Selection } from "@/components/video/TimelineStrip";
import { renderStaleText } from "@/components/video/render-text";
import { LoadFailed } from "@/components/LoadFailed";
import { PageLoading } from "@/components/art/Muggu";
import { confirmAction } from "@/components/shell/Confirm";
import { channelDot, channelLabel } from "@/lib/channels";

type Project = {
  id: string; title: string; export_preset: ExportPreset; status: string; revision: number; rendered_revision: number | null; duration_ms: number;
  preview_asset_id: string | null; output_asset_id: string | null; content_item_id: string | null; last_render_job_id: string | null; timeline: Timeline;
};
type PickFor = { what: "clips" | "image" | "audio" | "replace-audio" } | { what: "overlay-image"; overlayId: string };
const CHANNELS = ["instagram", "facebook", "youtube", "tiktok", "linkedin", "x", "threads"] as const;

function Rendered({ workspaceId, assetId, label }: { workspaceId: string; assetId: string; label: string }) {
  const url = useSignedUrl(workspaceId, assetId);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{label}</span>
        {url && <a className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-ink)] hover:underline" href={url} target="_blank" rel="noreferrer">Open file<ExternalLink size={13} aria-hidden /></a>}
      </div>
      {url ? <video src={url} controls preload="metadata" className="max-h-72 w-full rounded-[12px] bg-black" /> : <div className="skeleton h-40 rounded-[12px]" />}
    </div>
  );
}

export default function VideoEditor() {
  const { workspaceId, brandId, projectId } = useParams<{ workspaceId: string; brandId: string; projectId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const proj = useApi<Project>(`${base}/video-projects/${projectId}`);
  const brand = useApi<{ logo_asset_id: string | null; name: string }>(`/workspaces/${workspaceId}/brands/${brandId}`);
  const [t, setT] = useState<Timeline>();
  const [title, setTitle] = useState("");
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const past = useRef<Timeline[]>([]);
  const lastPush = useRef(0);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selection, setSelection] = useState<Selection>();
  const [pick, setPick] = useState<PickFor>();
  const [job, setJob] = useState<{ id: string; label: string }>();
  const [busy, setBusy] = useState("");
  // `at` shows the message beside the buttons it is about, which are far below the top of the page
  const [msg, setMsg] = useState<{ err?: boolean; text: string; at?: "render" | "send" }>();
  const [send, setSend] = useState({ channel: "instagram" as (typeof CHANNELS)[number], caption: "", hashtags: "" });

  const p = proj.data;
  useEffect(() => {
    if (!p) return;
    setT(p.timeline);
    setTitle(p.title);
    setRevision(p.revision);
    setDirty(false);
    past.current = [];
    if (p.status === "rendering" && p.last_render_job_id) setJob((j) => j ?? { id: p.last_render_job_id!, label: "Rendering final video" });
  }, [p?.id, p?.revision, p?.status]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function apply(fn: (t: Timeline) => Timeline): Timeline | undefined {
    if (!t) return;
    try {
      const next = fn(t);
      if (Date.now() - lastPush.current > 600) past.current = [...past.current.slice(-49), t];
      lastPush.current = Date.now();
      setT(next);
      setDirty(true);
      setMsg(undefined);
      return next;
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    }
  }
  /** Add an overlay (it goes on top) and select it, ready to edit. */
  function add(fn: (t: Timeline) => Timeline) {
    const o = apply(fn)?.overlays.at(-1);
    if (o) setSelection({ type: "overlay", id: o.id });
  }
  function undo() {
    const prev = past.current.pop();
    if (prev) { setT(prev); setDirty(true); lastPush.current = 0; }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key !== "z" || e.shiftKey) return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (proj.error) return <LoadFailed what="This video" message={proj.error} />;
  if (!p || !t) return <PageLoading text="Loading the editor" />;

  const dur = timelineDuration(t);
  const v = validateTimeline(t, { textDrawnOnSave: true });
  const rendering = p.status === "rendering" || !!job;
  const finalCost = Math.max(1, Math.ceil(dur / 60_000)) * 0.5;
  const upToDate = !!p.output_asset_id && p.rendered_revision === revision && !dirty;
  const blocked = v.issues.find((i) => i.severity === "error");

  async function run<T>(label: string, fn: () => Promise<T>, ok?: string, at?: "render" | "send"): Promise<T | undefined> {
    setBusy(label);
    setMsg(undefined);
    try {
      const r = await fn();
      if (ok) setMsg({ text: ok, at });
      return r;
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message, at });
      return undefined;
    } finally {
      setBusy("");
    }
  }

  async function save(at?: "render"): Promise<boolean> {
    setBusy("Saving");
    setMsg(undefined);
    try {
      const withText = await renderStaleText(workspaceId, brandId, t!);
      const res = await api<{ revision: number }>(`${base}/video-projects/${projectId}/timeline`, { method: "PUT", body: JSON.stringify({ revision, timeline: withText, title }) });
      setT(withText);
      setRevision(res.revision);
      setDirty(false);
      setMsg({ text: "Saved.", at });
      return true;
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message, at });
      if (e instanceof ApiError && e.status === 409 && /changed/.test(e.message)
        && await confirmAction({ title: "This video was changed somewhere else", body: "Load the latest version? Your unsaved edits here will be lost.", confirm: "Load the latest", tone: "danger" })) void proj.reload();
      return false;
    } finally {
      setBusy("");
    }
  }

  async function render(mode: "preview" | "final") {
    // saving draws the text, so save first if any of it is still undrawn
    if ((dirty || title !== p!.title || staleTextOverlays(t!).length) && !(await save("render"))) return;
    if (mode === "final" && !(await confirmAction({ title: "Render the final video?", body: `This uses up to ${finalCost} credit(s).`, confirm: "Render final video" }))) return;
    const r = await run("Starting render", () => api<{ job: { id: string } }>(`${base}/video-projects/${projectId}/render`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ mode }) }), undefined, "render");
    if (r) { setJob({ id: r.job.id, label: mode === "final" ? "Rendering final video" : "Rendering preview" }); void proj.reload(); }
  }

  function onPicked(assets: MediaAsset[]) {
    const f = pick;
    setPick(undefined);
    if (!f) return;
    if (f.what === "clips") {
      const skipped = assets.filter((a) => a.kind === "video" && !a.duration_ms).length;
      apply((t) => assets.reduce((acc, a) => (a.kind === "video"
        ? a.duration_ms ? addClip(acc, { assetId: a.id, kind: "video", inMs: 0, outMs: a.duration_ms, sourceDurationMs: a.duration_ms, hasAudio: !!a.metadata?.hasAudio, volume: 1, muted: false, fit: "cover", fadeIn: false }) : acc
        : addClip(acc, { assetId: a.id, kind: "image", inMs: 0, outMs: 3000, sourceDurationMs: null, hasAudio: false, volume: 1, muted: false, fit: "cover", fadeIn: true })), t));
      if (skipped) setMsg({ err: true, text: `${skipped} video(s) are still processing and were skipped.` });
      return;
    }
    const a = assets[0]!;
    if (f.what === "image") {
      add((t) => addOverlay(t, { kind: "image", assetId: a.id, startMs: Math.min(playhead, Math.max(0, dur - 1000)), endMs: Math.max(dur, 1000), ...pictureBox(t, { x: 0.35, y: 0.35, w: 0.3, h: 0.3 }, a, 0.9), opacity: 1 }));
    } else if (f.what === "overlay-image") {
      apply((t) => setOverlayImage(t, f.overlayId, a));
    } else if (!a.duration_ms) {
      setMsg({ err: true, text: "That audio file is still processing." });
    } else if (f.what === "audio") {
      apply((t) => addAudio(t, { assetId: a.id, startMs: playhead >= dur ? 0 : Math.round(playhead), sourceDurationMs: a.duration_ms!, volume: 1, fadeInMs: 0, fadeOutMs: 0 }));
    } else {
      apply((t) => replaceAudio(t, { assetId: a.id, sourceDurationMs: a.duration_ms! }));
    }
  }

  const start = Math.min(Math.round(playhead), Math.max(0, dur - 500));
  const addText = () => add((t) => addOverlay(t, {
    kind: "text", text: "Your message", startMs: start, endMs: start + 3000, x: 0.08, y: 0.72, w: 0.84, h: 0.12, opacity: 1,
    fontSize: Math.round(Math.min(t.width, t.height) * 0.06), fontWeight: "700", color: "#FFFFFF", align: "center",
  }));
  const addLogo = () => {
    if (!brand.data?.logo_asset_id) return setMsg({ err: true, text: "Add a logo to the Brand Kit first, or use “Image” to place any picture." });
    const w = 0.18;
    add((t) => addOverlay(t, { kind: "logo", assetId: brand.data!.logo_asset_id, startMs: 0, endMs: Math.max(dur, 1000), x: 0.78, y: 0.03, w, h: Math.min(0.3, w * (t.width / t.height)), opacity: 1 }));
  };
  const addShape = () => add((t) => addOverlay(t, { kind: "rect", fill: "#000000", startMs: start, endMs: start + 3000, x: 0, y: 0.68, w: 1, h: 0.2, opacity: 0.5 }));
  const note = msg && (
    <p className={cn("flex items-start gap-2 rounded-[10px] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]")} role="status">
      {msg.err ? <CircleX size={16} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}
    </p>
  );
  const status = rendering ? "rendering" : upToDate ? "rendered" : dirty ? "unsaved changes" : "draft";
  const tools: Array<{ label: string; aria: string; icon: React.ReactNode; onClick: () => void }> = [
    { label: "Clips", aria: "Add clips", icon: <Film />, onClick: () => setPick({ what: "clips" }) },
    { label: "Text", aria: "Add text", icon: <Type />, onClick: addText },
    { label: "Image", aria: "Add image", icon: <ImageIcon />, onClick: () => setPick({ what: "image" }) },
    { label: "Logo", aria: "Add logo", icon: <Stamp />, onClick: addLogo },
    { label: "Shape", aria: "Add shape", icon: <Shapes />, onClick: addShape },
    { label: "Audio", aria: "Add audio", icon: <Music />, onClick: () => setPick({ what: "audio" }) },
  ];

  return (
    <div>
      <Link href={`/w/${workspaceId}/b/${brandId}/videos`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]">
        <ArrowLeft size={14} aria-hidden />Videos
      </Link>
      <PageHeader
        title={title.trim() || "Untitled video"}
        description={<span className="tabular">{EXPORT_PRESETS[t.preset].label} · {t.width}×{t.height} · {(dur / 1000).toFixed(1)}s · {t.clips.length} clip{t.clips.length === 1 ? "" : "s"}</span>}
        actions={(
          <>
            <Badge tone={rendering ? "accent" : upToDate ? "success" : dirty ? "warning" : "neutral"}>{status}</Badge>
            <Button variant="secondary" disabled={!!busy || rendering || (!dirty && title === p.title)} onClick={() => void save()}><Save size={16} aria-hidden />{busy === "Saving" ? "Saving…" : "Save"}</Button>
          </>
        )}
      />

      <div className="flex flex-col gap-5">
        {/* what the video is: its name, size and background */}
        <Card className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">Title
            <Input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} aria-label="Title" maxLength={200} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">Format
            <Select value={t.preset} onChange={(e) => apply((t) => setExportPreset(t, e.target.value as ExportPreset))} aria-label="Export format">
              {Object.entries(EXPORT_PRESETS).map(([k, x]) => <option key={k} value={k}>{x.label} · {x.width}×{x.height}</option>)}
            </Select>
          </label>
          <label className="flex items-center gap-2 text-[13px] font-medium sm:h-10">Background
            <input type="color" value={t.background} onChange={(e) => apply((t) => ({ ...t, background: e.target.value.toUpperCase() }))} className="h-10 w-12 cursor-pointer rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] p-1" />
          </label>
        </Card>
        {!msg?.at && note}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* the working surface: tools, stage, timeline */}
          <Card className="min-w-0 overflow-hidden p-0">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] px-3 py-2.5" role="toolbar" aria-label="Editing tools">
              <span className="mr-1 hidden text-[13px] text-[var(--text-subtle)] sm:inline">Add</span>
              {tools.map((x) => (
                <Button key={x.label} variant="ghost" size="sm" className="text-[var(--text)] [&_svg]:size-4 [&_svg]:text-[var(--text-muted)]" aria-label={x.aria} title={x.aria} onClick={x.onClick}>{x.icon}{x.label}</Button>
              ))}
              <span aria-hidden className="mx-1 h-5 w-px bg-[var(--border)]" />
              <Button variant="ghost" size="sm" onClick={() => setPick({ what: "replace-audio" })} disabled={!t.clips.length}><AudioLines size={16} aria-hidden />Replace sound</Button>
              <Button variant="ghost" size="sm" onClick={() => apply((t) => splitClip(t, playhead))} disabled={!t.clips.length}><Scissors size={16} aria-hidden />Split at playhead</Button>
              <Button variant="ghost" size="sm" className="ml-auto" title="Undo (Ctrl+Z)" onClick={undo} disabled={!past.current.length}><Undo2 size={16} aria-hidden />Undo</Button>
            </div>
            <div className="bg-[var(--surface-2)] bg-[radial-gradient(var(--border-strong)_1px,transparent_1.5px)] px-4 py-6 [background-size:18px_18px] sm:px-8 sm:py-8">
              <Stage workspaceId={workspaceId} t={t} playhead={playhead} playing={playing} onPlayhead={setPlayhead} onPlaying={setPlaying}
                selectedId={selection?.type === "overlay" ? selection.id : undefined} onSelect={(id) => setSelection({ type: "overlay", id })}
                onMoveOverlay={(id, x, y) => apply((t) => updateOverlay(t, id, { x, y }))} />
            </div>
            <div className="border-t border-[var(--border)] p-3 sm:p-4">
              <TimelineStrip t={t} playhead={playhead} onPlayhead={(ms) => { setPlaying(false); setPlayhead(ms); }} selection={selection} onSelect={setSelection} />
            </div>
          </Card>

          <div className="flex min-w-0 flex-col gap-5">
            <Card className="p-5"><Inspector key={selection ? `${selection.type}:${selection.id}` : "none"} t={t} selection={selection} apply={apply} onSelect={setSelection} onPickImage={(overlayId) => setPick({ what: "overlay-image", overlayId })} /></Card>

            <Card className="p-5">
              <CardHeader title="Checks" />
              {v.issues.length === 0 ? <p className="flex items-center gap-2 text-sm text-[var(--success)]"><Check size={16} aria-hidden />Ready to render.</p> : (
                <ul className="flex flex-col gap-1">
                  {v.issues.map((i, k) => (
                    <li key={k}>
                      <button type="button" className={cn("-mx-2 flex w-[calc(100%+16px)] items-start gap-2 rounded-[8px] px-2 py-1.5 text-left text-sm transition-colors duration-[var(--dur)] enabled:hover:bg-[var(--surface-2)]", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")} disabled={!i.ref}
                        onClick={() => i.ref && setSelection({ type: t.clips.some((c) => c.id === i.ref) ? "clip" : t.overlays.some((o) => o.id === i.ref) ? "overlay" : "audio", id: i.ref })}>
                        {i.severity === "error" ? <CircleX size={16} aria-label="Error" className="mt-0.5 shrink-0" /> : <TriangleAlert size={16} aria-label="Warning" className="mt-0.5 shrink-0" />}
                        <span>{i.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs leading-relaxed text-[var(--text-subtle)]">Text in Telugu and other scripts is drawn in your browser when you save, so it renders exactly as typed.</p>
            </Card>

            <Card className="p-5">
              <CardHeader title="Render" description={<span className="tabular">{EXPORT_PRESETS[t.preset].label}: {t.width}×{t.height}, {t.fps} fps, H.264 MP4.</span>} />
              <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={!!busy || rendering || !v.passed} onClick={() => void render("preview")}><Sparkles size={16} aria-hidden />Preview (free, low-res)</Button>
                <Button disabled={!!busy || rendering || !v.passed} onClick={() => void render("final")}><Clapperboard size={16} aria-hidden />Final · {finalCost} credit{finalCost === 1 ? "" : "s"}</Button>
              </div>
              {blocked && <p className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />Can&apos;t render yet: {blocked.message}</p>}
              {msg?.at === "render" && note}
              {job && <JobProgress workspaceId={workspaceId} jobId={job.id} label={job.label} onDone={(j) => { setJob(undefined); void proj.reload(); setMsg(j.status === "succeeded" ? { text: job.label === "Rendering preview" ? "Preview ready." : "Final video ready.", at: "render" } : { err: true, text: j.error?.message ?? "Render failed.", at: "render" }); }} />}
              {p.preview_asset_id && <Rendered key={p.preview_asset_id} workspaceId={workspaceId} assetId={p.preview_asset_id} label="Latest preview" />}
              {p.output_asset_id && <Rendered key={p.output_asset_id} workspaceId={workspaceId} assetId={p.output_asset_id} label={upToDate ? "Final video" : "Final video (from an earlier version)"} />}
              </div>
            </Card>

            <Card className="p-5">
              <CardHeader title="Send to content" />
              <div className="flex flex-col gap-3">
              {p.content_item_id && <Link className="text-sm font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/content/${p.content_item_id}`}>Open the post for this video →</Link>}
              {!upToDate ? <p className="text-sm text-[var(--text-muted)]">Render the final video first; it then goes through review and scheduling like any post.</p> : (
                <form className="flex flex-col gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); void run("Sending", () => api<{ contentItemId: string }>(`${base}/video-projects/${projectId}/send-to-content`, { method: "POST", body: JSON.stringify(send) }).then(() => proj.reload()), "Sent. Review the caption and submit it for approval.", "send"); }}>
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: channelDot(send.channel) }} />
                    <Select value={send.channel} onChange={(e) => setSend({ ...send, channel: e.target.value as typeof send.channel })} aria-label="Channel">
                      {CHANNELS.map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}
                    </Select>
                  </div>
                  <Textarea placeholder="Caption" aria-label="Caption" maxLength={5000} value={send.caption} onChange={(e) => setSend({ ...send, caption: e.target.value })} />
                  <Input placeholder="#hashtags" aria-label="Hashtags" value={send.hashtags} onChange={(e) => setSend({ ...send, hashtags: e.target.value })} maxLength={500} />
                  <Button type="submit" disabled={!!busy}><Send size={16} aria-hidden />{p.content_item_id ? "Send again as a new post" : "Send to content"}</Button>
                </form>
              )}
              {msg?.at === "send" && note}
              </div>
            </Card>
          </div>
        </div>
      </div>

      {pick && (
        <MediaPicker workspaceId={workspaceId} onClose={() => setPick(undefined)} onPick={onPicked}
          kinds={pick.what === "clips" ? ["video", "image"] : pick.what === "audio" || pick.what === "replace-audio" ? ["audio"] : ["image"]}
          multiple={pick.what === "clips"}
          title={pick.what === "clips" ? "Add clips and images" : pick.what === "replace-audio" ? "Replace all sound with…" : pick.what === "audio" ? "Add music or voice-over" : "Choose an image"} />
      )}
    </div>
  );
}
