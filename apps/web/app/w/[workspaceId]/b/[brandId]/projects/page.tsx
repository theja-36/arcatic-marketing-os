"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { CircleX, Folder, Plus } from "lucide-react";
import { Button, Card, EmptyState, Input, PageHeader, Segmented, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";

type Project = { id: string; name: string; description: string | null; status: string; items: number; updated_at: string };

// each project keeps one festival colour, picked from its name
const TINTS = ["var(--accent)", "var(--art-door)", "var(--art-leaf)", "var(--art-clay)", "var(--art-marigold-2)", "var(--art-wood)"];
const tint = (name: string) => TINTS[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TINTS.length];

export default function Projects() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const [archived, setArchived] = useState(false);
  const list = useApi<{ data: Project[] }>(`${base}/projects${archived ? "?status=archived" : ""}`);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState("");
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try { await api(`${base}/projects`, { method: "POST", body: JSON.stringify({ name, description: description || undefined }) }); setName(""); setDescription(""); await list.reload(); }
    catch (e) { setErr((e as Error).message); }
  }
  const rows = list.data?.data ?? [];
  return (
    <div>
      <PageHeader title="Projects" art={<Spot name="folders" />}
        description="Group the documents, posts and repurposed pieces for one launch, client or campaign." />

      <div className="flex flex-col gap-5">
        <Card className="p-4 sm:p-5">
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={create}>
            <Input required maxLength={160} placeholder="New project, e.g. Diwali launch 2026" value={name} onChange={(e) => setName(e.target.value)} aria-label="Project name" className="sm:flex-[2]" />
            <Input maxLength={2000} placeholder="What it's for (optional)" value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Description" className="sm:flex-[3]" />
            <Button type="submit"><Plus size={16} aria-hidden />Create</Button>
          </form>
          {err && <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{err}</p>}
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Show projects" value={archived ? "archived" : "active"} onChange={(v) => setArchived(v === "archived")}
            options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} />
          {list.data && rows.length > 0 && <span className="tabular text-[13px] text-[var(--text-subtle)]">{rows.length} project{rows.length === 1 ? "" : "s"}</span>}
        </div>

        {list.error ? (
          <Card><p role="alert" className="flex items-start gap-2 text-sm text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />Projects couldn&apos;t be loaded: {list.error}. Reload the page to try again.</p></Card>
        ) : list.loading && !list.data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-[16px]" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState art={<Spot name="folders" />} title={archived ? "No archived projects" : "No projects yet"} body="Group the documents, posts and repurposed pieces for one launch, client or campaign." />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((p, i) => (
              <Link key={p.id} href={`/w/${workspaceId}/b/${brandId}/projects/${p.id}`} className={i < 6 ? "group rise rounded-[16px]" : "group rounded-[16px]"} style={i < 6 ? ({ "--i": i } as React.CSSProperties) : undefined}>
                <Card interactive className="flex h-full flex-col gap-3 p-5">
                  <span aria-hidden className="grid h-10 w-10 place-items-center rounded-[11px] text-white" style={{ background: tint(p.name) }}><Folder size={18} /></span>
                  <span className="min-w-0">
                    <span className="block font-display text-[17px] font-medium leading-snug group-hover:underline">{p.name}</span>
                    {p.description && <span className="mt-1 line-clamp-2 block text-sm text-[var(--text-muted)]">{p.description}</span>}
                  </span>
                  <span className="tabular mt-auto text-xs text-[var(--text-subtle)]">{p.items} item{p.items === 1 ? "" : "s"} · updated {new Date(p.updated_at).toLocaleDateString()}</span>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
