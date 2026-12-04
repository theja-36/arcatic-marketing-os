"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Plus, Search, Wand2, X } from "lucide-react";
import { CONTENT_TYPE_DEFS, LANGUAGES } from "@arcatic/core";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { channelDot, channelLabel } from "@/lib/channels";
import { Spot } from "@/components/art/Spots";
import { BulkRewrite } from "@/components/content/BulkRewrite";

type Row = { id: string; title: string | null; type: string; channel: string | null; language: string; status: string; updated_at: string; current: { version: number; validation_report: { passed: boolean } | null } | null };
// docs/29 rule 8: draft neutral · in review accent · changes requested warning · approved and published success · scheduled info · failed danger
const tone = (s: string) => (s === "approved" || s === "published" ? "success" : s === "in_review" ? "accent" : s === "changes_requested" ? "warning" : s === "failed" ? "danger" : s === "scheduled" ? "info" : "neutral");
const said = (s: string) => { const t = s.replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const STATUSES = ["draft", "in_review", "changes_requested", "approved", "archived"];

export default function ContentList() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const params = new URLSearchParams({ limit: "100", ...(type && { type }), ...(status && { status }), ...(q && { q }) });
  const { data, error, reload } = useApi<{ data: Row[] }>(`/workspaces/${workspaceId}/brands/${brandId}/content?${params}`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canRewrite = ["owner", "admin", "editor", "contributor"].includes(ws.data?.role ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [rewriting, setRewriting] = useState<string[]>();
  // a filter can hide a ticked draft, and a hidden draft is never acted on
  const selected = (data?.data ?? []).filter((c) => picked.has(c.id)).map((c) => c.id);
  const filtered = !!(type || status || q);
  const create = `/w/${workspaceId}/b/${brandId}/create`;
  return (
    <div>
      <PageHeader eyebrow="Studio" title="Content" art={<Spot name="folders" />}
        description="Every post, email, article and design for this brand, newest first."
        actions={<Link href={create} className={buttonClass("primary")}><Plus size={16} aria-hidden />Create</Link>} />

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:w-72">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
            <Input placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" aria-label="Search" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select className="field h-10 min-w-0 text-sm sm:w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
              <option value="">All types</option>{Object.entries(CONTENT_TYPE_DEFS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="field h-10 min-w-0 text-sm sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Active</option>{STATUSES.map((s) => <option key={s} value={s}>{said(s)}</option>)}
            </select>
          </div>
          {filtered && <Button variant="ghost" size="sm" className="self-start sm:self-auto" onClick={() => { setQ(""); setType(""); setStatus(""); }}><X size={14} aria-hidden />Clear filters</Button>}
          {data && data.data.length > 0 && <p className="tabular text-[13px] text-[var(--text-subtle)] sm:ml-auto">{data.data.length === 100 ? "Latest 100" : `${data.data.length} ${data.data.length === 1 ? "item" : "items"}`}</p>}
        </div>

        {canRewrite && selected.length > 0 && !rewriting && (
          <div role="region" aria-label="Selected drafts" className="pop flex flex-wrap items-center gap-2 rounded-[14px] bg-[var(--accent-soft)] px-4 py-2.5 text-sm">
            <span className="tabular mr-1 font-medium text-[var(--accent-ink)]">{selected.length} selected</span>
            <Button variant="secondary" size="sm" onClick={() => setRewriting(selected)}><Wand2 size={14} aria-hidden />Rewrite with AI…</Button>
            <Button variant="ghost" size="sm" onClick={() => setPicked(new Set())}>Clear</Button>
          </div>
        )}
        {rewriting && <BulkRewrite workspaceId={workspaceId} brandId={brandId} ids={rewriting} onClose={() => { setRewriting(undefined); setPicked(new Set()); void reload(); }} />}

        {error && !data ? (
          <p role="alert" className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)]">The content list couldn’t be loaded: {error}. Reload the page to try again.</p>
        ) : !data ? (
          <Card className="flex flex-col gap-4 p-4 sm:p-5" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-4 w-4" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div><Skeleton className="h-6 w-20" /></div>)}
          </Card>
        ) : data.data.length === 0 ? (
          filtered
            ? <EmptyState art={<Spot name="magnifier" />} title="Nothing matches these filters" body="Try another word or status, or clear the filters to see everything that is active."
                action={<Button variant="secondary" onClick={() => { setQ(""); setType(""); setStatus(""); }}>Clear filters</Button>} />
            : <EmptyState art={<Spot name="signboard" />} title="Nothing here yet" body="Create a post, email, blog, visual or image, or generate drafts from a campaign."
                action={<Link href={create} className={buttonClass("primary")}><Plus size={16} aria-hidden />Create</Link>} />
        ) : (
          <Card className="divide-y divide-[var(--border)] overflow-hidden p-0">
            {data.data.map((c, i) => {
              const checked = picked.has(c.id);
              const def = CONTENT_TYPE_DEFS[c.type as keyof typeof CONTENT_TYPE_DEFS];
              return (
                <div key={c.id} className={cn("flex items-start transition-colors duration-[var(--dur)] sm:items-center", i < 6 && "rise", checked ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]")} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                  {canRewrite && (
                    <label className="flex cursor-pointer self-stretch py-3.5 pl-4 sm:items-center">
                      <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)] sm:mt-0" aria-label={`Select ${c.title ?? "Untitled"}`} checked={checked}
                        onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n; })} />
                    </label>
                  )}
                  <Link href={`/w/${workspaceId}/b/${brandId}/content/${c.id}`} className="group flex min-w-0 flex-1 flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-medium group-hover:underline">{c.title ?? "Untitled"}</span>
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(c.channel) }} />{c.channel ? channelLabel(c.channel) : "No channel"}</span>
                        <span aria-hidden className="text-[var(--text-subtle)]">·</span>
                        <span>{def?.label ?? c.type}</span>
                        {c.language !== "en" && <><span aria-hidden className="text-[var(--text-subtle)]">·</span><span>{LANGUAGES[c.language as keyof typeof LANGUAGES] ?? c.language}</span></>}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {c.current?.validation_report && !c.current.validation_report.passed && <Badge tone="danger">needs fixes</Badge>}
                      <Badge tone={tone(c.status)}>{said(c.status)}</Badge>
                    </span>
                    <span className="tabular text-xs text-[var(--text-subtle)] sm:w-24 sm:text-right">{new Date(c.updated_at).toLocaleDateString()}</span>
                  </Link>
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
}
