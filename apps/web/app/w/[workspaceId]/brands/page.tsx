"use client";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Globe, Plus, X } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, ProgressBar, Skeleton } from "@arcatic/ui";
import { BRANDS_CHANGED, BrandTile } from "@/components/shell/BrandSwitcher";
import { Spot } from "@/components/art/Spots";
import { LANGUAGES } from "@/components/kit/fields";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type Brand = { id: string; name: string; website_url: string | null; languages: string[]; status: string; kit_completeness: number; active_kit_version_id: string | null };

/** "bakery.example.in" from "https://www.bakery.example.in/"; the raw text if it isn't a URL. */
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

export default function Brands() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const router = useRouter();
  const { data, error, loading } = useApi<{ data: Brand[] }>(`/workspaces/${workspaceId}/brands`);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [telugu, setTelugu] = useState(false);
  const [msg, setMsg] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const created = await api<{ id: string }>(`/workspaces/${workspaceId}/brands`, {
        method: "POST",
        body: JSON.stringify({ name, websiteUrl: url || undefined, languages: telugu ? ["en", "te"] : ["en"] }),
      });
      window.dispatchEvent(new Event(BRANDS_CHANGED)); // so the top bar lists the new brand
      router.push(`/w/${workspaceId}/b/${created.id}/onboarding`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Brands"
        description="Each brand keeps its own voice, colours, knowledge and campaigns."
        actions={
          <Button variant={open ? "secondary" : "primary"} onClick={() => setOpen((o) => !o)}>
            {open ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}{open ? "Close" : "Add brand"}
          </Button>
        }
      />

      {open && (
        <Card panel className="rise p-0">
            <form onSubmit={create} className="flex flex-col gap-4 p-5 sm:p-6">
              <CardHeader className="mb-0" title="A new brand" description="Next, a few questions about the business start its Brand Kit." />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)]">Brand name
                  <Input required placeholder="Sri Lakshmi Sweets" value={name} onChange={(e) => setName(e.target.value)} aria-label="Brand name" />
                </label>
                <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)]">Website (optional)
                  <Input type="url" placeholder="https://yourshop.in" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Website" />
                </label>
              </div>
              <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-[12px] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--text)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-3)]">
                <input type="checkbox" className="h-4 w-4 shrink-0 accent-[var(--accent)]" checked={telugu} onChange={(e) => setTelugu(e.target.checked)} />
                <span className="min-w-0 flex-1">Also create content in Telugu</span>
                <span lang="te" aria-hidden className="font-display text-[15px] text-[var(--text-muted)]">తెలుగు</span>
              </label>
              {msg && <p role="alert" className="text-sm text-[var(--danger)]">{msg}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit">Create</Button>
              </div>
            </form>
        </Card>
      )}

      {error && (
        <p role="alert" className="rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_var(--border)]">
          Brands couldn&apos;t be loaded: {error}
        </p>
      )}

      {loading && !data && !error && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1].map((i) => (
            <Card key={i} className="flex flex-col gap-4">
              <div className="flex items-center gap-3"><Skeleton className="h-11 w-11" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div></div>
              <Skeleton className="h-2" />
              <Skeleton className="h-3 w-2/3" />
            </Card>
          ))}
        </div>
      )}

      {data?.data.length === 0 && !open && (
        <EmptyState art={<Spot name="door" />} title="No brands yet" body="Create one to start its Brand Kit and knowledge library."
          action={<Button onClick={() => setOpen(true)}><Plus size={16} aria-hidden />Add your first brand</Button>} />
      )}

      {!!data?.data.length && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.data.map((b, i) => {
            const approved = !!b.active_kit_version_id;
            return (
              <li key={b.id} className={i < 6 ? "rise" : undefined} style={i < 6 ? ({ "--i": i } as CSSProperties) : undefined}>
                <Link href={`/w/${workspaceId}/b/${b.id}/kit`}
                  className="group block h-full rounded-[16px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]">
                  <Card interactive className="flex h-full flex-col gap-4">
                    <div className="flex items-start gap-3">
                      <BrandTile name={b.name} index={i} size={44} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[17px] font-semibold leading-tight text-[var(--text)]">{b.name}</p>
                        <p className="mt-1 flex items-center gap-1.5 truncate text-[13px] text-[var(--text-muted)]">
                          {b.website_url ? <><Globe size={13} aria-hidden className="shrink-0 text-[var(--text-subtle)]" /><span className="truncate">{host(b.website_url)}</span></> : "No website yet"}
                        </p>
                      </div>
                      {b.status !== "active" && <Badge>{b.status}</Badge>}
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                        <span className="text-[var(--text-muted)]">Brand Kit</span>
                        <span className="tabular font-medium text-[var(--text)]">{b.kit_completeness}%</span>
                      </div>
                      <ProgressBar value={b.kit_completeness} tone={b.kit_completeness >= 100 ? "success" : "accent"} label={`${b.name} Brand Kit completeness`} />
                    </div>

                    <div className="mt-auto flex flex-wrap items-center gap-1.5">
                      {b.languages.map((l) => (
                        <span key={l} lang={l} className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]">{LANGUAGES[l]?.replace(/ \(.*\)$/, "") ?? l}</span>
                      ))}
                      <span className="ml-auto">
                        <Badge tone={approved ? "success" : "warning"}>{approved ? "approved" : "not approved yet"}</Badge>
                      </span>
                    </div>
                    <span className="-mb-1 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text)]">
                      Open Brand Kit<ArrowRight size={14} aria-hidden className="transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" />
                    </span>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
