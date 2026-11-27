"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChevronsUpDown } from "lucide-react";
import { brandFromPath, sectionFor } from "@/lib/nav";

export interface BrandLite { id: string; name: string }

/** Sent on `window` when a brand is added or renamed. */
export const BRANDS_CHANGED = "arcatic:brands-changed";

/** The brand every section is scoped to. Switching keeps you in the same section. */
export function BrandSwitcher({ ws, brands, current }: { ws: string; brands: BrandLite[]; current: string | null }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => { if (current) try { localStorage.setItem(`arcatic:brand:${ws}`, current); } catch { /* ignore */ } }, [ws, current]);
  if (!brands.length) return null;
  const change = (id: string) => {
    const from = brandFromPath(path);
    router.push(from ? path.replace(`/b/${from}`, `/b/${id}`).split("/").slice(0, 6).join("/") : `/w/${ws}/b/${id}/${sectionFor(path)?.key === "home" ? "kit" : "content"}`);
  };
  return (
    <label className="relative inline-flex min-w-0 flex-1 items-center sm:flex-none">
      <span className="sr-only">Brand</span>
      <select value={current ?? ""} onChange={(e) => change(e.target.value)}
        className="h-9 w-full max-w-[16rem] appearance-none truncate rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] py-0 pl-3 pr-8 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-2)]">
        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <ChevronsUpDown size={14} aria-hidden className="pointer-events-none absolute right-2.5 text-[var(--text-subtle)]" />
    </label>
  );
}
