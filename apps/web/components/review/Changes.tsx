"use client";
import { useState } from "react";
import type { BlockDiff, DocDiff } from "@arcatic/core";
import { Badge, Button, Card } from "@arcatic/ui";
import { KIND_LABEL } from "@/components/content/types";

export type Baseline = { version: number; decision: string; comment: string | null; decided_at: string; reviewer_name: string | null };

const DECISION: Record<string, string> = { approved: "approved", rejected: "rejected", changes_requested: "sent back for changes" };
const OTHER: Record<string, string> = { design: "The design changed: see Design below.", media: "The files changed: see Files to be published below.", video: "The video changed: see Files to be published below." };
const STATUS: Record<BlockDiff["status"], { label: string; tone: "accent" | "success" | "danger" | "neutral" }> = {
  changed: { label: "changed", tone: "accent" }, added: { label: "added", tone: "success" }, removed: { label: "removed", tone: "danger" }, same: { label: "unchanged", tone: "neutral" },
};

function Block({ block }: { block: BlockDiff }) {
  return (
    <li className="flex flex-col gap-1 border-t border-[var(--border)] pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{KIND_LABEL[block.kind] ?? block.kind}</span>
        <Badge tone={STATUS[block.status].tone}>{STATUS[block.status].label}</Badge>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
        {/* underline and strike-through carry the meaning, not colour alone; screen readers get the words */}
        {block.segments.map((s, i) => s.op === "add" ? <ins key={i} className="rounded-sm bg-[color-mix(in_srgb,var(--success)_16%,transparent)] underline decoration-[var(--success)] [del+&]:ml-1"><span className="sr-only">added: </span>{s.text}</ins>
          : s.op === "del" ? <del key={i} className="rounded-sm bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--text-muted)]"><span className="sr-only">removed: </span>{s.text}</del>
          : <span key={i}>{s.text}</span>)}
      </p>
    </li>
  );
}

/** What changed since the last decision on this draft. */
export function Changes({ baseline, diff, otherChanges }: { baseline: Baseline | null; diff: DocDiff | null; otherChanges: string[] }) {
  const [all, setAll] = useState(false);
  const changed = diff?.blocks.filter((b) => b.status !== "same") ?? [];
  // fields left empty in both versions are not "unchanged parts" anyone needs to see
  const filled = diff?.blocks.filter((b) => b.status !== "same" || b.segments.length > 0) ?? [];
  const same = filled.length - changed.length;
  const nothing = diff && !changed.length && !diff.moved && !otherChanges.length;
  return (
    <Card className="flex flex-col gap-3">
      <h3 className="font-semibold">What changed</h3>
      {!baseline ? <p className="text-sm text-[var(--text-muted)]">First review: there is no earlier decision to compare with.</p> : (
        <>
          <p className="text-sm text-[var(--text-muted)]">
            Compared with version {baseline.version}, which {baseline.reviewer_name ?? "a reviewer"} {DECISION[baseline.decision] ?? baseline.decision} on {new Date(baseline.decided_at).toLocaleDateString()}.
          </p>
          {baseline.comment && <blockquote className="border-l-2 border-[var(--border-strong)] pl-3 text-sm">{baseline.comment}</blockquote>}
          {!diff && <p className="text-sm">These two versions can’t be compared as text. Open the draft to look at them.</p>}
          {nothing && <p className="text-sm font-medium">Nothing changed since then.</p>}
          {diff?.moved && <p className="text-sm">The blocks were put in a different order.</p>}
          {otherChanges.map((o) => <p key={o} className="text-sm">{OTHER[o] ?? o}</p>)}
          {diff && changed.length > 0 && <ul className="flex flex-col gap-3">{(all ? filled : changed).map((b) => <Block key={b.id} block={b} />)}</ul>}
          {diff && changed.length > 0 && same > 0 && (
            <Button variant="ghost" className="h-8 self-start px-2 text-xs" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Hide unchanged parts" : `Show ${same} unchanged ${same === 1 ? "part" : "parts"}`}</Button>
          )}
        </>
      )}
    </Card>
  );
}
