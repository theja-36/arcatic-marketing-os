"use client";

export type BrandOption = { id: string; name: string };

/** null = every brand. An array (possibly empty while choosing) = only those. */
export function BrandPicker({ name, brands, value, onChange }: { name: string; brands: BrandOption[]; value: string[] | null; onChange: (v: string[] | null) => void }) {
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-medium">Brand access</legend>
      <label className="flex min-h-6 items-center gap-2"><input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} /> All brands, including new ones</label>
      <label className="flex min-h-6 items-center gap-2"><input type="radio" name={name} checked={value !== null} onChange={() => onChange([])} /> Only these brands</label>
      {value !== null && (
        <div className="ml-6 flex flex-wrap gap-x-4 gap-y-1">
          {brands.map((b) => (
            <label key={b.id} className="flex min-h-6 items-center gap-2">
              <input type="checkbox" checked={value.includes(b.id)} onChange={(e) => onChange(e.target.checked ? [...value, b.id] : value.filter((x) => x !== b.id))} /> {b.name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
