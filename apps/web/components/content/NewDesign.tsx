"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Image as ImageIcon, TriangleAlert } from "lucide-react";
import { SIZE_PRESETS, TEMPLATE_FIELDS, VISUAL_TEMPLATES, layoutsFor, type SizePreset, type VisualTemplate } from "@arcatic/core";
import { Badge, Button, Card, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { MediaPicker } from "@/components/media/MediaPicker";
import { MediaThumb } from "@/components/media/MediaThumb";
import { Spot } from "@/components/art/Spots";

const labelCls = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)]";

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
    <label className={labelCls}>{label}
      <Input value={words[key]} maxLength={max} placeholder={placeholder} required={key === "headline"} onChange={(e) => setWords((w) => ({ ...w, [key]: e.target.value }))} />
    </label>
  );

  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start gap-4">
        <Spot name="palette" className="hidden h-[72px] w-[100px] shrink-0 sm:block" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[20px] font-medium leading-tight">Design it yourself</h2>
            <Badge tone="success">no AI needed</Badge>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">A graphic, cover, thumbnail, profile picture or sticker in your Brand Kit&apos;s colours and fonts. Your words are checked against its rules; you can move and edit them before exporting.</p>
        </div>
      </div>
      {needsKit && (
        <p role="status" className="flex gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] px-3.5 py-2.5 text-sm">
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>Approve a Brand Kit version first: the design takes its colours and rules. <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/kit`}>Open the Brand Kit</Link></span>
        </p>
      )}
      <form onSubmit={go} className="flex flex-1 flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>Size
            <select className="field h-10" value={preset} onChange={(e) => setPreset(e.target.value as SizePreset)}>
              {Object.entries(SIZE_PRESETS).map(([k, s]) => <option key={k} value={k}>{s.label} · {s.w}×{s.h}</option>)}
            </select>
          </label>
          <label className={labelCls}>Layout
            <select className="field h-10" value={template} onChange={(e) => setLayout(e.target.value as VisualTemplate)}>
              {layouts.map((k) => <option key={k} value={k}>{VISUAL_TEMPLATES[k]}</option>)}
            </select>
          </label>
          {text("headline", preset === "sticker" ? "Words on the sticker" : badge ? "Brand name or initials" : template === "quote-card" ? "Quote or tip" : "Headline", 120, badge ? "Used if the Brand Kit has no logo" : "Roast day is Tuesday")}
          {wants.subhead && text("subhead", template === "quote-card" ? "Who said it (optional)" : "Supporting line (optional)", 200, "")}
          {wants.cta && text("cta", "Button text (optional)", 40, "Order a bag")}
        </div>
        {wants.photo && (
          <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-[var(--bg)] p-3">
            {photo ? <MediaThumb workspaceId={workspaceId} asset={photo} className="h-14 w-14 rounded-[10px]" /> : <span aria-hidden className="grid h-14 w-14 place-items-center rounded-[10px] border border-dashed border-[var(--border-strong)] text-[var(--text-subtle)]"><ImageIcon size={18} /></span>}
            <span className="min-w-0 flex-1 text-[13px] text-[var(--text-muted)]">{photo ? photo.title : "This layout needs a photo from your media library."}</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => setPicking(true)}>{photo ? "Change photo" : "Choose photo"}</Button>
          </div>
        )}
        <div className="mt-auto"><Button type="submit" disabled={busy || !ready}>{busy ? "Creating…" : "Create design"}</Button></div>
      </form>
      {picking && <MediaPicker workspaceId={workspaceId} brandId={brandId} kinds={["image"]} title="Choose a photo" onPick={([a]) => { setPhoto(a); setPicking(false); }} onClose={() => setPicking(false)} />}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
    </Card>
  );
}
