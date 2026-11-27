"use client";
import dynamic from "next/dynamic";
import { isRichBlock, nextBlockId, parseInline, type Block, type ContentDoc, type DocIssue } from "@arcatic/core";
import { Badge, Button, cn } from "@arcatic/ui";
import { KIND_LABEL } from "./types";

// loaded only for the drafts that can carry formatting
const RichField = dynamic(() => import("./RichField"), { ssr: false, loading: () => <p className="min-h-12 p-1 text-sm text-[var(--text-muted)]">Loading editor…</p> });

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
        return (
          <div key={b.id} className={cn("rounded-[var(--radius)] border bg-[var(--surface)] p-3", phone && "[&_.ProseMirror]:text-base [&_button]:min-h-9", blockIssues.some((i) => i.severity === "error") ? "border-[var(--danger)]" : "border-[var(--border)]")}>
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              {!readOnly && !phone && <input type="checkbox" aria-label={`Select ${KIND_LABEL[b.kind] ?? b.kind}`} checked={selected.has(b.id)} onChange={(e) => { const n = new Set(selected); if (e.target.checked) n.add(b.id); else n.delete(b.id); onSelect(n); }} />}
              <span className="font-medium">{KIND_LABEL[b.kind] ?? b.kind}{b.meta?.slide ? ` ${b.meta.slide}` : b.meta?.index ? ` ${b.meta.index}` : b.meta?.scene ? ` ${b.meta.scene}` : ""}</span>
              <Badge tone={b.origin === "human" ? "accent" : "neutral"}>{b.origin === "human" ? "yours" : "AI"}</Badge>
              {b.locked && <Badge tone="warning">locked</Badge>}
              <span className="ml-auto text-[var(--text-muted)]">{[...new Intl.Segmenter().segment(rich ? parseInline(b.text).map((r) => r.text).join("") : b.text)].length} chars</span>
            </div>
            {rich ? (
              <RichField value={b.text} onChange={(text) => set(b.id, { text })} label={name} readOnly={readOnly} />
            ) : (
              <textarea
                disabled={readOnly}
                className={cn("min-h-12 w-full resize-y rounded-md border bg-transparent p-1 focus:border-[var(--border)]", phone ? "border-[var(--border)] text-base" : "border-transparent text-sm")}
                rows={Math.min(12, Math.max(phone ? 2 : 1, Math.ceil(b.text.length / (phone ? 36 : 80))))}
                value={b.text}
                onChange={(e) => set(b.id, { text: e.target.value })}
                aria-label={name}
              />
            )}
            {options?.length ? (
              <div className="mt-1 flex flex-wrap gap-1 text-xs">
                <span className="text-[var(--text-muted)]">Alternatives:</span>
                {options.map((o) => <button key={o} disabled={readOnly} className="rounded bg-[var(--surface-2)] px-2 py-0.5" onClick={() => set(b.id, { text: o })}>{o}</button>)}
              </div>
            ) : null}
            {blockIssues.map((i) => <p key={i.message} className={cn("mt-1 text-xs", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{i.message}</p>)}
            {!readOnly && (
              <div className="mt-1 flex gap-2 text-xs">
                {!phone && <button className="text-[var(--text-muted)] hover:underline" onClick={() => set(b.id, { locked: !b.locked })}>{b.locked ? "Unlock" : "Lock (keep when regenerating)"}</button>}
                <button className="text-[var(--text-muted)] hover:underline" onClick={() => onChange({ ...doc, blocks: doc.blocks.filter((x) => x.id !== b.id) })}>Remove</button>
              </div>
            )}
          </div>
        );
      })}
      {!readOnly && missing && (
        <div><Button variant="ghost" onClick={() => onChange({ ...doc, blocks: [{ id: nextBlockId(doc), kind: missing, text: "", origin: "human" }, ...doc.blocks] })}>Add {KIND_LABEL[missing]?.toLowerCase()}</Button></div>
      )}
      {!readOnly && !missing && canAddParagraph && (
        <div><Button variant="ghost" onClick={() => onChange({ ...doc, blocks: [...doc.blocks, { id: nextBlockId(doc), kind: addKind, text: "", origin: "human" }] })}>Add {KIND_LABEL[addKind]?.toLowerCase()}</Button></div>
      )}
    </div>
  );
}
