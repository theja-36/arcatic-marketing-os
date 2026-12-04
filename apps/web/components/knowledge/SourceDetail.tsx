"use client";
import { useEffect, useState } from "react";
import { ExternalLink, Lock, Pencil, RefreshCw, Trash2, Users, X } from "lucide-react";
import { Badge, Button, Card, Input, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { confirmAction } from "@/components/shell/Confirm";
import { TYPE_LABEL, TypeIcon } from "./SourceList";
import { channelName } from "@arcatic/core";

type Detail = {
  id: string; type: string; title: string; url: string | null; status: string; error: string | null; summary: string | null; tags: string[]; visibility: string; owner_id: string | null;
  chunk_count: number; embedded_count: number; embedding_model: string | null; parser: string | null; language: string | null; last_ingested_at: string | null;
  preview: string | null; previewTruncated: boolean; stale: boolean; metadata: { platform?: string; accountId?: string; posts?: number; days?: number; embedding_error?: string | null; truncated_at_minutes?: number | null; partial?: boolean };
  children: { data: Array<{ id: string; title: string; url: string; status: string; chunk_count: number }>; total: number };
};

export function SourceDetail({ base, sourceId, canEdit, onChanged, onClose }: { base: string; sourceId: string; canEdit: boolean; onChanged: () => void; onClose: () => void }) {
  const { data, reload } = useApi<Detail>(`${base}/sources/${sourceId}`);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState<{ title: string; tags: string }>();
  // set while a re-index is running: when the source was last read before it was asked for
  const [readBefore, setReadBefore] = useState<string | null>();
  useEffect(() => {
    if (readBefore === undefined || !data) return;
    const finished = data.status === "failed" || (data.status === "ready" && data.last_ingested_at !== readBefore);
    if (!finished) {
      const t = setTimeout(() => void reload(), 3000);
      return () => clearTimeout(t);
    }
    setReadBefore(undefined);
    setMsg(data.status === "failed" ? "It couldn't be read again." : "Read again.");
    onChanged();
  }, [data, readBefore]);  // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) {
    return (
      <Card className="flex flex-col gap-4" aria-busy="true">
        <div className="flex items-center gap-3"><Skeleton className="h-10 w-10" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>
        <Skeleton className="h-16" />
        <div className="flex gap-2"><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-32" /></div>
        <Skeleton className="h-8 w-40" />
      </Card>
    );
  }

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      setMsg(done);
      await reload();
      onChanged();
      return true;
    } catch (e) {
      setMsg((e as Error).message);
      return false;
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const tags = form.tags.split(",").map((x) => x.trim()).filter(Boolean);
    if (await act(() => api(`${base}/sources/${sourceId}`, { method: "PATCH", body: JSON.stringify({ title: form.title.trim(), tags }) }), "Saved.")) setForm(undefined);
  };
  const remove = async () => {
    const ok = await confirmAction({ title: "Delete this source and everything indexed from it?", body: `“${data.title}” and its passages are removed from this brand's knowledge. This can't be undone.`, confirm: "Delete", tone: "danger" });
    if (ok) void act(() => api(`${base}/sources/${sourceId}`, { method: "DELETE" }).then(onClose), "Deleted.");
  };

  const meta = [
    `${TYPE_LABEL[data.type] ?? data.type}${data.metadata.platform ? ` · ${channelName(data.metadata.platform)}` : ""}`,
    data.metadata.posts ? `${data.metadata.posts} ${data.metadata.posts === 1 ? "post" : "posts"} from the last ${data.metadata.days} days` : "",
    data.parser && data.parser !== "plain" ? `read with ${data.parser}` : "",
    data.language ?? "",
    data.last_ingested_at ? `updated ${new Date(data.last_ingested_at).toLocaleDateString()}` : "",
  ].filter(Boolean);
  const semantic = data.embedded_count === data.chunk_count && data.chunk_count > 0;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <TypeIcon type={data.type} size={40} className={data.status === "failed" ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[var(--accent-soft)] text-[var(--accent-ink)]"} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[17px] font-medium leading-snug text-[var(--text)]">{data.title}</h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{meta.join(" · ")}</p>
          {data.url && (
            <a className="mt-1 inline-flex min-h-6 max-w-full items-center gap-1 text-[13px] font-medium text-[var(--accent-ink)] hover:underline" href={data.url} target="_blank" rel="noreferrer noopener">
              <span className="break-all">{data.url}</span><ExternalLink size={13} aria-hidden className="shrink-0" />
            </a>
          )}
        </div>
        <Button variant="ghost" size="sm" className="w-8 px-0" onClick={onClose} aria-label="Close"><X size={16} aria-hidden /></Button>
      </div>

      {form && (
        <form className="flex flex-col gap-3 rounded-[12px] bg-[var(--bg)] p-4" onSubmit={(e) => void save(e)}>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium">Title<Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required /></label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium">Tags, comma separated<Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!form.title.trim()}>Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setForm(undefined)}>Cancel</Button>
          </div>
        </form>
      )}
      {!form && data.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
          {data.tags.map((t) => <li key={t} className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]">{t}</li>)}
        </ul>
      )}
      {data.summary && <p className="text-sm leading-relaxed text-[var(--text)]">{data.summary}</p>}

      <div className="flex flex-wrap gap-2">
        <Badge>{data.chunk_count} passages</Badge>
        <Badge tone={semantic ? "success" : "warning"}>{semantic ? `semantic search (${data.embedding_model})` : "keyword search only"}</Badge>
        {data.metadata.truncated_at_minutes && <Badge tone="warning">transcribed first {data.metadata.truncated_at_minutes} min</Badge>}
        {data.metadata.partial && <Badge tone="warning">partly readable</Badge>}
        {data.visibility === "private" && <Badge>private</Badge>}
      </div>
      {data.status === "failed" && data.error && (
        <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-3.5 py-2.5 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_25%,transparent)]">{data.error}</p>
      )}
      {data.metadata.embedding_error && <p className="text-[13px] text-[var(--warning)]">Embedding service unavailable when indexed; refresh later for semantic search.</p>}

      {data.children.total > 0 && (
        <div>
          <h3 className="mb-2 font-display text-[15px] font-medium">{data.children.total} pages</h3>
          <ul className="max-h-56 divide-y divide-[var(--border)] overflow-auto rounded-[12px] bg-[var(--bg)] px-3 text-[13px]">
            {data.children.data.map((ch) => (
              <li key={ch.id} className="flex items-center justify-between gap-3 py-2">
                <span className="truncate" title={ch.url}>{ch.title}</span>
                <span className="tabular shrink-0 text-xs text-[var(--text-subtle)]">{ch.status === "ready" ? `${ch.chunk_count} passages` : ch.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.preview && (
        <details className="group rounded-[12px] bg-[var(--bg)] px-3.5 py-2.5">
          <summary className="cursor-pointer text-sm font-medium text-[var(--text)]">Extracted text</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--text-muted)]">{data.preview}{data.previewTruncated ? "\n…" : ""}</pre>
        </details>
      )}

      {canEdit && (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          {data.type !== "drive" && data.status !== "processing" && (
            <Button variant="secondary" size="sm" disabled={readBefore !== undefined} onClick={() => { const before = data.last_ingested_at; void act(() => api(`${base}/sources/${sourceId}/refresh`, { method: "POST", idempotencyKey: crypto.randomUUID() }), "Reading it again…").then((ok) => { if (ok) setReadBefore(before); }); }}>
              <RefreshCw size={14} aria-hidden className={readBefore !== undefined ? "animate-spin" : undefined} />
              {data.stale ? "Refresh now" : data.metadata.accountId ? "Import again" : "Re-index"}
            </Button>
          )}
          {!form && <Button variant="ghost" size="sm" onClick={() => { setMsg(""); setForm({ title: data.title, tags: data.tags.join(", ") }); }}><Pencil size={14} aria-hidden />Edit title and tags</Button>}
          <Button variant="ghost" size="sm" onClick={() => act(() => api(`${base}/sources/${sourceId}`, { method: "PATCH", body: JSON.stringify({ visibility: data.visibility === "private" ? "brand" : "private" }) }), "Saved.")}>
            {data.visibility === "private" ? <Users size={14} aria-hidden /> : <Lock size={14} aria-hidden />}
            {data.visibility === "private" ? "Share with team" : "Make private"}
          </Button>
          <Button variant="danger" size="sm" className="sm:ml-auto" onClick={() => void remove()}><Trash2 size={14} aria-hidden />Delete</Button>
        </div>
      )}
      {msg && <p className="text-[13px] text-[var(--text-muted)]" role="status">{msg}</p>}
    </Card>
  );
}
