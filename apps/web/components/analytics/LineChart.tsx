"use client";
import { useEffect, useId, useRef, useState } from "react";

type Point = { date: string; value: number };

/** Monotone cubic path through the points: smooth, and never overshoots below a zero day. */
function smoothPath(pts: Array<[number, number]>) {
  const n = pts.length;
  if (n === 0) return "";
  if (n < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1]![0] - pts[i]![0]; m[i] = (pts[i + 1]![1] - pts[i]![1]) / (dx[i] || 1); }
  t[0] = m[0]!; t[n - 1] = m[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const a = m[i - 1]!, b = m[i]!;
    t[i] = a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b);
  }
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, h = dx[i]! / 3;
    d += `C${(x0 + h).toFixed(1)},${(y0 + t[i]! * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1]! * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

const shortDate = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

/**
 * One measure over time: a smooth accent line over a soft area, a quiet grid and muted labels, crosshair tooltip.
 * `previous` draws a comparison as a dashed neutral line (values aligned with `points` by index) and adds a small legend.
 * Single series → no legend; the card title names it. A table view sits next to it.
 */
export function LineChart({ points, label, format = (n) => n.toLocaleString("en-IN"), height = 160, previous }: {
  points: Point[]; label: string; format?: (n: number) => string; height?: number;
  previous?: { label: string; values: number[] };
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  const gid = useId().replace(/:/g, "");
  const empty = points.every((p) => p.value === 0);
  // draw at the real width, so labels stay 12px instead of shrinking with the viewBox
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { const w = Math.round(e?.contentRect.width ?? 0); if (w > 0) setW(w); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [table, empty]);

  const H = height;
  const prev = previous?.values.slice(0, points.length);
  const max = Math.max(1, ...points.map((p) => p.value), ...(prev ?? []));
  const step = (() => { const raw = max / 3; const e = 10 ** Math.floor(Math.log10(raw)); const m = raw / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e; })();
  const top = step * Math.ceil(max / step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const labelW = Math.max(...ticks.map((t) => format(t).length)) * 7 + 10;
  const PAD = { l: Math.min(84, Math.max(32, labelW)), r: 10, t: 10, b: 26 };
  const x = (i: number) => PAD.l + (points.length <= 1 ? (W - PAD.l - PAD.r) / 2 : (i / (points.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const line = smoothPath(points.map((p, i) => [x(i), y(p.value)]));
  const area = points.length > 1 ? `${line}L${x(points.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : "";
  const prevLine = prev?.length ? smoothPath(prev.map((v, i) => [x(i), y(v)])) : "";
  const fit = Math.max(2, Math.floor((W - PAD.l - PAD.r) / 72));
  const every = Math.max(1, Math.ceil(points.length / fit));
  const h = hover !== null ? points[hover] : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {previous && !table && !empty ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-subtle)]">
            <li className="inline-flex items-center gap-1.5"><span aria-hidden className="h-[2.5px] w-4 rounded-full bg-[var(--accent)]" />{label}, this period</li>
            <li className="inline-flex items-center gap-1.5"><svg aria-hidden width="16" height="4"><path d="M0 2H16" stroke="var(--text-subtle)" strokeWidth="1.5" strokeDasharray="4 3" /></svg>{previous.label}</li>
          </ul>
        ) : <span />}
        <button type="button" className="inline-flex min-h-6 items-center rounded-[6px] text-xs font-medium text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:text-[var(--accent-ink)]" onClick={() => setTable(!table)}>{table ? "Show chart" : "Show table"}</button>
      </div>
      {table ? (
        <div className="max-h-64 overflow-auto rounded-[12px] shadow-[inset_0_0_0_1px_var(--border)]">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 bg-[var(--surface)]"><tr className="text-left text-[var(--text-subtle)]"><th className="px-3 py-2 font-normal">Date</th><th className="px-3 py-2 text-right font-normal">{label}</th>{prev && <th className="px-3 py-2 text-right font-normal">{previous!.label}</th>}</tr></thead>
            <tbody>{points.map((p, i) => <tr key={p.date} className="border-t border-[var(--border)]"><td className="px-3 py-1.5">{p.date}</td><td className="tabular px-3 py-1.5 text-right">{format(p.value)}</td>{prev && <td className="tabular px-3 py-1.5 text-right text-[var(--text-muted)]">{prev[i] == null ? "—" : format(prev[i]!)}</td>}</tr>)}</tbody>
          </table>
        </div>
      ) : empty ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[12px] bg-[var(--bg)] text-[13px] text-[var(--text-muted)]" style={{ height }}>
          <svg aria-hidden width="64" height="20" viewBox="0 0 64 20"><path d="M2 16C14 16 18 6 30 8s18 8 32 2" fill="none" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 5" /></svg>
          No data in this period yet.
        </div>
      ) : (
        <div ref={box} className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="block touch-pan-y" role="img" aria-label={`${label} per day`}
            onPointerLeave={() => setHover(null)}
            onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1)); setHover(Math.max(0, Math.min(points.length - 1, i))); }}>
            <defs>
              <linearGradient id={`area-${gid}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            {ticks.map((t, i) => (
              <g key={t}>
                <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={i === 0 ? "var(--border-strong)" : "var(--border)"} strokeWidth={1} strokeDasharray={i === 0 ? undefined : "2 4"} />
                <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--text-subtle)" className="tabular">{format(t)}</text>
              </g>
            ))}
            {points.map((p, i) => (i % every === 0 ? <text key={p.date} x={x(i)} y={H - 6} textAnchor={i === 0 && points.length > 1 ? "start" : "middle"} fontSize={12} fill="var(--text-subtle)">{shortDate(p.date)}</text> : null))}
            {prevLine && <path d={prevLine} fill="none" stroke="var(--text-subtle)" strokeOpacity={0.75} strokeWidth={1.5} strokeDasharray="5 4" strokeLinecap="round" />}
            {area && <path d={area} fill={`url(#area-${gid})`} />}
            <path key={`${points.length}-${points[0]?.date}`} d={line} pathLength={100} className="art-draw" style={{ ["--len" as string]: 100, ["--delay" as string]: "0s", animationDuration: "1.1s" }}
              fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
            {points.length === 1 && <circle cx={x(0)} cy={y(points[0]!.value)} r={4} fill="var(--accent)" />}
            {h && hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--border-strong)" strokeWidth={1} />
                {prev?.[hover] != null && <circle cx={x(hover)} cy={y(prev[hover]!)} r={3} fill="var(--surface)" stroke="var(--text-subtle)" strokeWidth={1.5} />}
                <circle cx={x(hover)} cy={y(h.value)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
          </svg>
          {h && hover !== null && (
            <div className="pointer-events-none absolute top-0 z-10 min-w-28 rounded-[10px] bg-[var(--surface)] px-3 py-2 text-xs shadow-[inset_0_0_0_1px_var(--border),var(--shadow-2)]"
              style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > points.length / 2 ? "translateX(calc(-100% - 10px))" : "translateX(10px)" }}>
              <div className="text-[var(--text-subtle)]">{shortDate(h.date)}</div>
              <div className="tabular mt-0.5 text-[13px] font-medium text-[var(--text)]">{format(h.value)} <span className="font-normal text-[var(--text-muted)]">{label.toLowerCase()}</span></div>
              {prev?.[hover] != null && <div className="tabular mt-0.5 text-[var(--text-muted)]">{format(prev[hover]!)} {previous!.label.toLowerCase()}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
