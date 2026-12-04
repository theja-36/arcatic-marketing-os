"use client";
import Link from "next/link";
import { useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, channelName, type ContentDoc, type DocDiff } from "@arcatic/core";
import { ArrowUpRight, Check, Undo2 } from "lucide-react";
import { Badge, Button, Card, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Checklist } from "@/components/content/Checklist";
import { PlatformPreview } from "@/components/content/PlatformPreview";
import { VideoPlayer } from "@/components/media/VideoPlayer";
import type { Version } from "@/components/content/types";
import { useSignedUrl } from "@/lib/media";
import { channelDot } from "@/lib/channels";
import { Changes, type Baseline } from "./Changes";
import { Design, Files, type ReviewDesign, type ReviewFile } from "./Visuals";

type Detail = {
  approval: { id: string; status: string; comment: string | null; created_at: string; due_at: string | null; decided_at: string | null; requested_by_name: string | null; reviewer_name: string | null };
  item: { id: string; title: string | null; type: string; channel: string | null; language: string };
  version: { version: number; doc: ContentDoc | null; validation_report: Version["validation_report"] };
  baseline: Baseline | null; diff: DocDiff | null; otherChanges: string[];
  files: { now: ReviewFile[]; before: ReviewFile[] | null }; design: ReviewDesign | null;
  history: Array<{ id: string; status: string; comment: string | null; decided_at: string; reviewer_name: string | null; version: number | null }>;
  current: boolean; canDecide: boolean; blocked: string | null;
};
export type Decision = "approved" | "changes_requested" | "rejected";
export const DECIDED_LABEL: Record<string, string> = { approved: "Approved", changes_requested: "Changes requested", rejected: "Rejected" };

