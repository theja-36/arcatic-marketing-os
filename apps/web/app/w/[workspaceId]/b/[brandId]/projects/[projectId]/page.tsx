"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, CircleX, Pencil, Plus, Repeat2 } from "lucide-react";
import { CONTENT_TYPE_DEFS } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Textarea, buttonClass } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { LoadFailed } from "@/components/LoadFailed";
import { PageLoading } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

type Item = { id: string; type: string; channel: string | null; title: string | null; status: string; source_ref: { title: string } | null; updated_at: string };
type Project = { id: string; name: string; description: string | null; status: string; items: Item[]; runs: Array<{ id: string; status: string; source_ref: { title: string }; created_at: string }> };

const itemTone = (s: string) =>
  (s === "approved" || s === "published" ? "success" : s === "in_review" ? "accent" : s === "changes_requested" ? "warning" : s === "scheduled" ? "info" : s === "failed" ? "danger" : "neutral") as "success" | "accent" | "warning" | "info" | "danger" | "neutral";
const runTone = (s: string) => (s === "succeeded" ? "success" : s === "failed" ? "danger" : s === "partial" ? "warning" : "neutral") as "success" | "danger" | "warning" | "neutral";

export default function ProjectPage() {
  const { workspaceId, brandId, projectId } = useParams<{ workspaceId: string; brandId: string; projectId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const b = `/w/${workspaceId}/b/${brandId}`;
  const p = useApi<Project>(`${base}/projects/${projectId}`);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", description: "" });
  const [err, setErr] = useState("");
  const save = (patch: Record<string, unknown>) => api(`${base}/projects/${projectId}`, { method: "PATCH", body: JSON.stringify(patch) }).then(() => { setEditing(false); return p.reload(); }).catch((e) => setErr((e as Error).message));
  if (p.error) return <LoadFailed what="This project" message={p.error} />;
  if (!p.data) return <PageLoading text="Loading the project" />;
  const d = p.data;
  const byType = d.items.reduce<Record<string, Item[]>>((m, i) => ((m[i.type] ??= []).push(i), m), {});
  return (
    <div>
      <Link href={`${b}/projects`} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]">
        <ArrowLeft size={14} aria-hidden />Projects
      </Link>
      <PageHeader
        title={d.name}
        description={<span className="flex flex-wrap items-center gap-2">{d.status === "archived" && <Badge>archived</Badge>}<span className="tabular">{d.items.length} item{d.items.length === 1 ? "" : "s"}{d.runs.length > 0 && ` · ${d.runs.length} repurpose run${d.runs.length === 1 ? "" : "s"}`}</span></span>}
        actions={d.status === "active" && (
          <>
            <Link href={`${b}/repurpose?project=${d.id}`} className={buttonClass("secondary")}><Repeat2 size={16} aria-hidden />Repurpose into this project</Link>
            <Link href={`${b}/create?project=${d.id}`} className={buttonClass("primary")}><Plus size={16} aria-hidden />Create in this project</Link>
          </>
        )}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-8">
          {d.items.length === 0 && (
            <EmptyState art={<Spot name="folders" />} title="Nothing in this project yet" body="Create drafts or repurpose a source into it; you can also move existing content here from its page."
              action={d.status === "active" && <Link href={`${b}/create?project=${d.id}`} className={buttonClass("secondary", "sm")}>Create in this project</Link>} />
          )}
          {Object.entries(byType).map(([t, items], k) => (
            <Card key={t} className={k < 6 ? "rise" : undefined} style={k < 6 ? ({ "--i": k } as React.CSSProperties) : undefined}>
              <CardHeader title={<>{CONTENT_TYPE_DEFS[t as keyof typeof CONTENT_TYPE_DEFS]?.label ?? t} <span className="tabular text-sm font-normal text-[var(--text-subtle)]">({items.length})</span></>} />
              <ul className="-mx-2 divide-y divide-[var(--border)]">
                {items.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5">
                    {i.channel && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(i.channel) }} />}
                    <span className="min-w-0 flex-1">
                      <Link href={`${b}/content/${i.id}`} className="block truncate text-sm font-medium hover:underline">{i.title ?? "Untitled"}</Link>
                      {(i.channel || i.source_ref) && (
                        <span className="block truncate text-xs text-[var(--text-subtle)]">
                          {i.channel && channelLabel(i.channel)}{i.channel && i.source_ref && " · "}{i.source_ref && `from “${i.source_ref.title}”`}
                        </span>
                      )}
                    </span>
                    <Badge tone={itemTone(i.status)}>{i.status.replace("_", " ")}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-4">
          <Card>
            <CardHeader title="About this project" />
            {editing ? (
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save({ name: form.name, description: form.description || null }); }}>
                <Field label="Name" htmlFor="project-name"><Input id="project-name" required maxLength={160} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Name" /></Field>
                <Field label="Description" htmlFor="project-description"><Textarea id="project-description" maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} aria-label="Description" /></Field>
                <div className="flex gap-2"><Button type="submit">Save</Button><Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div>
              </form>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed">{d.description ?? <span className="text-[var(--text-muted)]">No description.</span>}</p>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                  <Button variant="secondary" size="sm" onClick={() => { setForm({ name: d.name, description: d.description ?? "" }); setEditing(true); }}><Pencil size={14} aria-hidden />Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => void save({ status: d.status === "active" ? "archived" : "active" })}>
                    {d.status === "active" ? <Archive size={14} aria-hidden /> : <ArchiveRestore size={14} aria-hidden />}{d.status === "active" ? "Archive" : "Restore"}
                  </Button>
                </div>
              </>
            )}
            {err && <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{err}</p>}
          </Card>

          {d.runs.length > 0 && (
            <Card>
              <CardHeader title="Repurpose runs" />
              <ul className="flex flex-col gap-3">
                {d.runs.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">“{r.source_ref.title}”</span>
                      <span className="tabular block text-xs text-[var(--text-subtle)]">{new Date(r.created_at).toLocaleDateString()}</span>
                    </span>
                    <Badge tone={runTone(r.status)}>{r.status}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
