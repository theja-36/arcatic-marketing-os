"use client";
import { useRef, useState } from "react";
import { clipDuration, clipStarts, timelineDuration, type Timeline } from "@arcatic/core";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button, cn } from "@arcatic/ui";

export type Selection = { type: "clip" | "overlay" | "audio"; id: string } | undefined;

const OVERLAY_LABEL = { text: "Text", image: "Image", logo: "Logo", rect: "Shape" } as const;
// lane colours come from the festival palette, dark enough for white labels in both themes
// kinds read apart by fill alone, in ink, paper, highlighter and grey, so they work in light and dark
const LANE = { video: "border border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]", image: "border-[1.5px] border-[var(--ink)] bg-[var(--surface)] text-[var(--text)]", overlay: "bg-[var(--hl)] text-[#141414]", audio: "bg-[var(--text-muted)] text-[var(--bg)]" } as const;
const ON = "z-10 shadow-[0_0_0_2px_var(--surface-2),0_0_0_4px_var(--accent)]";

/** Clips laid end to end, then one lane per overlay and per audio track, with a shared ruler. */
export function TimelineStrip({ t, playhead, onPlayhead, selection, onSelect }: {
  t: Timeline; playhead: number; onPlayhead: (ms: number) => void; selection: Selection; onSelect: (s: Selection) => void;
}) {
  const [pxPerSec, setPx] = useState(40);
  const scroller = useRef<HTMLDivElement>(null);
  const dur = timelineDuration(t);
  const end = Math.max(dur, ...t.overlays.map((o) => o.endMs), ...t.audio.map((a) => a.startMs + a.outMs - a.inMs), 5000);
  const W = Math.ceil((end / 1000) * pxPerSec) + 40;
  const x = (ms: number) => (ms / 1000) * pxPerSec;
  const starts = clipStarts(t);
  const seek = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    onPlayhead(Math.max(0, Math.min(dur, Math.round(((e.clientX - r.left) / pxPerSec) * 1000))));
  };
  const sel = (type: "clip" | "overlay" | "audio", id: string) => selection?.type === type && selection.id === id;
  const block = "absolute top-1 bottom-1 overflow-hidden whitespace-nowrap rounded-[6px] px-1.5 text-left text-xs leading-tight transition-[box-shadow] duration-[var(--dur)] focus-visible:outline-offset-1";
  const ticks = Array.from({ length: Math.floor(end / 1000) + 1 }, (_, s) => s).filter((s) => pxPerSec >= 20 || s % 5 === 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-subtle)]" aria-hidden>
          {([["Video", LANE.video], ["Image", LANE.image], ["Overlay", LANE.overlay], ["Audio", LANE.audio]] as const).map(([l, c]) => (
            <span key={l} className="inline-flex items-center gap-1.5"><span className={cn("h-2 w-2 rounded-[3px]", c)} />{l}</span>
          ))}
        </span>
        <span className="flex items-center gap-0.5">
          <span className="mr-1 text-xs text-[var(--text-muted)]">Zoom</span>
          <Button variant="ghost" size="sm" className="w-8 px-0" onClick={() => setPx((p) => Math.max(10, p / 1.5))} aria-label="Zoom out"><ZoomOut size={16} aria-hidden /></Button>
          <Button variant="ghost" size="sm" className="w-8 px-0" onClick={() => setPx((p) => Math.min(200, p * 1.5))} aria-label="Zoom in"><ZoomIn size={16} aria-hidden /></Button>
        </span>
      </div>
      <div ref={scroller} className="overflow-x-auto rounded-[12px] bg-[var(--surface-2)] shadow-[inset_0_0_0_1px_var(--border)]">
        <div className="relative" style={{ width: W }}>
          <div className="relative h-6 cursor-pointer border-b border-[var(--border)]" onClick={seek} aria-label="Ruler: click to move the playhead">
            {ticks.map((s) => <span key={s} className="tabular absolute top-0 h-full border-l border-[var(--border-strong)] pl-1 text-xs leading-6 text-[var(--text-subtle)]" style={{ left: x(s * 1000) }}>{s}s</span>)}
          </div>
          <div className="relative h-14" aria-label="Clips">
            {t.clips.map((c, i) => (
              <button key={c.id} type="button" onClick={() => onSelect({ type: "clip", id: c.id })}
                className={cn(block, c.kind === "video" ? LANE.video : LANE.image, sel("clip", c.id) && ON)}
                style={{ left: x(starts[i]!) + 1, width: Math.max(4, x(clipDuration(c)) - 2) }}>
                {i + 1}. {c.kind === "video" ? "Video" : "Image"} · {(clipDuration(c) / 1000).toFixed(1)}s{c.muted && c.hasAudio ? " · muted" : ""}
              </button>
            ))}
          </div>
          {t.overlays.map((o) => (
            <div key={o.id} className="relative h-7 border-t border-[var(--border)]">
              <button type="button" onClick={() => onSelect({ type: "overlay", id: o.id })}
                className={cn(block, LANE.overlay, sel("overlay", o.id) && ON)}
                style={{ left: x(o.startMs), width: Math.max(4, x(o.endMs - o.startMs)) }}>
                {OVERLAY_LABEL[o.kind]}{o.kind === "text" && o.text ? `: ${o.text}` : ""}
              </button>
            </div>
          ))}
          {t.audio.map((a) => (
            <div key={a.id} className="relative h-7 border-t border-[var(--border)]">
              <button type="button" onClick={() => onSelect({ type: "audio", id: a.id })}
                className={cn(block, LANE.audio, sel("audio", a.id) && ON)}
                style={{ left: x(a.startMs), width: Math.max(4, x(a.outMs - a.inMs)) }}>
                Audio · {((a.outMs - a.inMs) / 1000).toFixed(1)}s
              </button>
            </div>
          ))}
          <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-[var(--accent)]" style={{ left: x(playhead) }} aria-hidden><span className="absolute -left-[5px] top-0 h-3 w-3 rounded-b-[4px] rounded-t-[2px] bg-[var(--accent)]" /></div>
          {dur > 0 && <div className="pointer-events-none absolute bottom-0 top-6 border-l-2 border-dashed border-[var(--text-subtle)]" style={{ left: x(dur) }} title="Video ends" aria-hidden />}
        </div>
      </div>
    </div>
  );
}
