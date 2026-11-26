"use client";
import Link from "next/link";
import { useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, channelName, type ContentDoc, type DocDiff } from "@arcatic/core";
import { Badge, Button, Card } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Checklist } from "@/components/content/Checklist";
import { PlatformPreview } from "@/components/content/PlatformPreview";
import { VideoPlayer } from "@/components/media/VideoPlayer";
import type { Version } from "@/components/content/types";
import { useSignedUrl } from "@/lib/media";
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

  if (error) return <p role="alert" className="text-sm text-[var(--danger)]">This submission couldn’t be opened: {error}</p>;
  if (!data || data.approval.id !== approvalId) return <p className="text-sm text-[var(--text-muted)]">Loading…</p>;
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

  return (
    <article aria-label={title} className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
          <Link className="text-sm font-medium text-[var(--accent)] underline-offset-2 hover:underline" href={`${contentBase}/${item.id}`}>Open draft</Link>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge>{def?.label ?? item.type}</Badge>
          {item.channel && <Badge>{channelName(item.channel)}</Badge>}
          <Badge>{LANGUAGES[item.language as keyof typeof LANGUAGES] ?? item.language}</Badge>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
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
      {(!version.doc || def?.category === "image") && !data.design?.now && !data.files.now.length && <Card><p className="text-sm">There is nothing to preview here. Open the draft to see it before deciding.</p></Card>}
      <Checklist report={version.validation_report} dirty={false} passedTitle="✓ Checklist passed" />

      <Card className="flex flex-col gap-2">
        <h3 className="font-semibold">Decision</h3>
        {a.status !== "pending" ? (
          <p className="text-sm">
            {DECIDED_LABEL[a.status] ?? a.status.replace("_", " ")}{a.reviewer_name ? ` by ${a.reviewer_name}` : ""}{a.decided_at ? ` on ${new Date(a.decided_at).toLocaleString()}` : ""}
            {a.comment ? `: “${a.comment}”` : "."}
          </p>
        ) : data.canDecide ? (
          <>
            <textarea className="min-h-20 rounded-md border border-[var(--border)] bg-[var(--surface)] p-2 text-sm" aria-label="Review comment" placeholder="Comment (required to request changes or reject)" maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => void decide("approved")}>Approve</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void decide("changes_requested")}>Request changes</Button>
              <Button variant="ghost" disabled={busy} onClick={() => void decide("rejected")}>Reject</Button>
            </div>
          </>
        ) : <p className="text-sm text-[var(--text-muted)]">{data.blocked}</p>}
        {problem && <p role="alert" className="text-sm text-[var(--danger)]">{problem}</p>}
      </Card>

      {data.history.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h3 className="font-semibold">Earlier decisions</h3>
          <ul className="flex flex-col gap-2">
            {data.history.map((h) => (
              <li key={h.id} className="text-sm">
                <span className="font-medium">{DECIDED_LABEL[h.status] ?? h.status}</span>
                <span className="text-[var(--text-muted)]">{h.version ? ` · version ${h.version}` : ""}{h.reviewer_name ? ` · ${h.reviewer_name}` : ""} · {new Date(h.decided_at).toLocaleDateString()}</span>
                {h.comment && <p className="break-words">{h.comment}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </article>
  );
}
