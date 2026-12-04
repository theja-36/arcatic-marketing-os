import type { ComponentProps, HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export const cn = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");
/** Whether the caller already set this utility (e.g. `h-`, `w-`, `mb-`), so a default doesn't fight it in the stylesheet. */
const sets = (className: string | undefined, prefix: string) => new RegExp(`(^|\\s)(!?)${prefix}`).test(className ?? "");

/* ---- buttons ------------------------------------------------------------------------------------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type Size = "sm" | "md" | "lg";
const variants: Record<Variant, string> = {
  primary: "bg-[var(--accent)] text-[var(--accent-fg)] shadow-[inset_0_1px_0_rgb(255_255_255/18%),0_1px_2px_rgb(120_40_0/22%)] hover:bg-[var(--accent-ink)]",
  secondary: "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-1)] hover:bg-[var(--surface-2)]",
  soft: "bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:bg-[color-mix(in_srgb,var(--accent)_18%,var(--surface))]",
  ghost: "bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]",
  danger: "bg-[color-mix(in_srgb,var(--danger)_11%,var(--surface))] text-[var(--danger)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_30%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger)_18%,var(--surface))]",
};
const sizes: Record<Size, string> = {
  sm: "h-8 gap-1.5 rounded-[8px] px-3 text-[13px]",
  md: "h-10 gap-2 rounded-[var(--radius-sm)] px-4 text-sm",
  lg: "h-12 gap-2 rounded-[12px] px-5 text-[15px]",
};
const buttonBase = "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-[background-color,color,box-shadow,transform] duration-[var(--dur)] ease-[var(--ease)] active:scale-[.97] [&_svg]:shrink-0";

/** Buttons press down a little; hover is a colour step only. */
export function Button({ variant = "primary", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return (
    <button
      className={cn(
        buttonBase,
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]",
        "disabled:pointer-events-none disabled:opacity-45",
        sizes[size],
        variants[variant],
        className,
      )}
      {...p}
    />
  );
}

/** Same look as Button, for links: `<Link className={buttonClass("secondary")}>`. */
export const buttonClass = (variant: Variant = "primary", size: Size = "md") => cn(buttonBase, sizes[size], variants[variant]);

/* ---- surfaces ------------------------------------------------------------------------------------------ */

/** A raised paper surface. `interactive` adds a hover step for cards that are links. */
export function Card({ className, interactive, ...p }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  // cn() only joins, and the stylesheet order would let p-6 beat a smaller padding the caller asked for
  const padded = /(^|\s)p-\d/.test(className ?? "");
  return (
    <div
      className={cn(
        "rounded-[16px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]",
        interactive && "transition-[box-shadow,transform] duration-200 ease-[var(--ease)] hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-2)]",
        !padded && "p-5 sm:p-6",
        className,
      )}
      {...p}
    />
  );
}

/** Card heading row: title on the left, an optional link or action on the right. */
export function CardHeader({ title, action, description, className }: { title: ReactNode; action?: ReactNode; description?: ReactNode; className?: string }) {
  return (
    <div className={cn(!sets(className, "mb-") && "mb-4", "flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-medium leading-tight text-[var(--text)]">{title}</h2>
        {description && <p className="mt-1 text-[13px] text-[var(--text-muted)]">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2 text-[13px]">{action}</div>}
    </div>
  );
}

/* ---- form controls ------------------------------------------------------------------------------------- */

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("field", !sets(className, "h-") && "h-10", className)} {...p} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("field leading-relaxed", !sets(className, "min-h-") && "min-h-24", className)} {...p} />;
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("field", !sets(className, "h-") && "h-10", className)} {...p} />;
}

export function Label({ className, ...p }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-[13px] font-medium text-[var(--text)]", className)} {...p} />;
}

/** Label, control and an optional hint or error, stacked. */
export function Field({ label, hint, error, htmlFor, children, className }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <p role="alert" className="mt-1.5 text-[13px] text-[var(--danger)]">{error}</p> : hint ? <p className="mt-1.5 text-[13px] text-[var(--text-subtle)]">{hint}</p> : null}
    </div>
  );
}

/** A row of mutually exclusive options (view switchers, filters). */
export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex gap-1 rounded-[12px] bg-[var(--surface-2)] p-1", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn("inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)] ease-[var(--ease)] [&_svg]:size-4",
              on ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---- status ------------------------------------------------------------------------------------------- */

