"use client";
import { useEffect, useRef, useState } from "react";
import { Download, TriangleAlert } from "lucide-react";
import type { Scene } from "@arcatic/core";
import { Button } from "@arcatic/ui";
import { api } from "@/lib/api";
import { canvasMeasure, fontStack, missingFonts } from "@/lib/fonts";
import { boxFromText, textFrame } from "@/lib/scene-geometry";
import { uploadFile } from "@/lib/upload";

/**
 * Fabric.js canvas for a scene. Text is editable in place; boxes can be moved and resized.
 * Changes flow back into the scene (fractions of the canvas) so validation and re-layout keep working.
 */
export function VisualEditor({ scene, workspaceId, brandId, readOnly, maxWidth = 520, onChange, onExported }: {
  scene: Scene; workspaceId: string; brandId: string; readOnly: boolean; maxWidth?: number; onChange: (s: Scene) => void; onExported: (assetId: string) => void;
}) {
  const el = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<import("fabric").Canvas | null>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  // drawn to the width there is room for, so a phone shows the whole design
  const host = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = host.current!;
    // small changes (a scrollbar) don't redraw: that would end a text edit
    const seen = new ResizeObserver(() => setRoom((was) => (Math.abs(el.clientWidth - was) > 8 ? el.clientWidth : was)));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const displayW = Math.min(maxWidth, room || maxWidth);
  const scale = displayW / scene.width;

  useEffect(() => {
    let disposed = false;
    (async () => {
      if (!room) return;
      const fabric = await import("fabric");
      await canvasRef.current?.dispose();
      if (disposed || !el.current) return;
      const s = sceneRef.current;
      const c = new fabric.Canvas(el.current, { width: s.width * scale, height: s.height * scale, selection: !readOnly, backgroundColor: s.background.transparent ? undefined : s.background.color });
      canvasRef.current = c;
      c.setZoom(scale);
      // Fabric 7 places objects by their centre; a scene's boxes are measured from the top-left corner
      const TL = { originX: "left", originY: "top" } as const;
      // fonts must be ready before the first draw: Fabric remembers the widths it measured
      const texts = s.layers.flatMap((l) => (l.type === "text" ? [l] : []));
      await Promise.all(texts.map((l) => document.fonts?.load(`${l.fontWeight} ${l.fontSize}px "${l.fontFamily}"`, l.text).catch(() => undefined)));
      if (disposed) return;
      setMissing(missingFonts(texts.map((l) => l.fontFamily), canvasMeasure()));
      const url = async (assetId: string) => (await api<{ url: string }>(`/workspaces/${workspaceId}/media/${assetId}/url`)).url;

      if (s.background.imageAssetId) {
        try {
          const img = await fabric.FabricImage.fromURL(await url(s.background.imageAssetId), { crossOrigin: "anonymous" });
          const k = Math.max(s.width / img.width!, s.height / img.height!);
          img.set({ ...TL, left: (s.width - img.width! * k) / 2, top: (s.height - img.height! * k) / 2, scaleX: k, scaleY: k, selectable: false, evented: false });
          c.add(img);
        } catch { /* missing image is reported by validation */ }
        if (s.background.overlay) c.add(new fabric.Rect({ ...TL, left: 0, top: 0, width: s.width, height: s.height, fill: s.background.overlay.color, opacity: s.background.overlay.opacity, selectable: false, evented: false }));
      }
      // only what the scene stores can be changed here: text moves and re-wraps, a logo moves
      const SIDES_ONLY = { tl: false, tr: false, bl: false, br: false, mt: false, mb: false, mtr: false };
      const pills = new Map<string, import("fabric").Rect>();
      for (const l of s.layers) {
        const box = { ...TL, left: l.x * s.width, top: l.y * s.height, width: l.w * s.width, height: l.h * s.height };
        if (l.type === "rect") {
          const round = (l.radius ?? 0) * Math.min(box.width, box.height) / 2;   // radius 1 on a square is a circle
          c.add(new fabric.Rect({ ...box, fill: l.fill, opacity: l.opacity, rx: round, ry: round, selectable: false, evented: false }));
        }
        if (l.type === "image" && l.assetId) {
          try {
            const img = await fabric.FabricImage.fromURL(await url(l.assetId), { crossOrigin: "anonymous" });
            const k = Math.max(box.width / img.width!, box.height / img.height!);
            img.set({ ...TL, left: box.left, top: box.top, scaleX: k, scaleY: k, selectable: false, clipPath: new fabric.Rect({ ...TL, left: box.left, top: box.top, width: box.width, height: box.height, absolutePositioned: true }) });
            c.add(img);
          } catch { /* reported by validation */ }
        }
        if (l.type === "logo" && (l.assetId || l.url)) {
          try {
            const img = await fabric.FabricImage.fromURL(l.assetId ? await url(l.assetId) : l.url!, { crossOrigin: "anonymous" });
            const k = Math.min(box.width / img.width!, box.height / img.height!);
            img.set({ ...TL, left: box.left, top: box.top, scaleX: k, scaleY: k, selectable: !readOnly, evented: !readOnly, hasControls: false });
            (img as unknown as { layerId: string }).layerId = l.id;
            c.add(img);
          } catch { /* skip */ }
        }
        if (l.type === "text") {
          if (l.fill) {
            const pill = new fabric.Rect({ ...box, fill: l.fill, rx: (l.radius ?? 0) * box.height / 2, ry: (l.radius ?? 0) * box.height / 2, selectable: false, evented: false });
            pills.set(l.id, pill);
            c.add(pill);
          }
          const t = new fabric.Textbox(l.text, {
            ...TL, ...textFrame(l, s),
            fontSize: l.fontSize, fontFamily: fontStack(l.fontFamily), fontWeight: l.fontWeight, fill: l.color, textAlign: l.align, lineHeight: 1.15, editable: !readOnly, selectable: !readOnly,
          });
          (t as unknown as { layerId: string }).layerId = l.id;
          t.setControlsVisibility(SIDES_ONLY);
          c.add(t);
        }
      }
      // a button's background follows its text while it is dragged or re-wrapped
      const follow = (o: { layerId?: string; left: number; top: number; width: number }) => {
        const pill = o.layerId ? pills.get(o.layerId) : undefined;
        const l = sceneRef.current.layers.find((x) => x.id === o.layerId);
        if (!pill || l?.type !== "text") return;
        const size = sceneRef.current;
        const b = boxFromText(l, o, size);
        pill.set({ left: b.x * size.width, top: b.y * size.height, width: b.w * size.width });
        pill.setCoords();
      };
      c.on("object:moving", (e) => follow(e.target as unknown as Parameters<typeof follow>[0]));
      c.on("object:resizing", (e) => follow(e.target as unknown as Parameters<typeof follow>[0]));
      c.on("object:modified", (e) => {
        const o = e.target as unknown as { layerId?: string; left: number; top: number; width: number; text?: string } | undefined;
        if (!o?.layerId) return;
        follow(o);
        const cur = sceneRef.current;
        onChange({ ...cur, exportAssetId: null, layers: cur.layers.map((l) => {
          if (l.id !== o.layerId) return l;
          if (l.type === "text") return { ...l, ...boxFromText(l, o, cur), text: o.text ?? l.text };
          return { ...l, x: Math.min(1, Math.max(0, o.left / cur.width)), y: Math.min(1, Math.max(0, o.top / cur.height)) };
        }) });
      });
      c.on("text:changed", (e) => {
        const o = e.target as unknown as { layerId?: string; text: string };
        const cur = sceneRef.current;
        if (o.layerId) onChange({ ...cur, exportAssetId: null, layers: cur.layers.map((l) => (l.id === o.layerId && l.type === "text" ? { ...l, text: o.text } : l)) });
      });
      c.requestRenderAll();
    })();
    return () => {
      disposed = true;
    };
    // re-render when the layout (not just text) changes
  }, [scene.template, scene.preset, scene.background.imageAssetId, workspaceId, readOnly, scale, !room]);  // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => void canvasRef.current?.dispose(), []);

  // JPEG is accepted by every channel (Instagram takes nothing else); PNG only when transparency must survive
  const format = scene.background.transparent ? "png" : "jpeg";

  async function exportImage() {
    const c = canvasRef.current;
    if (!c) return;
    setBusy(true);
    setErr("");
    try {
      c.discardActiveObject();
      // the nudge keeps a size like 399.9999 from being cut to 399 pixels
      const blob = await c.toBlob({ format, quality: 0.95, multiplier: (1 + 1e-9) / scale, enableRetinaScaling: false });
      if (!blob) throw new Error("Could not render the image.");
      const asset = await uploadFile(workspaceId, new File([blob], `${scene.preset}.${format === "jpeg" ? "jpg" : "png"}`, { type: `image/${format}` }), brandId);
      onExported(asset.id);
    } catch (e) {
      setErr((e as Error).message.includes("tainted") ? "An image couldn't be loaded for export (storage CORS). Check the media bucket's CORS settings." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={host} className="flex w-full min-w-0 flex-col gap-2.5 [contain:inline-size]">
      <div className="overflow-hidden rounded-[10px] border border-[var(--border)] shadow-[var(--shadow-1)]" style={{ width: scene.width * scale, background: "repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 50% / 16px 16px" }}>
        <canvas ref={el} />
      </div>
      <p className="tabular text-xs text-[var(--text-subtle)]">{scene.width}×{scene.height}px{readOnly ? "" : " · double-click text to edit · drag to move"}</p>
      {missing.length > 0 && <p className="flex gap-1.5 text-[13px] text-[var(--warning)]" role="note"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{missing.join(", ")} {missing.length > 1 ? "aren't" : "isn't"} available on this device, so another font is drawn here and in the exported image.</span></p>}
      {!readOnly && <div><Button variant="secondary" onClick={exportImage} disabled={busy}><Download size={16} aria-hidden />{busy ? "Exporting…" : scene.exportAssetId ? "Export again" : `Export ${format.toUpperCase()} to media`}</Button></div>}
      {err && <p className="text-[13px] text-[var(--danger)]">{err}</p>}
    </div>
  );
}
