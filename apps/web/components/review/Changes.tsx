"use client";
import { useState } from "react";
import type { BlockDiff, DocDiff } from "@arcatic/core";
import { GitCompareArrows, Quote } from "lucide-react";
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
    <li className="flex flex-col gap-1.5 rounded-[12px] bg-[var(--bg)] p-3.5 shadow-[inset_0_0_0_1px_var(--border)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--text-muted)]">{KIND_LABEL[block.kind] ?? block.kind}</span>
        <Badge tone={STATUS[block.status].tone}>{STATUS[block.status].label}</Badge>
      </div>
      <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
        {/* underline and strike-through carry the meaning, not colour alone; screen readers get the words */}
        {block.segments.map((s, i) => s.op === "add" ? <ins key={i} className="rounded-[4px] bg-[color-mix(in_srgb,var(--success)_16%,transparent)] px-0.5 underline decoration-[var(--success)] underline-offset-2 [del+&]:ml-1"><span className="sr-only">added: </span>{s.text}</ins>
          : s.op === "del" ? <del key={i} className="rounded-[4px] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] px-0.5 text-[var(--text-muted)]"><span className="sr-only">removed: </span>{s.text}</del>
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
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><GitCompareArrows size={17} /></span>
        <h3 className="font-display text-[17px] font-medium leading-tight">What changed</h3>
      </div>
      {!baseline ? <p className="text-sm text-[var(--text-muted)]">First review: there is no earlier decision to compare with.</p> : (
        <>
          <p className="text-sm text-[var(--text-muted)]">
            Compared with version {baseline.version}, which {baseline.reviewer_name ?? "a reviewer"} {DECISION[baseline.decision] ?? baseline.decision} on {new Date(baseline.decided_at).toLocaleDateString()}.
          </p>
          {baseline.comment && <blockquote className="flex gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] px-3.5 py-2.5 text-sm leading-relaxed"><Quote size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" /><span className="min-w-0 break-words">{baseline.comment}</span></blockquote>}
          {!diff && <p className="text-sm">These two versions can’t be compared as text. Open the draft to look at them.</p>}
          {nothing && <p className="text-sm font-medium">Nothing changed since then.</p>}
          {diff?.moved && <p className="text-sm">The blocks were put in a different order.</p>}
          {otherChanges.map((o) => <p key={o} className="text-sm">{OTHER[o] ?? o}</p>)}
          {diff && changed.length > 0 && <ul className="flex flex-col gap-2.5">{(all ? filled : changed).map((b) => <Block key={b.id} block={b} />)}</ul>}
          {diff && changed.length > 0 && same > 0 && (
            <Button variant="ghost" size="sm" className="self-start px-2!" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Hide unchanged parts" : `Show ${same} unchanged ${same === 1 ? "part" : "parts"}`}</Button>
          )}
        </>
      )}
    </Card>
  );
}
