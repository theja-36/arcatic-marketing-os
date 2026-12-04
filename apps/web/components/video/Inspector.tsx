"use client";
import { useState } from "react";
import {
  moveClip, moveOverlay, removeAudio, removeClip, removeOverlay, setClipAudio, trimClip, updateAudio, updateOverlay,
  type Timeline,
} from "@arcatic/core";
import { ArrowLeft, ArrowRight, BringToFront, Film, Image as ImageIcon, MousePointerClick, Music, SendToBack, Shapes, Stamp, Trash2, Type } from "lucide-react";
import { Button } from "@arcatic/ui";
import type { Selection } from "./TimelineStrip";

type Apply = (fn: (t: Timeline) => Timeline) => void;

const sec = (ms: number) => Math.round(ms / 100) / 10;
function Num({ label, value, onChange, min = 0, max, step = 0.1, suffix = "s" }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  // The box keeps what is being typed until you leave it: rewriting it mid-number (an empty box, "3.") throws keys away.
  const [typing, setTyping] = useState<string>();
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs">
      <span className="text-[var(--text-muted)]">{label}{suffix ? ` (${suffix})` : ""}</span>
      <input type="number" className="field field-sm tabular" value={typing ?? value} min={min} max={max} step={step} onBlur={() => setTyping(undefined)}
        onChange={(e) => { const text = e.target.value; setTyping(text); if (text !== "" && Number.isFinite(Number(text))) onChange(Number(text)); }} />
    </label>
  );
}
const Row = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-x-2 gap-y-3">{children}</div>;
/** The panel's title: what is selected, with its kind's icon. */
const Head = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <h3 className="flex items-center gap-2 font-display text-[17px] font-medium leading-tight">
    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-[var(--surface-2)] text-[var(--text-muted)] [&_svg]:size-4">{icon}</span>
    {children}
  </h3>
);
const Note = ({ children }: { children: React.ReactNode }) => <p className="text-xs leading-relaxed text-[var(--text-subtle)]">{children}</p>;
const Check = ({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: React.ReactNode }) => (
  <label className="flex min-h-6 cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{children}</label>
);
const Range = ({ label, value, min, max, onChange, disabled }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean }) => (
  <label className="flex flex-col gap-1 text-xs">
    <span className="flex justify-between text-[var(--text-muted)]">{label}<span className="tabular text-[var(--text)]">{Math.round(value * 100)}%</span></span>
    <input type="range" min={min} max={max} step={0.05} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="h-6 w-full" />
  </label>
);
const Actions = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">{children}</div>;
const Color = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <label className="flex items-center justify-between gap-2 text-xs"><span className="text-[var(--text-muted)]">{label}</span><input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-12 cursor-pointer rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] p-0.5" /></label>
);

