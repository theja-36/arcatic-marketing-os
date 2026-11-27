"use client";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { TYPE_LABEL } from "./SourceList";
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
  if (!data) return <Card><p className="text-sm text-[var(--text-muted)]">Loading…</p></Card>;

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

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold">{data.title}</h2>
          <p className="text-xs text-[var(--text-muted)]">{TYPE_LABEL[data.type]}{data.metadata.platform ? ` · ${channelName(data.metadata.platform)}` : ""}{data.metadata.posts ? ` · ${data.metadata.posts} ${data.metadata.posts === 1 ? "post" : "posts"} from the last ${data.metadata.days} days` : ""}{data.parser && data.parser !== "plain" ? ` · read with ${data.parser}` : ""}{data.language ? ` · ${data.language}` : ""}{data.last_ingested_at ? ` · updated ${new Date(data.last_ingested_at).toLocaleDateString()}` : ""}</p>
          {data.url && <a className="break-all text-sm text-[var(--accent)]" href={data.url} target="_blank" rel="noreferrer noopener">{data.url}</a>}
        </div>
        <Button variant="ghost" onClick={onClose} aria-label="Close">✕</Button>
      </div>
      {form && (
        <form className="flex flex-col gap-2 text-sm" onSubmit={(e) => void save(e)}>
          <label className="flex flex-col gap-1">Title<Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} required /></label>
          <label className="flex flex-col gap-1">Tags, comma separated<Input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></label>
          <div className="flex gap-2">
            <Button type="submit" disabled={!form.title.trim()}>Save</Button>
            <Button type="button" variant="ghost" onClick={() => setForm(undefined)}>Cancel</Button>
          </div>
        </form>
      )}
      {!form && data.tags.length > 0 && <p className="text-xs text-[var(--text-muted)]">Tags: {data.tags.join(", ")}</p>}
      {data.summary && <p className="text-sm">{data.summary}</p>}
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge>{data.chunk_count} passages</Badge>
        <Badge tone={data.embedded_count === data.chunk_count && data.chunk_count > 0 ? "success" : "warning"}>{data.embedded_count === data.chunk_count && data.chunk_count > 0 ? `semantic search (${data.embedding_model})` : "keyword search only"}</Badge>
        {data.metadata.truncated_at_minutes && <Badge tone="warning">transcribed first {data.metadata.truncated_at_minutes} min</Badge>}
        {data.metadata.partial && <Badge tone="warning">partly readable</Badge>}
      </div>
      {data.status === "failed" && data.error && <p className="text-sm text-[var(--danger)]">{data.error}</p>}
      {data.metadata.embedding_error && <p className="text-xs text-[var(--warning)]">Embedding service unavailable when indexed; refresh later for semantic search.</p>}

      {data.children.total > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">{data.children.total} pages</h3>
          <ul className="max-h-48 space-y-1 overflow-auto text-sm">
            {data.children.data.map((ch) => (
              <li key={ch.id} className="flex items-center justify-between gap-2">
                <span className="truncate" title={ch.url}>{ch.title}</span>
                <span className="shrink-0 text-xs text-[var(--text-muted)]">{ch.status === "ready" ? `${ch.chunk_count} passages` : ch.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.preview && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Extracted text</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-[var(--surface-2)] p-3 text-xs">{data.preview}{data.previewTruncated ? "\n…" : ""}</pre>
        </details>
      )}

      {canEdit && (
        <div className="flex flex-wrap gap-2">
          {data.type !== "drive" && data.status !== "processing" && (
            <Button variant="secondary" disabled={readBefore !== undefined} onClick={() => { const before = data.last_ingested_at; void act(() => api(`${base}/sources/${sourceId}/refresh`, { method: "POST", idempotencyKey: crypto.randomUUID() }), "Reading it again…").then((ok) => { if (ok) setReadBefore(before); }); }}>
              {data.stale ? "Refresh now" : data.metadata.accountId ? "Import again" : "Re-index"}
            </Button>
          )}
          {!form && <Button variant="ghost" onClick={() => { setMsg(""); setForm({ title: data.title, tags: data.tags.join(", ") }); }}>Edit title and tags</Button>}
          <Button variant="ghost" onClick={() => act(() => api(`${base}/sources/${sourceId}`, { method: "PATCH", body: JSON.stringify({ visibility: data.visibility === "private" ? "brand" : "private" }) }), "Saved.")}>
            {data.visibility === "private" ? "Share with team" : "Make private"}
          </Button>
          <Button variant="ghost" onClick={() => { if (confirm("Delete this source and everything indexed from it?")) void act(() => api(`${base}/sources/${sourceId}`, { method: "DELETE" }).then(onClose), "Deleted."); }}>Delete</Button>
        </div>
      )}
      {msg && <p className="text-sm" role="status">{msg}</p>}
    </Card>
  );
}
