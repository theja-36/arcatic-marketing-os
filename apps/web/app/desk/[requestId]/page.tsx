"use client";
import { assertFileFits } from "@/lib/upload-limit";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { ContentDoc } from "@arcatic/core";
import { ArrowLeft, FileText, Play, Star, Upload, X } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, PageHeader, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { BlockEditor } from "@/components/content/BlockEditor";
import { PageLoading, Wordmark } from "@/components/art/Muggu";
import { Thread, Timeline, type Message } from "@/components/services/Thread";
import { STATUS_LABEL, fileSize } from "@/components/services/format";

type Brief = {
  offering: { name: string; deliverable: string }; requirements: Array<{ label: string; value: string }>; acceptanceCriteria: string[]; dueAt: string;
  brand: { name: string; oneLiner?: string; positioning?: string; audiences: string[]; offers: string[]; voice: { tone: string[]; do: string[]; dont: string[] }; bannedWords: string[]; language: string; colors: string[]; fonts: string[]; disclaimers: string[] };
  source?: { title: string | null; type: string; text: string };
};
type File = { path: string; name: string; mime: string; size: number; url: string | null };
type Detail = {
  id: string; title: string; status: string; brandName: string; due_at: string | null; revisions_used: number; assignee_id: string | null; brief: Brief | null; role: "manager" | "specialist"; mine: boolean;
  offering: { name: string; deliverable_kind: string; deliverable_type: string | null; qa_required: boolean; category: string };
  messages: Message[]; events: Array<{ id: number; kind: string; to_status: string | null; note: string | null; actor_kind: string; created_at: string }>;
  references: Array<{ id: string; title: string | null; kind: string; url: string | null }>; sourceDoc: ContentDoc | null;
  deliverables: Array<{ id: string; round: number; doc: ContentDoc | null; files: File[]; note: string | null; status: string; qa_note: string | null }>;
};
const EMPTY: ContentDoc = { format: 1, blocks: [{ id: "b1", kind: "title", text: "", origin: "human" }, { id: "b2", kind: "paragraph", text: "", origin: "human" }] };
const tone = (s: string) => (s === "approved" ? "success" : s === "cancelled" ? "danger" : s === "delivered" ? "info" : s === "revision_requested" || s === "submitted" ? "warning" : s === "in_review" || s === "in_progress" ? "accent" : "neutral") as "success" | "danger" | "info" | "warning" | "accent" | "neutral";
const sub = "text-xs font-medium text-[var(--text-subtle)]";
const Shell = ({ children }: { children: React.ReactNode }) => (
  <main id="main" className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6 md:px-8 md:py-8">
    <div className="flex items-center gap-2 text-[13px] text-[var(--text-subtle)]"><Wordmark /><span aria-hidden>·</span><span>Service team</span></div>
    {children}
  </main>
);