const tones = {
  neutral: "bg-[var(--surface-2)] text-[var(--text-muted)]",
  success: "bg-[color-mix(in_srgb,var(--success)_13%,transparent)] text-[var(--success)]",
  warning: "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-[var(--warning)]",
  danger: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
  accent: "bg-[var(--accent-soft)] text-[var(--accent-ink)]",
  info: "bg-[color-mix(in_srgb,var(--info)_12%,transparent)] text-[var(--info)]",
} as const;

/** Status chip: always dot + text, so state is never conveyed by colour alone. */
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-xs font-medium", tones[tone])}>
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", !sets(className, "h-") && "h-4", !sets(className, "w-") && "w-full", className)} />;
}

/** A keyboard key. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-b-2 border-[var(--border-strong)] bg-[var(--surface)] px-1 font-sans text-[11px] font-medium text-[var(--text-muted)]">{children}</kbd>;
}

/* ---- page structure ------------------------------------------------------------------------------------ */

/** Page title block: context line, display heading, optional description, actions and a small illustration. */
export function PageHeader({ eyebrow, title, description, actions, art }: { eyebrow?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode; art?: ReactNode }) {
  return (
    <header className="rise mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-8">
      <div className="flex min-w-0 items-center gap-5">
        {art && <div aria-hidden className="hidden h-[72px] w-[96px] shrink-0 sm:block [&>svg]:h-full [&>svg]:w-full">{art}</div>}
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
          <h1 className="font-display text-[28px] font-medium leading-[1.12] tracking-[-0.02em] text-[var(--text)] sm:text-[32px]">{title}</h1>
          {description && <div className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--text-muted)]">{description}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A large number with a label; `sample` marks demo data so it can't be mistaken for real results. */
export function Metric({ label, value, hint, sample }: { label: string; value: ReactNode; hint?: ReactNode; sample?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">{label}{sample && <span className="rounded-[5px] bg-[var(--surface-3)] px-1.5 text-xs text-[var(--text-muted)]">sample</span>}</p>
      <p className="tabular font-display mt-1.5 text-[30px] font-medium leading-none tracking-[-0.02em] text-[var(--text)]">{value}</p>
      {hint && <p className="mt-1.5 text-[13px] text-[var(--text-subtle)]">{hint}</p>}
    </div>
  );
}

/** Nothing here yet: an illustration, what this place is for, and the one thing to do next. */
export function EmptyState({ title, body, action, art, compact }: { title: string; body: ReactNode; action?: ReactNode; art?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn("rise flex flex-col items-center text-center", compact ? "gap-2 px-4 py-8" : "gap-3 rounded-[16px] bg-[var(--surface)] px-6 py-12 shadow-[inset_0_0_0_1px_var(--border)]")}>
      {art && <div aria-hidden className={cn("mb-1 [&>svg]:h-full [&>svg]:w-full", compact ? "h-24 w-36" : "h-36 w-52")}>{art}</div>}
      <p className="font-display text-lg font-medium text-[var(--text)]">{title}</p>
      <div className="max-w-md text-[14px] leading-relaxed text-[var(--text-muted)]">{body}</div>
      {action && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Progress as a filled bar (animated with transform, never width). */
export function ProgressBar({ value, tone = "accent", label }: { value: number; tone?: "accent" | "success" | "warning"; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const fill = tone === "success" ? "bg-[var(--success)]" : tone === "warning" ? "bg-[var(--warning)]" : "bg-[var(--accent)]";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-3)]" role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full w-full origin-left rounded-full transition-transform duration-500 ease-[var(--ease)]", fill)} style={{ transform: `scaleX(${v / 100})` }} />
    </div>
  );
}

/** Initials on a festival colour picked from the name, so the same person always gets the same colour. */
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const palette = ["#c8430f", "#2f3a8f", "#3e7a4c", "#a35b00", "#8a3b6b", "#2b6f78"];
  const n = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const initials = name.trim().split(/\s+/).map((w) => [...w][0] ?? "").slice(0, 2).join("").toUpperCase() || "?";
  return (
    <span aria-hidden className={cn("inline-grid shrink-0 place-items-center rounded-full font-medium text-white", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38), background: palette[n % palette.length] }}>
      {initials}
    </span>
  );
}

export const jobTone = (s: string) =>
  s === "succeeded" ? "success" : s === "failed" ? "danger" : s === "running" ? "accent" : s === "cancelled" || s === "cancelling" ? "warning" : "neutral";
