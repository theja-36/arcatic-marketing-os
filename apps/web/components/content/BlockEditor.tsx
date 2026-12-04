"use client";
import dynamic from "next/dynamic";
import { isRichBlock, nextBlockId, parseInline, type Block, type ContentDoc, type DocIssue } from "@arcatic/core";
import { CircleX, Lock, LockOpen, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button, Skeleton, cn } from "@arcatic/ui";
import { KIND_LABEL } from "./types";

// loaded only for the drafts that can carry formatting
const RichField = dynamic(() => import("./RichField"), { ssr: false, loading: () => <div className="flex flex-col gap-2 py-1.5"><Skeleton className="h-8 w-40" /><Skeleton className="h-12" /></div> });

/**
 * Block editor: each block is edited in place; locking a block protects it from regeneration.
 * Blocks you change become "yours" when saved.
 */
export function BlockEditor({ doc, type, onChange, issues, selected, onSelect, readOnly, phone }: {
  doc: ContentDoc; type?: string; onChange: (d: ContentDoc) => void; issues: DocIssue[]; selected: Set<string>; onSelect: (s: Set<string>) => void; readOnly: boolean;
  /** phone screens: text large enough not to zoom on focus, and no selecting or locking (both are for regeneration) */
  phone?: boolean;
}) {
  const set = (id: string, patch: Partial<Block>) => onChange({ ...doc, blocks: doc.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const canAddParagraph = doc.blocks.some((b) => b.kind === "paragraph" || b.kind === "body" || b.kind === "tweet");
  const addKind = doc.blocks.find((b) => b.kind === "tweet") ? "tweet" : doc.blocks.find((b) => b.kind === "paragraph") ? "paragraph" : "body";
  // a post with nothing to type in would be stuck: a video can always get a caption, anything else a first block
  const missing = type === "video" ? (doc.blocks.some((b) => b.kind === "caption") ? null : "caption") : doc.blocks.length ? null : "body";
  return (
    <div className="flex flex-col gap-3">
      {doc.blocks.map((b) => {
        const blockIssues = issues.filter((i) => i.blockId === b.id);
        const options = (b.meta?.options as string[] | undefined)?.filter((o) => o !== b.text);
        const rich = !!type && isRichBlock(type, b.kind);
        const name = KIND_LABEL[b.kind] ?? b.kind;
        const picked = selected.has(b.id);
        return (
          <div key={b.id} className={cn("group/block rounded-[14px] bg-[var(--surface)] px-4 pb-3 pt-3 transition-shadow duration-[var(--dur)] focus-within:shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-2)]", phone && "[&_.ProseMirror]:text-base [&_button]:min-h-9",
            blockIssues.some((i) => i.severity === "error") ? "shadow-[inset_0_0_0_1.5px_var(--danger),var(--shadow-1)]" : picked ? "shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-1)]" : "shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]")}>
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs">
              {!readOnly && !phone && <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" aria-label={`Select ${KIND_LABEL[b.kind] ?? b.kind}`} checked={picked} onChange={(e) => { const n = new Set(selected); if (e.target.checked) n.add(b.id); else n.delete(b.id); onSelect(n); }} />}
              <span className="text-[13px] font-medium text-[var(--text)]">{KIND_LABEL[b.kind] ?? b.kind}{b.meta?.slide ? ` ${b.meta.slide}` : b.meta?.index ? ` ${b.meta.index}` : b.meta?.scene ? ` ${b.meta.scene}` : ""}</span>
              <Badge tone={b.origin === "human" ? "accent" : "neutral"}>{b.origin === "human" ? "yours" : "AI"}</Badge>
              {b.locked && <Badge tone="warning">locked</Badge>}
              <span className="tabular ml-auto text-[var(--text-subtle)]">{[...new Intl.Segmenter().segment(rich ? parseInline(b.text).map((r) => r.text).join("") : b.text)].length} chars</span>
            </div>
            {rich ? (
              <RichField value={b.text} onChange={(text) => set(b.id, { text })} label={name} readOnly={readOnly} />
            ) : (
              <textarea
                disabled={readOnly}
                className={cn("-mx-2 block min-h-12 w-[calc(100%+1rem)] resize-y rounded-[10px] border bg-transparent px-2 py-1.5 leading-relaxed text-[var(--text)] outline-none transition-[border-color,box-shadow,background-color] duration-[var(--dur)] placeholder:text-[var(--text-subtle)] hover:bg-[var(--bg)] focus:border-[var(--accent)] focus:bg-transparent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)] disabled:cursor-default disabled:hover:bg-transparent",
                  phone ? "border-[var(--border)] text-base" : "border-transparent text-[15px]")}
                rows={Math.min(12, Math.max(phone ? 2 : 1, Math.ceil(b.text.length / (phone ? 36 : 80))))}
                value={b.text}
                onChange={(e) => set(b.id, { text: e.target.value })}
                aria-label={name}
              />
            )}
            {options?.length ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--text-subtle)]">Alternatives:</span>
                {options.map((o) => <button key={o} type="button" disabled={readOnly} className="rounded-[8px] bg-[var(--surface-2)] px-2.5 py-1 text-left text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] disabled:opacity-60" onClick={() => set(b.id, { text: o })}>{o}</button>)}
              </div>
            ) : null}
            {blockIssues.map((i) => <p key={i.message} className={cn("mt-1.5 flex gap-1.5 text-[13px]", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{i.severity === "error" ? <CircleX size={14} aria-hidden className="mt-0.5 shrink-0" /> : <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />}{i.message}</p>)}
            {!readOnly && (
              <div className="mt-1.5 flex gap-1 text-xs">
                {!phone && <button type="button" className="inline-flex items-center gap-1 rounded-[7px] px-1.5 py-1 text-[var(--text-subtle)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]" onClick={() => set(b.id, { locked: !b.locked })}>{b.locked ? <LockOpen size={13} aria-hidden /> : <Lock size={13} aria-hidden />}{b.locked ? "Unlock" : "Lock (keep when regenerating)"}</button>}
                <button type="button" className="inline-flex items-center gap-1 rounded-[7px] px-1.5 py-1 text-[var(--text-subtle)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]" onClick={() => onChange({ ...doc, blocks: doc.blocks.filter((x) => x.id !== b.id) })}><Trash2 size={13} aria-hidden />Remove</button>
              </div>
            )}
          </div>
        );
      })}
      {!readOnly && missing && (
        <div><Button variant="soft" size="sm" onClick={() => onChange({ ...doc, blocks: [{ id: nextBlockId(doc), kind: missing, text: "", origin: "human" }, ...doc.blocks] })}><Plus size={15} aria-hidden />Add {KIND_LABEL[missing]?.toLowerCase()}</Button></div>
      )}
      {!readOnly && !missing && canAddParagraph && (
        <div><Button variant="ghost" size="sm" onClick={() => onChange({ ...doc, blocks: [...doc.blocks, { id: nextBlockId(doc), kind: addKind, text: "", origin: "human" }] })}><Plus size={15} aria-hidden />Add {KIND_LABEL[addKind]?.toLowerCase()}</Button></div>
      )}
    </div>
  );
}
