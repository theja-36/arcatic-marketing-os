"use client";
import { cn } from "@arcatic/ui";

export type BrandOption = { id: string; name: string };

const choice = "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 transition-colors duration-[var(--dur)]";

/** null = every brand. An array (possibly empty while choosing) = only those. */
export function BrandPicker({ name, brands, value, onChange }: { name: string; brands: BrandOption[]; value: string[] | null; onChange: (v: string[] | null) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1.5 text-[13px] font-medium text-[var(--text)]">Brand access</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <label className={cn(choice, value === null ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--surface-2)]")}>
          <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} /> All brands, including new ones
        </label>
        <label className={cn(choice, value !== null ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--surface-2)]")}>
          <input type="radio" name={name} checked={value !== null} onChange={() => onChange([])} /> Only these brands
        </label>
      </div>
      {value !== null && (
        <div className="pop mt-1 flex flex-wrap gap-1.5">
          {brands.map((b) => {
            const on = value.includes(b.id);
            return (
              <label key={b.id} className={cn("flex min-h-9 cursor-pointer items-center gap-2 rounded-full px-3 transition-colors duration-[var(--dur)]", on ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]")}>
                <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked ? [...value, b.id] : value.filter((x) => x !== b.id))} /> {b.name}
              </label>
            );
          })}
          {value.length === 0 && <p className="flex min-h-9 items-center px-1 text-[13px] text-[var(--text-subtle)]">Pick at least one brand</p>}
        </div>
      )}
    </fieldset>
  );
}
