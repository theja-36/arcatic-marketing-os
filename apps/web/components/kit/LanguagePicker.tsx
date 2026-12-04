"use client";
import { LANGUAGES } from "./fields";

type Value = { primary: string; supported: string[] };

/** The languages a brand writes in, and which one comes first. At least one stays ticked. */
export function LanguagePicker({ value, onChange, disabled }: { value: Value; onChange: (v: Value) => void; disabled?: boolean }) {
  const name = (code: string) => LANGUAGES[code] ?? code;
  // keep any language already saved that isn't in the list, so it can be seen and unticked
  const codes = [...new Set([...Object.keys(LANGUAGES), ...value.supported])];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {codes.map((code) => (
          <label key={code}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border-strong)] transition-[background-color,box-shadow] duration-[var(--dur)] hover:bg-[var(--surface-2)] has-[:checked]:bg-[var(--accent-soft)] has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)] has-[:disabled]:cursor-not-allowed">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" disabled={disabled} checked={value.supported.includes(code)} onChange={(e) => {
              const supported = e.target.checked ? [...new Set([...value.supported, code])] : value.supported.filter((x) => x !== code);
              if (!supported.length) return;
              onChange({ primary: supported.includes(value.primary) ? value.primary : supported[0]!, supported });
            }} /><span>{name(code)}</span>
          </label>
        ))}
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">Main language
        <select className="field field-sm w-auto" disabled={disabled} value={value.primary} onChange={(e) => onChange({ ...value, primary: e.target.value })}>
          {value.supported.map((c) => <option key={c} value={c}>{name(c)}</option>)}
        </select>
      </label>
    </div>
  );
}