export function Submission({ workspaceId, brandId, base, contentBase, approvalId, onDecided }: { workspaceId: string; brandId: string; base: string; contentBase: string; approvalId: string; onDecided: (decision: Decision, title: string) => void }) {
  const { data, error, reload } = useApi<Detail>(`${base}/approvals/${approvalId}`);
  const kit = useApi<{ brand: { name: string }; kit: { facts: Record<string, { value: unknown } | undefined> } }>(`${base}/kit`);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const lead = data?.files.now.find((f) => (f.kind === "image" || f.kind === "video") && f.status === "ready");
  const leadUrl = useSignedUrl(workspaceId, lead?.id, { enabled: !!lead });
  const leadPoster = useSignedUrl(workspaceId, lead?.id, { poster: true, enabled: lead?.kind === "video" && !!lead.metadata?.poster_path });

  if (error) return <p role="alert" className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)]">This submission couldn’t be opened: {error}</p>;
  if (!data || data.approval.id !== approvalId) return (
    <div aria-busy="true" aria-label="Opening the submission" className="flex flex-col gap-4">
      <Skeleton className="h-7 w-2/3" /><Skeleton className="h-5 w-48" /><Skeleton className="h-40 rounded-[16px]" /><Skeleton className="h-72 rounded-[16px]" />
    </div>
  );
  const { approval: a, item, version } = data;
  const title = item.title ?? "Untitled";
  const def = CONTENT_TYPE_DEFS[item.type as keyof typeof CONTENT_TYPE_DEFS];
  const colours = (kit.data?.kit.facts["visual.colors"]?.value ?? []) as Array<{ hex: string; role: string }>;

  async function decide(decision: Decision) {
    if (decision !== "approved" && !comment.trim()) return setProblem("Say what needs to change, then choose again.");
    setBusy(true);
    setProblem(undefined);
    try {
      await api(`${base}/approvals/${a.id}/decide`, { method: "POST", body: JSON.stringify({ decision, comment: comment.trim() || undefined }) });
      onDecided(decision, title);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The decision wasn’t saved.");
      void reload();
    } finally {
      setBusy(false);
    }
  }

  const decidedTone = a.status === "approved" ? "success" : a.status === "changes_requested" ? "warning" : "danger";

  return (
    <article aria-label={title} className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <h2 className="min-w-0 break-words font-display text-[24px] font-medium leading-tight tracking-[-0.01em]">{title}</h2>
          <Link className={buttonClass("secondary", "sm")} href={`${contentBase}/${item.id}`}>Open draft<ArrowUpRight size={14} aria-hidden /></Link>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.channel && <span className="inline-flex h-6 items-center gap-1.5 rounded-[7px] bg-[var(--surface-2)] px-2 text-xs font-medium text-[var(--text-muted)]"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(item.channel) }} />{channelName(item.channel)}</span>}
          <Badge>{def?.label ?? item.type}</Badge>
          <Badge>{LANGUAGES[item.language as keyof typeof LANGUAGES] ?? item.language}</Badge>
        </div>
        <p className="text-[13px] text-[var(--text-muted)]">
          Version {version.version}, submitted{a.requested_by_name ? ` by ${a.requested_by_name}` : ""} {new Date(a.created_at).toLocaleString()}
          {a.due_at ? ` · due ${new Date(a.due_at).toLocaleDateString()}` : ""}
        </p>
      </header>

      <Changes key={a.id} baseline={data.baseline} diff={data.diff} otherChanges={data.otherChanges} />

      {version.doc && def?.category !== "image" && (
        <PlatformPreview doc={version.doc} channel={item.channel} type={item.type} brandName={kit.data?.brand.name ?? "Brand"} primary={colours.find((c) => c.role === "primary")?.hex} accent={colours.find((c) => c.role === "accent")?.hex}
          image={lead?.kind === "image" && leadUrl ? { src: leadUrl, alt: lead.alt_text ?? lead.title ?? "Attached image" } : undefined}
          video={lead?.kind === "video" && leadUrl ? <VideoPlayer src={leadUrl} poster={leadPoster} label={lead.title ?? "the video"} className="max-h-96" /> : undefined}
          mediaNote={data.files.now.length ? "See Files to be published below." : "This version has no image or video."} />
      )}
      {data.design && <Design key={`design-${a.id}`} workspaceId={workspaceId} brandId={brandId} design={data.design} version={version.version} baselineVersion={data.baseline?.version ?? null} />}
      <Files workspaceId={workspaceId} now={data.files.now} before={data.files.before} version={data.baseline?.version ?? null} />
      {(!version.doc || def?.category === "image") && !data.design?.now && !data.files.now.length && <Card><p className="text-sm text-[var(--text-muted)]">There is nothing to preview here. Open the draft to see it before deciding.</p></Card>}
      <Checklist report={version.validation_report} dirty={false} passedTitle="Checklist passed" />

      <Card className={cn("flex flex-col gap-3", a.status === "pending" && data.canDecide && "shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-2)]")}>
        <div>
          <h3 className="font-display text-[17px] font-medium leading-tight">Decision</h3>
          {a.status === "pending" && data.canDecide && <p className="mt-1 text-[13px] text-[var(--text-muted)]">Approve it as it is, or say what needs to change and send it back.</p>}
        </div>
        {a.status !== "pending" ? (
          <div className="flex items-start gap-2.5">
            <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--${decidedTone})` }} />
            <p className="text-sm leading-relaxed">
              {DECIDED_LABEL[a.status] ?? a.status.replace("_", " ")}{a.reviewer_name ? ` by ${a.reviewer_name}` : ""}{a.decided_at ? ` on ${new Date(a.decided_at).toLocaleString()}` : ""}
              {a.comment ? `: “${a.comment}”` : "."}
            </p>
          </div>
        ) : data.canDecide ? (
          <>
            <textarea className="field min-h-24 py-2.5 text-sm leading-relaxed" aria-label="Review comment" aria-invalid={problem && !comment.trim() ? true : undefined} placeholder="Comment (required to request changes or reject)" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void decide("approved")}><Check size={16} aria-hidden />Approve</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void decide("changes_requested")}><Undo2 size={16} aria-hidden />Request changes</Button>
              <Button variant="ghost" className="sm:ml-auto" disabled={busy} onClick={() => void decide("rejected")}>Reject</Button>
            </div>
          </>
        ) : <p className="text-sm text-[var(--text-muted)]">{data.blocked}</p>}
        {problem && <p role="alert" className="text-[13px] text-[var(--danger)]">{problem}</p>}
      </Card>

      {data.history.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h3 className="font-display text-[17px] font-medium leading-tight">Earlier decisions</h3>
          <ol className="flex flex-col gap-3 border-l border-[var(--border-strong)] pl-4">
            {data.history.map((h) => (
              <li key={h.id} className="relative text-sm">
                <span aria-hidden className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full shadow-[0_0_0_3px_var(--surface)]" style={{ background: h.status === "approved" ? "var(--success)" : h.status === "changes_requested" ? "var(--warning)" : "var(--danger)" }} />
                <span className="font-medium">{DECIDED_LABEL[h.status] ?? h.status}</span>
                <span className="text-[var(--text-muted)]">{h.version ? ` · version ${h.version}` : ""}{h.reviewer_name ? ` · ${h.reviewer_name}` : ""} · {new Date(h.decided_at).toLocaleDateString()}</span>
                {h.comment && <p className="mt-0.5 break-words text-[var(--text-muted)]">{h.comment}</p>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </article>
  );
}