export function Inspector({ t, selection, apply, onSelect, onPickImage }: { t: Timeline; selection: Selection; apply: Apply; onSelect: (s: Selection) => void; onPickImage: (overlayId: string) => void }) {
  if (!selection) {
    return (
      <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]"><MousePointerClick size={20} /></span>
        <p className="font-display text-[17px] font-medium">Nothing selected</p>
        <p className="text-sm text-[var(--text-muted)]">Select a clip, overlay or audio track on the timeline to edit it. Drag overlays on the preview to move them.</p>
      </div>
    );
  }

  if (selection.type === "clip") {
    const i = t.clips.findIndex((c) => c.id === selection.id);
    const c = t.clips[i];
    if (!c) return null;
    return (
      <div className="flex flex-col gap-3">
        <Head icon={c.kind === "video" ? <Film /> : <ImageIcon />}>Clip {i + 1} · {c.kind === "video" ? "video" : "image"}</Head>
        {c.kind === "video" ? (
          <>
            <Row>
              <Num label="Start in source" value={sec(c.inMs)} max={sec(c.outMs) - 0.2} onChange={(v) => apply((t) => trimClip(t, c.id, v * 1000, c.outMs))} />
              <Num label="End in source" value={sec(c.outMs)} max={c.sourceDurationMs ? sec(c.sourceDurationMs) : undefined} onChange={(v) => apply((t) => trimClip(t, c.id, c.inMs, v * 1000))} />
            </Row>
            <Note>Source is {sec(c.sourceDurationMs ?? 0)}s; using {sec(c.outMs - c.inMs)}s.</Note>
          </>
        ) : (
          <Num label="Show for" value={sec(c.outMs - c.inMs)} min={0.2} max={60} onChange={(v) => apply((t) => trimClip(t, c.id, 0, v * 1000))} />
        )}
        <label className="flex items-center justify-between gap-3 text-xs"><span className="text-[var(--text-muted)]">Framing</span>
          <select className="field field-sm w-auto" value={c.fit} onChange={(e) => apply((t) => ({ ...t, clips: t.clips.map((x) => (x.id === c.id ? { ...x, fit: e.target.value as "cover" | "contain" } : x)) }))}>
            <option value="cover">Fill frame (crop)</option><option value="contain">Fit whole (bars)</option>
          </select>
        </label>
        <Check checked={c.fadeIn} onChange={(v) => apply((t) => ({ ...t, clips: t.clips.map((x) => (x.id === c.id ? { ...x, fadeIn: v } : x)) }))}>Fade in</Check>
        {c.kind === "video" && (c.hasAudio ? (
          <div className="flex flex-col gap-2">
            <Check checked={c.muted} onChange={(v) => apply((t) => setClipAudio(t, c.id, { muted: v }))}>Mute this clip&apos;s sound</Check>
            <Range label="Clip volume" min={0} max={2} value={c.volume} disabled={c.muted} onChange={(v) => apply((t) => setClipAudio(t, c.id, { volume: v }))} />
          </div>
        ) : <Note>This clip has no sound.</Note>)}
        <Actions>
          <Button variant="secondary" size="sm" disabled={i === 0} onClick={() => apply((t) => moveClip(t, c.id, i - 1))}><ArrowLeft size={14} aria-hidden />Earlier</Button>
          <Button variant="secondary" size="sm" disabled={i === t.clips.length - 1} onClick={() => apply((t) => moveClip(t, c.id, i + 1))}>Later<ArrowRight size={14} aria-hidden /></Button>
          <Button variant="ghost" size="sm" className="ml-auto hover:text-[var(--danger)]" onClick={() => { apply((t) => removeClip(t, c.id)); onSelect(undefined); }}><Trash2 size={14} aria-hidden />Remove</Button>
        </Actions>
      </div>
    );
  }

  if (selection.type === "overlay") {
    const i = t.overlays.findIndex((x) => x.id === selection.id);
    const o = t.overlays[i];
    if (!o) return null;
    const set = (patch: Parameters<typeof updateOverlay>[2]) => apply((t) => updateOverlay(t, o.id, patch));
    const pct = (v: number) => Math.round(v * 1000) / 10;
    return (
      <div className="flex flex-col gap-3">
        <Head icon={o.kind === "text" ? <Type /> : o.kind === "logo" ? <Stamp /> : o.kind === "image" ? <ImageIcon /> : <Shapes />}>{o.kind === "rect" ? "Shape" : o.kind === "text" ? "Text" : o.kind === "logo" ? "Logo" : "Image"} overlay</Head>
        {o.kind === "text" && (
          <>
            <label className="flex flex-col gap-1 text-xs"><span className="text-[var(--text-muted)]">Text (any language)</span>
              <textarea className="field min-h-20 py-2 text-sm leading-relaxed" maxLength={500} value={o.text ?? ""} onChange={(e) => set({ text: e.target.value })} /></label>
            <Row>
              <Num label="Size" suffix="px" step={2} min={8} max={400} value={o.fontSize ?? 64} onChange={(v) => set({ fontSize: v })} />
              <label className="flex flex-col gap-1 text-xs"><span className="text-[var(--text-muted)]">Weight</span>
                <select className="field field-sm" value={o.fontWeight ?? "700"} onChange={(e) => set({ fontWeight: e.target.value as "400" })}>
                  <option value="400">Regular</option><option value="600">Semibold</option><option value="700">Bold</option><option value="800">Extra bold</option>
                </select></label>
            </Row>
            <Row>
              <label className="flex flex-col gap-1 text-xs"><span className="text-[var(--text-muted)]">Font</span><input className="field field-sm" value={o.fontFamily ?? ""} placeholder="Brand font" onChange={(e) => set({ fontFamily: e.target.value || undefined })} /></label>
              <label className="flex flex-col gap-1 text-xs"><span className="text-[var(--text-muted)]">Align</span>
                <select className="field field-sm" value={o.align ?? "center"} onChange={(e) => set({ align: e.target.value as "center" })}>
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select></label>
            </Row>
            <Color label="Text colour" value={o.color ?? "#FFFFFF"} onChange={(v) => set({ color: v })} />
            <Check checked={!!o.fill} onChange={(v) => set({ fill: v ? "#000000" : undefined })}>Background box</Check>
            {o.fill && <Color label="Box colour" value={o.fill} onChange={(v) => set({ fill: v })} />}
          </>
        )}
        {o.kind === "rect" && <Color label="Fill" value={o.fill ?? "#000000"} onChange={(v) => set({ fill: v })} />}
        {(o.kind === "image" || o.kind === "logo") && <Button variant="secondary" size="sm" className="self-start" onClick={() => onPickImage(o.id)}><ImageIcon size={14} aria-hidden />{o.assetId ? "Change image" : "Choose image"}</Button>}
        <Row>
          <Num label="Appears at" value={sec(o.startMs)} onChange={(v) => set({ startMs: Math.round(v * 1000) })} />
          <Num label="Disappears at" value={sec(o.endMs)} onChange={(v) => set({ endMs: Math.round(v * 1000) })} />
        </Row>
        <Row>
          <Num label="Left" suffix="%" step={1} max={100} value={pct(o.x)} onChange={(v) => set({ x: Math.min(1 - o.w, v / 100) })} />
          <Num label="Top" suffix="%" step={1} max={100} value={pct(o.y)} onChange={(v) => set({ y: Math.min(1 - o.h, v / 100) })} />
          <Num label="Width" suffix="%" step={1} min={1} max={100} value={pct(o.w)} onChange={(v) => set({ w: Math.min(1 - o.x, Math.max(0.01, v / 100)) })} />
          <Num label="Height" suffix="%" step={1} min={1} max={100} value={pct(o.h)} onChange={(v) => set({ h: Math.min(1 - o.y, Math.max(0.01, v / 100)) })} />
        </Row>
        <Range label="Opacity" min={0.05} max={1} value={o.opacity} onChange={(v) => set({ opacity: v })} />
        <Actions>
          <Button variant="secondary" size="sm" disabled={i === t.overlays.length - 1} onClick={() => apply((t) => moveOverlay(t, o.id, i + 1))}><BringToFront size={14} aria-hidden />Bring forward</Button>
          <Button variant="secondary" size="sm" disabled={i === 0} onClick={() => apply((t) => moveOverlay(t, o.id, i - 1))}><SendToBack size={14} aria-hidden />Send back</Button>
          <Button variant="ghost" size="sm" className="hover:text-[var(--danger)]" onClick={() => { apply((t) => removeOverlay(t, o.id)); onSelect(undefined); }}><Trash2 size={14} aria-hidden />Remove overlay</Button>
        </Actions>
        {t.overlays.length > 1 && <Note>Overlays lower in the timeline cover the ones above.</Note>}
      </div>
    );
  }

  const a = t.audio.find((x) => x.id === selection.id);
  if (!a) return null;
  const set = (patch: Parameters<typeof updateAudio>[2]) => apply((t) => updateAudio(t, a.id, patch));
  return (
    <div className="flex flex-col gap-3">
      <Head icon={<Music />}>Audio track</Head>
      <Num label="Starts on the video at" value={sec(a.startMs)} onChange={(v) => set({ startMs: Math.round(v * 1000) })} />
      <Row>
        <Num label="Use from" value={sec(a.inMs)} max={sec(a.outMs) - 0.2} onChange={(v) => set({ inMs: Math.round(v * 1000) })} />
        <Num label="Use until" value={sec(a.outMs)} max={sec(a.sourceDurationMs)} onChange={(v) => set({ outMs: Math.round(v * 1000) })} />
      </Row>
      <Row>
        <Num label="Fade in" value={sec(a.fadeInMs)} max={10} onChange={(v) => set({ fadeInMs: Math.round(v * 1000) })} />
        <Num label="Fade out" value={sec(a.fadeOutMs)} max={10} onChange={(v) => set({ fadeOutMs: Math.round(v * 1000) })} />
      </Row>
      <Range label="Volume" min={0} max={2} value={a.volume} onChange={(v) => set({ volume: v })} />
      <Note>Audio past the end of the video is cut off.</Note>
      <Actions>
        <Button variant="ghost" size="sm" className="hover:text-[var(--danger)]" onClick={() => { apply((t) => removeAudio(t, a.id)); onSelect(undefined); }}><Trash2 size={14} aria-hidden />Remove audio</Button>
      </Actions>
    </div>
  );
}
