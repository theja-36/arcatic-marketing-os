"use client";
import type { CSSProperties } from "react";
import { useState } from "react";
import { ArrowRight, ExternalLink, Search } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { Spot } from "@/components/art/Spots";
import { TypeIcon } from "./SourceList";

type Hit = { chunk_id: string; source_title: string; source_type: string; content: string; page_url: string | null; source_url: string | null; heading_path: string[] | null; start_ms: number | null; score: number };
const ts = (ms: number) => new Date(ms).toISOString().slice(11, 19);

export function KnowledgeSearch({ base }: { base: string }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ mode: string; data: Hit[] }>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      setRes(await api(`${base}/knowledge/search`, { method: "POST", body: JSON.stringify({ query: q, limit: 8 }) }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
            <Input className="pl-9" placeholder="Ask your knowledge: “what are our delivery areas?”" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search knowledge" minLength={2} required />
          </div>
          <Button type="submit" disabled={busy}>{busy ? "Searching…" : "Search"}{!busy && <ArrowRight size={16} aria-hidden />}</Button>
        </form>
        {err && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{err}</p>}
      </Card>

      {busy && !res && (
        <Card className="flex flex-col gap-4" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3.5 w-1/3" /><Skeleton className="h-3.5" /><Skeleton className="h-3.5 w-5/6" /></div>)}
        </Card>
      )}

      {!res && !busy && (
        <EmptyState art={<Spot name="magnifier" />} title="Ask in your own words"
          body="Search looks through every source in this library and shows the passages that answer you, each with where it came from." />
      )}

      {res && (
        <section aria-label="Search results" className="flex flex-col gap-3">
          <p className="text-[13px] text-[var(--text-muted)]">{res.mode === "hybrid" ? "Meaning + keyword match" : "Keyword match only (embedding service not available)"} · {res.data.length} result(s)</p>
          {res.data.length === 0 ? (
            <Card><EmptyState compact art={<Spot name="notebook" />} title="No passages match" body="Try other words, or add the source that holds the answer." /></Card>
          ) : (
            <Card className="overflow-hidden p-0">
              <ol className="divide-y divide-[var(--border)]">
                {res.data.map((h, i) => {
                  const link = h.page_url ?? h.source_url;
                  return (
                    <li key={h.chunk_id} className={i < 6 ? "rise flex gap-3.5 px-4 py-4 sm:px-5" : "flex gap-3.5 px-4 py-4 sm:px-5"} style={i < 6 ? ({ "--i": i } as CSSProperties) : undefined}>
                      <TypeIcon type={h.source_type} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                          <span className="font-medium text-[var(--text)]">{h.source_title}</span>
                          {h.heading_path?.length ? <span className="text-[var(--text-subtle)]">› {h.heading_path.join(" › ")}</span> : null}
                          {h.start_ms != null && <Badge>{ts(h.start_ms)}</Badge>}
                          {link && (
                            <a className="ml-auto inline-flex min-h-6 items-center gap-1 font-medium text-[var(--accent-ink)] hover:underline" href={link} target="_blank" rel="noreferrer noopener">
                              Open<ExternalLink size={13} aria-hidden />
                            </a>
                          )}
                        </div>
                        <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text)]">{h.content}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
