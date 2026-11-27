"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { SIZE_PRESETS, TEMPLATE_FIELDS, VISUAL_TEMPLATES, layoutsFor, type SizePreset, type VisualTemplate } from "@arcatic/core";
import { Badge, Button, Card, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { MediaPicker } from "@/components/media/MediaPicker";
import { MediaThumb } from "@/components/media/MediaThumb";

const field = "h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm";

/** A graphic from the person's own words, the Brand Kit's colours and a layout. No AI, no credits. */
export function NewDesign({ workspaceId, brandId }: { workspaceId: string; brandId: string }) {
  const brand = useApi<{ active_kit_version_id: string | null; languages: string[] }>(`/workspaces/${workspaceId}/brands/${brandId}`);
  const needsKit = !!brand.data && !brand.data.active_kit_version_id;
  const router = useRouter();
  const [preset, setPreset] = useState<SizePreset>("instagram-square");
  const [layout, setLayout] = useState<VisualTemplate>("bold-headline");
  const [words, setWords] = useState({ headline: "", subhead: "", cta: "" });
  const [photo, setPhoto] = useState<MediaAsset>();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const layouts = layoutsFor(preset);
  const template = layouts.includes(layout) ? layout : layouts[0]!;   // a size change can rule a layout out
  const wants = TEMPLATE_FIELDS[template];
  const badge = template === "profile-badge";
  const ready = !!words.headline.trim() && (!wants.photo || !!photo) && !needsKit && !!brand.data;

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await api<{ id: string }>(`/workspaces/${workspaceId}/brands/${brandId}/content/design`, { method: "POST", body: JSON.stringify({
        title: words.headline.trim(), template, preset, headline: words.headline, language: brand.data!.languages[0] ?? "en",
        ...(wants.subhead && words.subhead.trim() && { subhead: words.subhead }),
        ...(wants.cta && words.cta.trim() && { cta: words.cta }),
        ...(wants.photo && { imageAssetId: photo!.id }),
      }) });
      router.push(`/w/${workspaceId}/b/${brandId}/content/${r.id}`);
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  const text = (key: keyof typeof words, label: string, max: number, placeholder: string) => (
    <label className="flex flex-col gap-1 text-sm">{label}
      <Input value={words[key]} maxLength={max} placeholder={placeholder} required={key === "headline"} onChange={(e) => setWords((w) => ({ ...w, [key]: e.target.value }))} />
    </label>
  );

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2"><ImageIcon size={18} aria-hidden className="text-[var(--accent)]" /><h2 className="font-display text-lg font-semibold">Design it yourself</h2><Badge tone="success">no AI needed</Badge></div>
      <p className="text-sm text-[var(--text-muted)]">A graphic, cover, thumbnail, profile picture or sticker in your Brand Kit&apos;s colours and fonts. Your words are checked against its rules; you can move and edit them before exporting.</p>
      {needsKit && <p role="status" className="text-sm font-medium">Approve a Brand Kit version first: the design takes its colours and rules. <Link className="text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/kit`}>Open the Brand Kit</Link></p>}
      <form onSubmit={go} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">Size
            <select className={field} value={preset} onChange={(e) => setPreset(e.target.value as SizePreset)}>
              {Object.entries(SIZE_PRESETS).map(([k, s]) => <option key={k} value={k}>{s.label} · {s.w}×{s.h}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Layout
            <select className={field} value={template} onChange={(e) => setLayout(e.target.value as VisualTemplate)}>
              {layouts.map((k) => <option key={k} value={k}>{VISUAL_TEMPLATES[k]}</option>)}
            </select>
          </label>
          {text("headline", preset === "sticker" ? "Words on the sticker" : badge ? "Brand name or initials" : template === "quote-card" ? "Quote or tip" : "Headline", 120, badge ? "Used if the Brand Kit has no logo" : "Roast day is Tuesday")}
          {wants.subhead && text("subhead", template === "quote-card" ? "Who said it (optional)" : "Supporting line (optional)", 200, "")}
          {wants.cta && text("cta", "Button text (optional)", 40, "Order a bag")}
        </div>
        {wants.photo && (
          <div className="flex items-center gap-3">
            {photo && <MediaThumb workspaceId={workspaceId} asset={photo} className="h-16 w-16" />}
            <Button type="button" variant="secondary" onClick={() => setPicking(true)}>{photo ? "Change photo" : "Choose photo"}</Button>
            <span className="text-sm text-[var(--text-muted)]">{photo ? photo.title : "This layout needs a photo from your media library."}</span>
          </div>
        )}
        <div><Button type="submit" disabled={busy || !ready}>{busy ? "Creating…" : "Create design"}</Button></div>
      </form>
      {picking && <MediaPicker workspaceId={workspaceId} brandId={brandId} kinds={["image"]} title="Choose a photo" onPick={([a]) => { setPhoto(a); setPicking(false); }} onClose={() => setPicking(false)} />}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
    </Card>
  );
}
