import { cn } from "@arcatic/ui";

/**
 * Brand marks and progress, "ink and paper" style (2026-12-04). The file keeps its old name and export names
 * (MugguMark, MugguLoader, MugguTrack) so callers don't change; the drawings are now a speech bubble and ink lines.
 */

/** Logo mark: a speech bubble with two eyes, accent fill, ink outline. */
export function MugguMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className={cn("shrink-0", className)}>
      <path d="M4.5 6.5A3 3 0 0 1 7.5 3.5h13a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H12l-5.5 5v-5h1A3 3 0 0 1 4.5 15.5z" fill="var(--accent)" stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="10.5" cy="11" r="1.5" fill="#141414" />
      <circle cx="17.5" cy="11" r="1.5" fill="#141414" />
    </svg>
  );
}
export const Mark = MugguMark;

/** The product name with its mark. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display text-[19px] font-semibold leading-none tracking-[-0.02em] text-[var(--text)]", className)}>
      <MugguMark />
      Arcatic
    </span>
  );
}

/** Loading: three ink dots taking turns, like someone typing. `label` is read to screen readers. */
export function MugguLoader({ size = 40, label = "Loading", className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-grid place-items-center", className)}>
      <svg width={size} height={size / 2} viewBox="0 0 40 20" aria-hidden>
        {[8, 20, 32].map((cx, i) => <circle key={cx} className="ink-dot" style={{ animationDelay: `${i * 0.16}s` }} cx={cx} cy="10" r="3.2" fill="var(--ink)" />)}
      </svg>
      <style>{`.ink-dot{transform-box:fill-box;transform-origin:center;animation:ink-dot 1s ease-in-out infinite}
@keyframes ink-dot{0%,60%,100%{transform:translateY(0);opacity:.35}30%{transform:translateY(-4px);opacity:1}}
@media (prefers-reduced-motion:reduce){.ink-dot{animation:none;opacity:.7}}`}</style>
    </span>
  );
}

/** A page-level loading state: the loader and a short line under it. */
export function PageLoading({ text = "Loading" }: { text?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-[13px] text-[var(--text-subtle)]">
      <MugguLoader label={text} />
      <span aria-hidden>{text}</span>
    </div>
  );
}

/**
 * Progress through stages: one ink circle per stage on a straight line, filled in up to the last stage reached.
 * `done` is how many stages are complete (0..stages.length). Dots, line and labels share one grid of equal columns.
 */
export function MugguTrack({ stages, done, className }: { stages: Array<{ label: string; count?: number }>; done: number; className?: string }) {
  const n = Math.max(stages.length, 2);
  const reached = Math.max(0, Math.min(n - 1, done - 1));
  const pct = (i: number) => ((i + 0.5) / n) * 100;
  return (
    <div className={cn("w-full", className)}>
      <div className="relative h-8">
        <span aria-hidden className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[var(--border-strong)]" style={{ left: `${pct(0)}%`, right: `${100 - pct(n - 1)}%` }} />
        {reached > 0 && <span aria-hidden className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[var(--ink)] transition-[width] duration-500" style={{ left: `${pct(0)}%`, width: `${pct(reached) - pct(0)}%` }} />}
        {stages.map((s, i) => (
          <span key={s.label} aria-hidden style={{ left: `${pct(i)}%` }}
            className={cn("absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[inset_0_0_0_1.5px_var(--ink),0_0_0_4px_var(--surface)]", i < done ? "bg-[var(--accent)]" : "bg-[var(--surface)]")} />
        ))}
      </div>
      <ol className="mt-1 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {stages.map((s, i) => (
          <li key={s.label} className="flex flex-col items-center text-center">
            {s.count !== undefined && <span className={cn("tabular font-display text-xl font-semibold leading-tight", i < done ? "text-[var(--text)]" : "text-[var(--text-muted)]")}>{s.count}</span>}
            <span className="text-xs text-[var(--text-subtle)]">{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
