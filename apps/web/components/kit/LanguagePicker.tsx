"use client";
import { LANGUAGES } from "./fields";

type Value = { primary: string; supported: string[] };

/** The languages a brand writes in, and which one comes first. At least one stays ticked. */
export function LanguagePicker({ value, onChange, disabled }: { value: Value; onChange: (v: Value) => void; disabled?: boolean }) {
  const name = (code: string) => LANGUAGES[code] ?? code;
  // keep any language already saved that isn't in the list, so it can be seen and unticked
  const codes = [...new Set([...Object.keys(LANGUAGES), ...value.supported])];
  return (
    <>
      <div className="flex flex-wrap gap-3">
        {codes.map((code) => (
          <label key={code} className="flex items-center gap-2 text-sm">
            <input type="checkbox" disabled={disabled} checked={value.supported.includes(code)} onChange={(e) => {
              const supported = e.target.checked ? [...new Set([...value.supported, code])] : value.supported.filter((x) => x !== code);
              if (!supported.length) return;
              onChange({ primary: supported.includes(value.primary) ? value.primary : supported[0]!, supported });
            }} />{name(code)}
          </label>
        ))}
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm">Main language
        <select className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2" disabled={disabled} value={value.primary} onChange={(e) => onChange({ ...value, primary: e.target.value })}>
          {value.supported.map((c) => <option key={c} value={c}>{name(c)}</option>)}
        </select>
      </label>
    </>
  );
}
