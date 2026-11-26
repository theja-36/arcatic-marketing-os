import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--shadow-1)] hover:brightness-110 active:brightness-95",
  secondary: "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-1)] hover:bg-[var(--surface-2)]",
  ghost: "bg-transparent text-[var(--text)] hover:bg-[var(--surface-2)]",
  danger: "bg-[var(--danger)] text-[var(--bg)] hover:brightness-110",
};

export function Button({ variant = "primary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-[var(--radius-sm)] px-4 text-sm font-medium transition duration-[var(--dur)] ease-[var(--ease)]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...p}
    />
  );
}

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  // cn() only joins, and the stylesheet order would let p-5 beat a smaller padding the caller asked for
  const padded = /(^|\s)p-\d/.test(className ?? "");
  return <div className={cn("rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-1)]", !padded && "p-5", className)} {...p} />;
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]",
        "placeholder:text-[var(--text-subtle)] focus:outline focus:outline-2 focus:outline-[var(--ring)]",
        className,
      )}
      {...p}
    />
  );
}

const tones = {
  neutral: "bg-[var(--surface-2)] text-[var(--text-muted)]",
  success: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]",
  warning: "bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-[var(--warning)]",
  danger: "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]",
  accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
} as const;

/** Status chip: always dot + text, so state is never conveyed by colour alone. */
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone])}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton h-4 w-full", className)} />;
}

/** Page title block: eyebrow, display heading, optional description and actions. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="rise mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="font-display text-[28px] font-semibold">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A large number with a label; `sample` marks demo data so it can't be mistaken for real results. */
export function Metric({ label, value, hint, sample }: { label: string; value: ReactNode; hint?: ReactNode; sample?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow flex items-center gap-1.5">{label}{sample && <span className="rounded bg-[var(--surface-3)] px-1 text-[10px] normal-case tracking-normal text-[var(--text-muted)]">sample</span>}</p>
      <p className="tabular font-display mt-1 text-[32px] font-semibold leading-none">{value}</p>
      {hint && <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-10 text-center">
      <p className="font-display text-lg font-semibold text-[var(--text)]">{title}</p>
      <p className="max-w-sm text-sm text-[var(--text-muted)]">{body}</p>
      {action}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-[var(--accent)] transition-[width]" style={{ width: `${v}%` }} />
    </div>
  );
}

export const jobTone = (s: string) =>
  s === "succeeded" ? "success" : s === "failed" ? "danger" : s === "running" ? "accent" : s === "cancelled" || s === "cancelling" ? "warning" : "neutral";
