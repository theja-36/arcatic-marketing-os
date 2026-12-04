"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronRight, CircleX, Film, Images } from "lucide-react";
import { EXPORT_PRESETS, type ExportPreset } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select } from "@arcatic/ui";
import { api } from "@/lib/api";
import { formatDuration, type MediaAsset } from "@/lib/media";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { MediaPicker } from "@/components/media/MediaPicker";

type Project = { id: string; title: string; export_preset: ExportPreset; status: string; duration_ms: number; revision: number; rendered_revision: number | null; content_item_id: string | null; updated_at: string };
const tone = (s: string) => (s === "rendered" ? "success" : s === "rendering" ? "accent" : s === "failed" ? "danger" : "neutral");

/** A tiny frame in the video's own shape, so a reel and a landscape video read differently at a glance. */
function Frame({ preset }: { preset: ExportPreset }) {
  const p = EXPORT_PRESETS[preset];
  const r = p ? p.width / p.height : 1;
  const w = r >= 1 ? 30 : Math.round(30 * r), h = r >= 1 ? Math.round(30 / r) : 30;
  return (
    <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[var(--surface-2)]">
      <span className="grid place-items-center rounded-[4px] bg-[var(--art-door)] text-white" style={{ width: w, height: h }}><Film size={12} /></span>
    </span>
  );
}

export default function Videos() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const { data, error, loading } = useApi<{ data: Project[] }>(`${base}/video-projects`);
  const [title, setTitle] = useState("");
  const [preset, setPreset] = useState<ExportPreset>("instagram-reel");
  const [picked, setPicked] = useState<MediaAsset[]>([]);
  const [picking, setPicking] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const p = await api<Project>(`${base}/video-projects`, { method: "POST", body: JSON.stringify({ title, preset, assetIds: picked.map((a) => a.id) }) });
      router.push(`/w/${workspaceId}/b/${brandId}/videos/${p.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const list = data?.data ?? [];
  return (
    <div>
      <PageHeader title="Videos" art={<Spot name="clapper" />}
        description="Combine your clips, product photos, logo, text and music into a branded video sized for each platform." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 lg:self-start">
          <CardHeader title="New video" description="Name it, pick a size, and open the editor." />
          <form className="flex flex-col gap-4" onSubmit={create}>
            <Field label="Title" htmlFor="video-title">
              <Input id="video-title" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali offer reel" />
            </Field>
            <Field label="Format" htmlFor="video-format">
              <Select id="video-format" value={preset} onChange={(e) => setPreset(e.target.value as ExportPreset)}>
                {Object.entries(EXPORT_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label} · {p.width}×{p.height}{p.maxSeconds ? ` · up to ${p.maxSeconds}s` : ""}</option>)}
              </Select>
            </Field>
            <div className="flex flex-col gap-2 rounded-[12px] bg-[var(--bg)] p-3 sm:flex-row sm:items-center">
              <Button type="button" variant="secondary" onClick={() => setPicking(true)}><Images size={16} aria-hidden />Choose clips &amp; images</Button>
              <span className="text-[13px] text-[var(--text-muted)]">{picked.length ? `${picked.length} file(s), in this order` : "Optional: you can add clips in the editor."}</span>
            </div>
            {err && <p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{err}</p>}
            <div><Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create and open editor"}</Button></div>
          </form>
        </Card>

        <div className="min-w-0 lg:col-span-7">
          {error ? (
            <Card><p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />Your videos couldn&apos;t be loaded: {error}. Reload the page to try again.</p></Card>
          ) : loading && !data ? (
            <Card className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><div aria-hidden className="skeleton h-11 w-11 shrink-0" /><div aria-hidden className="skeleton h-4 flex-1" /><div aria-hidden className="skeleton h-6 w-20" /></div>)}</Card>
          ) : list.length === 0 ? (
            <EmptyState art={<Spot name="clapper" />} title="No videos yet" body="Combine your clips, product photos, logo, text and music into a branded video sized for each platform." />
          ) : (
            <Card className="p-2 sm:p-2">
              <ul className="divide-y divide-[var(--border)]">
                {list.map((p, i) => (
                  <li key={p.id} className={i < 6 ? "rise" : undefined} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                    <Link href={`/w/${workspaceId}/b/${brandId}/videos/${p.id}`} className="group flex items-center gap-3 rounded-[12px] px-3 py-3 transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                      <Frame preset={p.export_preset} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{p.title}</span>
                        <span className="tabular block truncate text-xs text-[var(--text-subtle)]">{EXPORT_PRESETS[p.export_preset]?.label} · {formatDuration(p.duration_ms)}</span>
                      </span>
                      <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                        <Badge tone={tone(p.status)}>{p.status === "rendered" && p.rendered_revision !== p.revision ? "edited since render" : p.status}</Badge>
                        {p.content_item_id && <Badge tone="accent">sent to content</Badge>}
                      </span>
                      <ChevronRight size={16} aria-hidden className="hidden shrink-0 text-[var(--text-subtle)] transition-transform duration-[var(--dur)] group-hover:translate-x-0.5 sm:block" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      {picking && <MediaPicker workspaceId={workspaceId} kinds={["video", "image"]} multiple title="Choose clips and images" onClose={() => setPicking(false)} onPick={(a) => { setPicked(a); setPicking(false); }} />}
    </div>
  );
}
