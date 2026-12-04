"use client";
import type { CSSProperties, ReactNode } from "react";
import { FileText, FolderOpen, Globe, Lock, MessageSquareQuote, Network, StickyNote, Video } from "lucide-react";
import { Badge, Card, EmptyState, cn } from "@arcatic/ui";
import { channelName } from "@arcatic/core";
import { formatBytes } from "@/lib/upload";
import { Spot } from "@/components/art/Spots";

export type SourceRow = {
  id: string; type: string; title: string; url: string | null; status: string; error: string | null; summary: string | null; tags: string[];
  visibility: string; chunk_count: number; embedded_count: number; byte_size: number | null; duration_ms: number | null; stale: boolean;
  last_ingested_at: string | null; created_at: string; parser: string | null; platform?: string | null;
};

export const TYPE_LABEL: Record<string, string> = { url: "Web page", crawl: "Website", file: "Document", drive: "Google Drive", media: "Video/audio", text: "Note", social_reference: "Social post" };

/** One icon per kind of source, shared by the list, the detail panel and the add form. */
export const TYPE_ICON: Record<string, ReactNode> = {
  url: <Globe />, crawl: <Network />, file: <FileText />, drive: <FolderOpen />, media: <Video />, text: <StickyNote />, social_reference: <MessageSquareQuote />,
};

/** The type icon on a soft tile. */
export function TypeIcon({ type, size = 36, className }: { type: string; size?: number; className?: string }) {
  return (
    <span aria-hidden style={{ width: size, height: size }}
      className={cn("grid shrink-0 place-items-center rounded-[10px] [&_svg]:size-[18px]", className ?? "bg-[var(--surface-2)] text-[var(--text-muted)]")}>
      {TYPE_ICON[type] ?? <FileText />}
    </span>
  );
}

const statusTone = (s: string) => (s === "ready" ? "success" : s === "failed" ? "danger" : s === "stale" ? "warning" : "accent");

export function SourceList({ rows, onOpen, selected, filtered, action }: { rows: SourceRow[]; onOpen: (id: string) => void; selected?: string; filtered?: boolean; action?: ReactNode }) {
  if (!rows.length) {
    return filtered
      ? <Card><EmptyState compact art={<Spot name="magnifier" />} title="Nothing matches this filter" body="Try another title, or show all types." /></Card>
      : <EmptyState art={<Spot name="notebook" />} title="No knowledge yet" body="Add your website, documents, videos or notes. Arcatic uses them to write accurate, on-brand content and shows where each fact came from." action={action} />;
  }
  return (
    <Card className="overflow-hidden p-0">
      <ul className="divide-y divide-[var(--border)]">
        {rows.map((s, i) => {
          const busy = s.status === "processing" || s.status === "pending";
          const meta = [
            `${TYPE_LABEL[s.type] ?? s.type}${s.platform ? ` · ${channelName(s.platform)}` : ""}`,
            s.chunk_count > 0 ? `${s.chunk_count} passages` : "",
            s.chunk_count > 0 && s.embedded_count < s.chunk_count ? "keyword search only" : "",
            s.duration_ms ? `${Math.round(s.duration_ms / 60000)} min` : "",
            s.byte_size ? formatBytes(s.byte_size) : "",
            s.tags.length ? s.tags.join(", ") : "",
          ].filter(Boolean);
          const on = selected === s.id;
          const tile = s.status === "failed" ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]"
            : on ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : undefined;
          return (
            <li key={s.id} className={i < 6 ? "rise" : undefined} style={i < 6 ? ({ "--i": i } as CSSProperties) : undefined}>
              <button type="button" onClick={() => onOpen(s.id)} aria-current={on ? "true" : undefined}
                className={cn("relative flex w-full items-start gap-3.5 px-4 py-3.5 text-left transition-colors duration-[var(--dur)] sm:px-5",
                  on ? "bg-[var(--surface-2)]" : "hover:bg-[var(--surface-2)]")}>
                {on && <span aria-hidden className="absolute inset-y-3 left-0 w-[3px] rounded-r-full bg-[var(--accent)]" />}
                <TypeIcon type={s.type} className={tile} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-[var(--text)]">{s.title}</span>
                    {s.visibility === "private" && <Lock size={13} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />}
                  </span>
                  {s.summary && <span className="line-clamp-2 text-[13px] leading-relaxed text-[var(--text-muted)]">{s.summary}</span>}
                  {s.status === "failed" && s.error && <span className="text-[13px] text-[var(--danger)]">{s.error}</span>}
                  <span className="text-xs text-[var(--text-subtle)]">{meta.join(" · ")}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <Badge tone={statusTone(s.status)}>{busy ? "processing…" : s.status}</Badge>
                  {s.stale && <Badge tone="warning">needs refresh</Badge>}
                  {s.visibility === "private" && <Badge>private</Badge>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