export default function DeskRequest() {
  const { requestId } = useParams<{ requestId: string }>();
  const { data: d, reload, error } = useApi<Detail>(`/desk/requests/${requestId}`);
  const staff = useApi<{ data: Array<{ user_id: string; display_name: string; role: string; load: number; max_active: number; skills: string[] }>; suggested: string[] }>(d?.role === "manager" ? `/desk/staff?requestId=${requestId}` : null);
  const [doc, setDoc] = useState<ContentDoc>();
  const [note, setNote] = useState("");
  const [qaNote, setQaNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [uploading, setUploading] = useState(false);
  const current = d?.deliverables.find((x) => x.round === (d.revisions_used ?? 0) + 1);
  useEffect(() => { setDoc(current?.doc ?? undefined); setNote(current?.note ?? ""); }, [current?.id]);  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ch = supabase().channel(`desk:${requestId}`).on("postgres_changes", { event: "*", schema: "public", table: "service_messages", filter: `request_id=eq.${requestId}` }, () => void reload()).subscribe();
    return () => void supabase().removeChannel(ch);
  }, [requestId]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return (
    <Shell>
      <Link href="/desk" className="inline-flex min-h-8 items-center gap-1.5 self-start text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"><ArrowLeft size={15} aria-hidden />Service desk</Link>
      <h1 className="font-display text-[28px] font-medium leading-tight">This request couldn&rsquo;t be opened</h1>
      <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)]">{error}</p>
    </Shell>
  );
  if (!d) return <Shell><PageLoading text="Loading request" /></Shell>;
  const run = async (fn: () => Promise<unknown>, ok: string) => { setMsg(undefined); try { await fn(); setMsg({ text: ok }); await reload(); } catch (e) { setMsg({ err: true, text: (e as Error).message }); } };
  const working = d.mine && d.status === "in_progress";
  const needsText = d.offering.deliverable_kind !== "files";
  const needsFiles = d.offering.deliverable_kind !== "content";
  const save = () => api(`/desk/requests/${d.id}/deliverable`, { method: "PUT", body: JSON.stringify({ ...(needsText && { doc: doc ?? null }), note: note || null }) });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true); setMsg(undefined);
    try {
      Array.from(files).forEach((f) => assertFileFits(f));   // refuse before any upload starts
      for (const f of Array.from(files)) {
        const t = await api<{ path: string; token: string }>(`/desk/requests/${d!.id}/files`, { method: "POST", body: JSON.stringify({ name: f.name, mime: f.type || "application/octet-stream", size: f.size }) });
        const up = await supabase().storage.from("service-files").uploadToSignedUrl(t.path, t.token, f, { contentType: f.type });
        if (up.error) throw new Error(up.error.message);
        await api(`/desk/requests/${d!.id}/files/confirm`, { method: "POST", body: JSON.stringify({ path: t.path, name: f.name, mime: f.type, size: f.size }) });
      }
      await reload();
    } catch (e) { setMsg({ err: true, text: (e as Error).message }); } finally { setUploading(false); }
  }

  const b = d.brief;
  const facts: Array<[string, string[]]> = b ? [["Tone", b.brand.voice.tone], ["Do", b.brand.voice.do], ["Don't", b.brand.voice.dont], ["Audiences", b.brand.audiences], ["Offers", b.brand.offers], ["Colours", b.brand.colors], ["Fonts", b.brand.fonts]] : [];
  return (
    <Shell>
      <Link href="/desk" className="inline-flex min-h-8 items-center gap-1.5 self-start rounded-[8px] text-[13px] font-medium text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--text)]"><ArrowLeft size={15} aria-hidden />Service desk</Link>
      <div className="[&>header]:mb-0">
        <PageHeader eyebrow={d.brandName} title={d.title}
          description={<span className="flex flex-wrap items-center gap-2 text-[13px]">
            <Badge tone={tone(d.status)}>{STATUS_LABEL[d.status] ?? d.status}</Badge><Badge>{d.offering.name}</Badge>
            {d.revisions_used > 0 && <Badge>revision {d.revisions_used}</Badge>}
            {d.due_at && <span className="text-[var(--text-muted)]">due {new Date(d.due_at).toLocaleString()}</span>}
          </span>} />
      </div>
      {msg && <p className={cn("rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          {d.role === "manager" && ["submitted", "assigned", "in_progress", "revision_requested"].includes(d.status) && (
            <Card className="flex flex-wrap items-center gap-2 p-4 text-sm sm:p-4">
              <span className="font-medium">Assign</span>
              <select className="field h-10 w-auto min-w-48 flex-1 sm:flex-none" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Specialist">
                <option value="">Choose…</option>
                {staff.data?.data.filter((s) => s.role === "specialist").map((s) => <option key={s.user_id} value={s.user_id}>{staff.data!.suggested.includes(s.user_id) ? "★ " : ""}{s.display_name} ({s.load}/{s.max_active})</option>)}
              </select>
              <Button disabled={!assignee} onClick={() => void run(() => api(`/desk/requests/${d.id}/assign`, { method: "POST", body: JSON.stringify({ userId: assignee }) }), "Assigned.")}>Assign</Button>
              {d.status === "assigned" && <Button variant="ghost" onClick={() => void run(() => api(`/desk/requests/${d.id}/unassign`, { method: "POST", body: "{}" }), "Unassigned.")}>Unassign</Button>}
              <span className="inline-flex items-center gap-1 text-xs text-[var(--text-subtle)]"><Star size={12} aria-hidden />★ = right skill with spare capacity</span>
            </Card>
          )}

          {d.mine && (d.status === "assigned" || d.status === "revision_requested") && (
            <Card className="flex flex-wrap items-center gap-3 p-4 text-sm shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-1)] sm:p-4">
              <span className="min-w-0 flex-1">{d.status === "revision_requested" ? "The customer asked for a revision — see the messages." : "Ready when you are."}</span>
              <Button onClick={() => void run(() => api(`/desk/requests/${d.id}/start`, { method: "POST", body: "{}" }), "Started.")}><Play size={15} aria-hidden />Start work</Button>
            </Card>
          )}

          {current && (
            <Card className="p-4 sm:p-5">
              <CardHeader title={`Deliverable · round ${current.round}`} action={<Badge>{current.status}</Badge>} />
              <div className="flex flex-col gap-3 text-sm">
                {current.qa_note && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] px-3.5 py-2.5 text-[var(--text)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--warning)_35%,transparent)]"><span className="font-medium text-[var(--warning)]">QA: </span>{current.qa_note}</p>}
                {needsText && (doc || working) && <BlockEditor doc={doc ?? EMPTY} onChange={setDoc} issues={[]} selected={new Set()} onSelect={() => undefined} readOnly={!working} />}
                {needsFiles && (
                  <div className="flex flex-col gap-1.5">
                    {current.files.length > 0 && <ul className="flex flex-col gap-1">{current.files.map((f) => (
                      <li key={f.path} className="flex items-center gap-2.5 rounded-[10px] bg-[var(--bg)] px-3 py-2">
                        <FileText size={15} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
                        <span className="min-w-0 flex-1 truncate">{f.url ? <a className="font-medium text-[var(--accent-ink)] hover:underline" href={f.url} target="_blank" rel="noreferrer">{f.name}</a> : f.name}</span>
                        <span className="tabular shrink-0 text-xs text-[var(--text-subtle)]">{fileSize(f.size)}</span>
                        {working && <button type="button" className="inline-flex h-7 items-center gap-1 rounded-[6px] px-1.5 text-xs text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]" onClick={() => void run(() => api(`/desk/requests/${d.id}/files?path=${encodeURIComponent(f.path)}`, { method: "DELETE" }), "Removed.")}><X size={12} aria-hidden />remove</button>}
                      </li>
                    ))}</ul>}
                    {working && (
                      <label className={cn("inline-flex min-h-10 cursor-pointer items-center gap-2 self-start rounded-[10px] px-3 text-[13px] font-medium shadow-[inset_0_0_0_1px_var(--border-strong)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--ring)]", uploading && "opacity-60")}>
                        <Upload size={15} aria-hidden />{uploading ? "Uploading…" : "Upload files"}
                        <input type="file" multiple className="sr-only" disabled={uploading} onChange={(e) => void upload(e.target.files)} />
                      </label>
                    )}
                  </div>
                )}
                <label className="flex flex-col gap-1.5 text-[13px] font-medium">Note to the customer<textarea className="field min-h-20 py-2.5 font-normal leading-relaxed" value={note} disabled={!working} onChange={(e) => setNote(e.target.value)} maxLength={5000} /></label>
                {working && (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                    <Button variant="secondary" onClick={() => void run(save, "Saved.")}>Save</Button>
                    <Button onClick={() => void run(async () => { await save(); await api(`/desk/requests/${d.id}/submit`, { method: "POST", body: "{}" }); }, d.offering.qa_required ? "Sent to QA." : "Delivered to the customer.")}>{d.offering.qa_required ? "Hand in for QA" : "Deliver"}</Button>
                  </div>
                )}
                {d.role === "manager" && d.status === "in_review" && (
                  <div className="flex flex-col gap-2 rounded-[12px] bg-[var(--bg)] p-3">
                    <p className="text-[13px] font-medium">QA review</p>
                    <Input placeholder="What needs fixing (required to return)" aria-label="What needs fixing" value={qaNote} onChange={(e) => setQaNote(e.target.value)} />
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => void run(() => api(`/desk/requests/${d.id}/qa`, { method: "POST", body: JSON.stringify({ decision: "approve" }) }), "Delivered to the customer.")}>Approve & deliver</Button>
                      <Button variant="secondary" disabled={!qaNote.trim()} onClick={() => void run(() => api(`/desk/requests/${d.id}/qa`, { method: "POST", body: JSON.stringify({ decision: "return", note: qaNote }) }), "Returned to the specialist.")}>Return</Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}

          <Card className="p-4 sm:p-5">
            <CardHeader title="Messages" description="Internal notes stay with the team" />
            <Thread messages={d.messages} me="staff" allowInternal disabled={["approved", "cancelled"].includes(d.status)}
              onSend={async (body, internal) => { await api(`/desk/requests/${d.id}/messages`, { method: "POST", body: JSON.stringify({ body, internal }) }); await reload(); }} />
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
          {b && (
            <Card className="p-4 sm:p-5">
              <CardHeader title="Brief" description={`Deliver: ${b.offering.deliverable}`} />
              <div className="flex flex-col gap-3 text-sm">
                {b.requirements.map((r) => <div key={r.label}><p className={sub}>{r.label}</p><p className="mt-0.5 whitespace-pre-wrap leading-relaxed">{r.value}</p></div>)}
                <div className="rounded-[12px] bg-[var(--bg)] p-3">
                  <h3 className={sub}>Acceptance criteria</h3>
                  <ul className="mt-1.5 flex flex-col gap-1">{b.acceptanceCriteria.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />{x}</li>)}</ul>
                </div>
                <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-3">
                  <h3 className={sub}>Brand: {b.brand.name}</h3>
                  {b.brand.oneLiner && <p className="font-medium">{b.brand.oneLiner}</p>}
                  {b.brand.positioning && <p className="text-[var(--text-muted)]">{b.brand.positioning}</p>}
                  <dl className="mt-1 flex flex-col gap-1.5">
                    {facts.filter(([, v]) => v.length > 0).map(([k, v]) => <div key={k} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2"><dt className="text-[var(--text-subtle)]">{k}</dt><dd>{k === "Tone" || k === "Colours" || k === "Fonts" ? v.join(", ") : k === "Audiences" || k === "Offers" ? v.join(" · ") : v.join("; ")}</dd></div>)}
                  </dl>
                  <p className="text-xs text-[var(--text-subtle)]">Language: {b.brand.language}</p>
                </div>
              </div>
            </Card>
          )}
          {d.references.length > 0 && (
            <Card className="p-4 sm:p-5">
              <CardHeader title="Customer files" description="Links expire after an hour; reload for fresh ones." />
              <ul className="flex flex-col gap-1 text-sm">{d.references.map((r) => <li key={r.id} className="flex items-center gap-2"><FileText size={14} aria-hidden className="shrink-0 text-[var(--text-subtle)]" /><a className="truncate font-medium text-[var(--accent-ink)] hover:underline" href={r.url ?? "#"} target="_blank" rel="noreferrer">{r.title ?? r.kind}</a></li>)}</ul>
            </Card>
          )}
          {b?.source && <Card className="p-4 sm:p-5"><CardHeader title="Customer's draft" /><p className="max-h-64 overflow-auto whitespace-pre-wrap rounded-[12px] bg-[var(--bg)] p-3 text-sm leading-relaxed text-[var(--text-muted)]">{b.source.text}</p></Card>}
          <Card className="p-4 sm:p-5"><CardHeader title="Timeline" /><Timeline events={d.events} /></Card>
        </div>
      </div>
    </Shell>
  );
}
