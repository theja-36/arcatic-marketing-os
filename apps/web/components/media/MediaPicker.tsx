"use client";
import { useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Button, EmptyState, Input, Segmented, Skeleton, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { Spot } from "@/components/art/Spots";
import { MediaThumb } from "./MediaThumb";

const KIND_LABEL: Record<string, string> = { "": "All", image: "Images", video: "Videos", audio: "Audio" };

/** Modal file chooser over the media library (ready files only). */
export function MediaPicker({ workspaceId, kinds, multiple, title, onPick, onClose, brandId, exclude }: {
  workspaceId: string; kinds: Array<"image" | "video" | "audio">; multiple?: boolean; title: string;
  /** only this brand's files and ones shared by the workspace */
  brandId?: string;
  /** files already chosen elsewhere */
  exclude?: string[];
  onPick: (assets: MediaAsset[]) => void; onClose: () => void;
}) {
  const [kind, setKind] = useState<string>(kinds.length === 1 ? kinds[0]! : "");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<MediaAsset[]>([]);
  const params = new URLSearchParams({ limit: "60", ...(kind && { kind }), ...(q && { q }) });
  const { data, loading } = useApi<{ data: MediaAsset[] }>(`/workspaces/${workspaceId}/media?${params}`);
  const rows = (data?.data ?? []).filter((a) => a.status === "ready" && (kinds as string[]).includes(a.kind) && (!brandId || !a.brand_id || a.brand_id === brandId) && !exclude?.includes(a.id));
  const toggle = (a: MediaAsset) => {
    if (!multiple) return onPick([a]);
    setPicked((p) => (p.some((x) => x.id === a.id) ? p.filter((x) => x.id !== a.id) : [...p, a]));
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--overlay)] p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pop flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[20px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)] sm:max-h-[88vh] sm:rounded-[20px]">
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
          <h2 className="font-display text-xl font-medium leading-snug">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}><X size={16} aria-hidden />Close</Button>
        </div>
        <div className="flex flex-col gap-2 px-5 pb-4 sm:flex-row sm:items-center sm:px-6">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
            <Input placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search media" className="pl-9" />
          </div>
          {kinds.length > 1 && (
            <Segmented label="Kind" value={kind} onChange={setKind} className="self-start sm:self-auto"
              options={["", ...kinds].map((k) => ({ value: k, label: KIND_LABEL[k] ?? k }))} />
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto border-t border-[var(--border)] bg-[var(--bg)] p-4 sm:p-5">
          {loading && !data ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-32 rounded-[12px]" />)}</div>
          ) : !loading && rows.length === 0 ? (
            <EmptyState compact art={<Spot name="photos" />} title="Nothing to choose yet" body={`No ready ${kinds.join(" / ")} files. Upload some in the media library first.`} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {rows.map((a) => {
                const i = picked.findIndex((x) => x.id === a.id);
                return (
                  <button key={a.id} type="button" onClick={() => toggle(a)} aria-pressed={multiple ? i >= 0 : undefined}
                    className={cn("group relative flex flex-col gap-1.5 rounded-[14px] p-1.5 text-left transition-[background-color,box-shadow] duration-[var(--dur)] ease-[var(--ease)]",
                      i >= 0 ? "bg-[var(--accent-soft)] shadow-[inset_0_0_0_2px_var(--accent)]" : "hover:bg-[var(--surface)] hover:shadow-[inset_0_0_0_1px_var(--border-strong)]")}>
                    <MediaThumb workspaceId={workspaceId} asset={a} className="h-24 w-full sm:h-28" />
                    <span className="truncate px-0.5 text-[13px]">{a.title}</span>
                    {i >= 0 && <span className="tabular absolute left-3 top-3 grid h-6 min-w-6 place-items-center rounded-full bg-[var(--accent)] px-1.5 text-xs font-medium text-[var(--accent-fg)] shadow-[0_0_0_2px_var(--surface)]">{i + 1}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {multiple && (
          <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] px-5 py-3 sm:px-6">
            <span className="text-[13px] text-[var(--text-muted)]">{picked.length} selected (in order)</span>
            <Button disabled={!picked.length} onClick={() => onPick(picked)}><Check size={16} aria-hidden />Add</Button>
          </div>
        )}
      </div>
    </div>
  );
}
