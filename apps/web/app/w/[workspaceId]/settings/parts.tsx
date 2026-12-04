import type { ReactNode } from "react";
import { cn } from "@arcatic/ui";

/**
 * Small pieces shared by the settings screens, "ink and paper": quiet messages after an action, a switch row and
 * the danger section. Colour only for state. Roles stay with each caller, because automated checks look for them.
 */

/** A message after an action: green for done, red for what failed. */
export const noteClass = (err?: boolean, className?: string) =>
  cn("rise rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed shadow-[inset_0_0_0_1px_var(--border)]",
    err ? "text-[var(--danger)]" : "text-[var(--success)]",
    className);

/** Something is switched off or needs attention, but nothing failed. */
export const warnClass = (className?: string) =>
  cn("rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--warning)] shadow-[inset_0_0_0_1px_var(--border-strong)]", className);

/** A quiet note on the page background: what's unavailable and why, without alarm. */
export const calmClass = (className?: string) => cn("text-sm leading-relaxed text-[var(--text-muted)]", className);

/** A checkbox with a title and one line on what it changes; the whole row is the target. */
export function CheckRow({ checked, disabled, onChange, title, children }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; title: ReactNode; children?: ReactNode }) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 rounded-[12px] px-3 py-3 transition-colors duration-[var(--dur)]", disabled ? "cursor-not-allowed opacity-70" : "hover:bg-[var(--surface-2)]")}>
      <input type="checkbox" className="mt-0.5 shrink-0" disabled={disabled} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 text-sm">
        <span className="block font-medium text-[var(--text)]">{title}</span>
        {children && <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--text-muted)]">{children}</span>}
      </span>
    </label>
  );
}

/** The danger zone: a quiet hairline section with a red title, for actions that remove things. */
export function DangerPanel({ title, description, children, className }: { title: string; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[var(--radius-lg)] bg-[var(--surface)] p-5 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6", className)}>
      <h2 className="font-display text-[17px] font-semibold leading-tight text-[var(--danger)]">{title}</h2>
      {description && <div className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">{description}</div>}
      <div className="mt-4 flex flex-col gap-3">{children}</div>
    </section>
  );
}
