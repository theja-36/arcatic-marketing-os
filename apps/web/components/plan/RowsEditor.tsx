"use client";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, cn } from "@arcatic/ui";

export type Column<T> = {
  key: keyof T & string;
  label: string;
  type?: "text" | "textarea" | "number" | "date" | "list" | "select" | "multiselect";
  options?: readonly string[];
  width?: string;
};

const wide = (t: Column<never>["type"]) => t === "textarea" || t === "list" || t === "multiselect";

/** Generic editor for arrays of objects: every field of every row is editable. */
export function RowsEditor<T extends Record<string, unknown>>({ rows, columns, onChange, newRow, readOnly, addLabel = "Add" }: {
  rows: T[]; columns: Column<T>[]; onChange: (rows: T[]) => void; newRow?: () => T; readOnly?: boolean; addLabel?: string;
}) {
  const set = (i: number, key: string, value: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  return (
    <div className="flex flex-col gap-3">
      {rows.map((row, i) => (
        <div key={i} className="grid gap-3 rounded-[12px] bg-[var(--bg)] p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:grid-cols-2">
          {columns.map((col) => {
            const v = row[col.key];
            const id = `${col.key}-${i}`;
            if (col.type === "multiselect") {
              return (
                <fieldset key={col.key} className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
                  <legend className="mb-1.5 text-[13px] font-medium text-[var(--text-muted)]">{col.label}</legend>
                  <div className="flex flex-wrap gap-1.5 text-[13px]">
                    {col.options?.map((o) => {
                      const on = ((v as string[]) ?? []).includes(o);
                      return (
                        <label key={o} className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 transition-colors duration-[var(--dur)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--ring)]",
                          on ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_40%,transparent)]" : "bg-[var(--surface)] text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:text-[var(--text)]",
                          readOnly && "cursor-default opacity-70")}>
                          <input type="checkbox" className="h-3.5 w-3.5" disabled={readOnly} checked={on}
                            onChange={(e) => set(i, col.key, e.target.checked ? [...((v as string[]) ?? []), o] : ((v as string[]) ?? []).filter((x) => x !== o))} />{o.replace(/_/g, " ")}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            }
            return (
              <label key={col.key} htmlFor={id} className={cn("flex min-w-0 flex-col gap-1.5", wide(col.type) && "sm:col-span-2")}>
                <span className="text-[13px] font-medium text-[var(--text-muted)]">{col.label}</span>
                {col.type === "textarea" ? (
                  <textarea id={id} disabled={readOnly} className="field min-h-20 text-sm" value={String(v ?? "")} onChange={(e) => set(i, col.key, e.target.value)} />
                ) : col.type === "list" ? (
                  <textarea id={id} disabled={readOnly} placeholder="One per line" className="field min-h-20 text-sm"
                    value={((v as string[]) ?? []).join("\n")} onChange={(e) => set(i, col.key, e.target.value.split("\n").map((x) => x.trim()).filter(Boolean))} />
                ) : col.type === "select" ? (
                  <select id={id} disabled={readOnly} className="field h-10 text-sm" value={String(v ?? "")} onChange={(e) => set(i, col.key, e.target.value)}>
                    {col.options?.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : (
                  <Input id={id} disabled={readOnly} type={col.type === "number" ? "number" : col.type === "date" ? "date" : "text"} value={String(v ?? "")}
                    className={col.type === "number" ? "tabular" : undefined}
                    onChange={(e) => set(i, col.key, col.type === "number" ? Number(e.target.value) : e.target.value)} />
                )}
              </label>
            );
          })}
          {!readOnly && (
            <div className="flex justify-end sm:col-span-2">
              <Button variant="ghost" size="sm" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden />Remove</Button>
            </div>
          )}
        </div>
      ))}
      {!readOnly && newRow && <div><Button variant="soft" size="sm" onClick={() => onChange([...rows, newRow()])}><Plus size={15} aria-hidden />{addLabel}</Button></div>}
    </div>
  );
}
