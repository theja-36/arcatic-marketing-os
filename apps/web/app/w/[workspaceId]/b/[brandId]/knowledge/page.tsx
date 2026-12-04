"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Plus, Search, X } from "lucide-react";
import { Button, Card, Input, PageHeader, Segmented, Select, Skeleton, cn } from "@arcatic/ui";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { ProviderNotice } from "@/components/ProviderNotice";
import { BrandTabs } from "@/components/BrandTabs";
import { Spot } from "@/components/art/Spots";
import { AddSource } from "@/components/knowledge/AddSource";
import { KnowledgeSearch } from "@/components/knowledge/Search";
import { SourceDetail } from "@/components/knowledge/SourceDetail";
import { SourceList, TYPE_LABEL, type SourceRow } from "@/components/knowledge/SourceList";

export default function KnowledgePage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"library" | "search">("library");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string>();
  const params = new URLSearchParams({ limit: "100", ...(type && { type }), ...(q && { q }) });
  const list = useApi<{ data: SourceRow[] }>(`${base}/sources?${params}`);
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canEdit = ["owner", "admin", "editor", "contributor"].includes(ws.data?.role ?? "");
  const brand = useApi<{ name: string }>(`${base}`);

  // live status: Realtime on sources (RLS-filtered), with a slow poll as a fallback
  const reload = list.reload;
  useEffect(() => {
    const ch = supabase().channel(`sources:${brandId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sources", filter: `brand_id=eq.${brandId}` }, () => void reload())
      .subscribe();
    const busy = list.data?.data.some((s) => s.status === "processing" || s.status === "pending");
    const t = busy ? setInterval(() => void reload(), 6000) : undefined;
    return () => {
      if (t) clearInterval(t);
      void supabase().removeChannel(ch);
    };
  }, [brandId, reload, list.data]);

  const rows = list.data?.data ?? [];
  const ready = rows.filter((s) => s.status === "ready").length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={brand.data?.name ?? "Brand"}
        title="Knowledge"
        description="What Arcatic reads before it writes for this brand: your website, documents, recordings and notes, each kept with where it came from."
        art={<Spot name="notebook" />}
        actions={canEdit && (
          <Button variant={adding ? "secondary" : "primary"} onClick={() => setAdding((a) => !a)}>
            {adding ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}{adding ? "Close" : "Add knowledge"}
          </Button>
        )}
      />
      <BrandTabs workspaceId={workspaceId} brandId={brandId} />
      <ProviderNotice workspaceId={workspaceId} need="firecrawl" what="Importing a web page or a whole site" />

      {adding && <AddSource workspaceId={workspaceId} brandId={brandId} onAdded={() => void list.reload()} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="View" value={view} onChange={setView}
          options={[{ value: "library", label: <><BookOpen aria-hidden />Library</> }, { value: "search", label: <><Search aria-hidden />Search</> }]} />
        {view === "library" && list.data && rows.length > 0 && (
          <p className="tabular text-[13px] text-[var(--text-muted)]">{rows.length} source{rows.length === 1 ? "" : "s"} · {ready} ready</p>
        )}
      </div>

      {view === "search" ? <KnowledgeSearch base={base} /> : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={cn("flex min-w-0 flex-col gap-3", open ? "lg:col-span-7" : "lg:col-span-12")}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
                <Input className="pl-9" placeholder="Filter by title" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter by title" />
              </div>
              <Select className="sm:w-48" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
                <option value="">All types</option>
                {Object.entries(TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </div>
            {list.error && (
              <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_9%,var(--surface))] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_25%,transparent)]">
                The library couldn&apos;t be loaded: {list.error}
              </p>
            )}
            {list.loading && !list.data && !list.error && (
              <Card className="flex flex-col gap-5" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3.5"><Skeleton className="h-9 w-9" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div><Skeleton className="h-6 w-16" /></div>
                ))}
              </Card>
            )}
            {list.data && (
              <SourceList rows={list.data.data} onOpen={setOpen} selected={open} filtered={!!(q || type)}
                action={canEdit && !adding ? <Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden />Add your first source</Button> : undefined} />
            )}
          </div>
          {open && (
            <div className="min-w-0 lg:sticky lg:top-4 lg:col-span-5 lg:self-start">
              <SourceDetail key={open} base={base} sourceId={open} canEdit={canEdit} onChanged={() => void list.reload()} onClose={() => setOpen(undefined)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
