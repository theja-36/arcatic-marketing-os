import { cn } from "@arcatic/ui";

/**
 * The muggu (rice-flour kolam drawn on a doorstep) is Arcatic's signature: a grid of dots with one line looping
 * around them. It is the logo mark, the loader, and the way progress is drawn.
 */

/** Logo mark: a 3×3 muggu on an ink tile, the line in marigold. */
export function MugguMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className={cn("shrink-0", className)}>
      <rect width="28" height="28" rx="8" fill="var(--text)" />
      <g fill="var(--bg)">
        {[8, 14, 20].flatMap((y) => [8, 14, 20].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
      </g>
      <path d="M11 5.5C16 5.5 22.5 9 22.5 14S16 22.5 11 22.5C6.5 22.5 5.5 18 9 14s8-3 8 0-4 3-6 0" fill="none" stroke="var(--art-marigold)" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

/** The product name with its mark. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display text-[19px] font-semibold leading-none tracking-[-0.01em] text-[var(--text)]", className)}>
      <MugguMark />
      Arcatic
    </span>
  );
}

/** Loading: a muggu that draws itself, again and again. `label` is read to screen readers. */
export function MugguLoader({ size = 40, label = "Loading", className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-grid place-items-center", className)}>
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <g fill="var(--text-subtle)">
          {[10, 20, 30].flatMap((y) => [10, 20, 30].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" />))}
        </g>
        <path className="muggu-loop" pathLength={100} d="M15 5C25 5 35 11 35 20S25 35 15 35C8 35 5 28 10 20s14-6 15 0-6 6-10 0" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <style>{`.muggu-loop{stroke-dasharray:100;stroke-dashoffset:100;animation:muggu-loop 1.8s cubic-bezier(.65,0,.35,1) infinite}
@keyframes muggu-loop{0%{stroke-dashoffset:100}55%{stroke-dashoffset:0}100%{stroke-dashoffset:-100}}
@media (prefers-reduced-motion:reduce){.muggu-loop{animation:none;stroke-dashoffset:0}}`}</style>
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
 * Progress through stages drawn as a muggu line: a dot per stage, the line drawn in up to the last stage reached.
 * `done` is how many stages are complete (0..stages.length). Dots, line and labels share one grid of equal columns.
 */
export function MugguTrack({ stages, done, className }: { stages: Array<{ label: string; count?: number }>; done: number; className?: string }) {
  const n = Math.max(stages.length, 2);
  const x = (i: number) => 50 + i * 100;
  const seg = (i: number) => `C${x(i) + 30} ${i % 2 ? 44 : 6} ${x(i) + 70} ${i % 2 ? 44 : 6} ${x(i + 1)} 25`;
  const path = (k: number) => `M${x(0)} 25 ${Array.from({ length: k }, (_, i) => seg(i)).join(" ")}`;
  const reached = Math.max(0, Math.min(n - 1, done - 1));
  return (
    <div className={cn("w-full", className)}>
      <div className="relative h-[50px]">
        <svg viewBox={`0 0 ${n * 100} 50`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <path d={path(n - 1)} fill="none" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {reached > 0 && <path d={path(reached)} pathLength={100} className="art-draw" style={{ ["--len" as string]: 100, ["--delay" as string]: ".2s" }} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        </svg>
        {stages.map((s, i) => (
          <span key={s.label} aria-hidden style={{ left: `${((i + 0.5) / n) * 100}%` }}
            className={cn("absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-500", i < done ? "bg-[var(--accent)] shadow-[0_0_0_4px_var(--surface)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_2px_var(--border-strong),0_0_0_4px_var(--surface)]")} />
        ))}
      </div>
      <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {stages.map((s, i) => (
          <li key={s.label} className="flex flex-col items-center text-center">
            {s.count !== undefined && <span className={cn("tabular font-display text-xl font-medium leading-tight", i < done ? "text-[var(--text)]" : "text-[var(--text-muted)]")}>{s.count}</span>}
            <span className="text-xs text-[var(--text-subtle)]">{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
