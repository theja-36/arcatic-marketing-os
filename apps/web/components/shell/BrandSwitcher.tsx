"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "@arcatic/ui";
import { brandFromPath, sectionFor } from "@/lib/nav";
import { Popover, menuItem } from "./Popover";

export interface BrandLite { id: string; name: string; industry?: string | null }

/** Sent on `window` when a brand is added or renamed. */
export const BRANDS_CHANGED = "arcatic:brands-changed";

/** The brand's initial on a tile whose colour stays the same for that brand. */
export function BrandTile({ name, index = 0, size = 32 }: { name: string; index?: number; size?: number }) {
  // ink tiles, comic style: the first brand is solid ink, the others paper with an ink ring and a tint
  const tints = ["var(--ink)", "var(--accent-soft)", "color-mix(in srgb, var(--hl) 50%, var(--surface))", "var(--surface-2)"];
  const solid = index % tints.length === 0;
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-[9px] font-display font-semibold shadow-[inset_0_0_0_1.5px_var(--ink)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.46), background: tints[index % tints.length], color: solid ? "var(--bg)" : "var(--text)" }}>
      {[...name.trim()][0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/** The brand every section is scoped to. Switching keeps you in the same section. */
export function BrandSwitcher({ ws, brands, current, compact }: { ws: string; brands: BrandLite[]; current: string | null; compact?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => { if (current) try { localStorage.setItem(`arcatic:brand:${ws}`, current); } catch { /* ignore */ } }, [ws, current]);
  if (!brands.length) return null;
  const idx = Math.max(0, brands.findIndex((b) => b.id === current));
  const cur = brands[idx]!;
  const change = (id: string) => {
    const from = brandFromPath(path);
    router.push(from ? path.replace(`/b/${from}`, `/b/${id}`).split("/").slice(0, 6).join("/") : `/w/${ws}/b/${id}/${sectionFor(path)?.key === "home" ? "kit" : "content"}`);
  };
  return (
    <Popover label="Choose a brand" className="w-[17rem]" trigger={({ open, toggle }) => (
      <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={`Brand: ${cur.name}. Change brand`}
        className={cn("group flex w-full min-w-0 items-center gap-2.5 rounded-[12px] text-left transition-colors duration-[var(--dur)]",
          compact ? "h-10 px-1.5 hover:bg-[var(--surface-2)]" : "p-2 shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--surface-2)]", open && "bg-[var(--surface-2)]")}>
        <BrandTile name={cur.name} index={idx} size={compact ? 28 : 32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium leading-tight text-[var(--text)]">{cur.name}</span>
          {!compact && <span className="block truncate text-xs text-[var(--text-subtle)]">{brands.length === 1 ? "Your brand" : `${brands.length} brands`}</span>}
        </span>
        <ChevronsUpDown size={15} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
      </button>
    )}>
      {(close) => (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-xs text-[var(--text-subtle)]">Brands</p>
          <div className="max-h-72 overflow-y-auto">
            {brands.map((b, i) => (
              <button key={b.id} type="button" className={cn(menuItem, "h-11")} onClick={() => { close(); if (b.id !== current) change(b.id); }}>
                <BrandTile name={b.name} index={i} size={26} />
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                {b.id === current && <Check aria-label="Current" className="!text-[var(--accent)]" />}
              </button>
            ))}
          </div>
          <div className="my-1 h-px bg-[var(--border)]" />
          <Link href={`/w/${ws}/brands`} onClick={close} className={menuItem}><Plus aria-hidden /> Manage brands</Link>
        </>
      )}
    </Popover>
  );
}
