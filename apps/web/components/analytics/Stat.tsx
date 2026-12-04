"use client";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@arcatic/ui";

/**
 * A compact figure: label, number, and the change vs the previous period (arrow + text, never colour alone).
 * Sits in a shared card grid; it has no card of its own.
 */
export function Stat({ label, value, previous, format = (n: number) => n.toLocaleString("en-IN"), hint, invert, vs = "previous period", sample }: {
  label: string; value: number | null; previous?: number | null; format?: (n: number) => string; hint?: string; invert?: boolean;
  /** what the change compares to, e.g. "previous 30 days" */ vs?: string; sample?: boolean;
}) {
  const change = value != null && previous != null && previous > 0 ? (value - previous) / previous : null;
  const flat = change != null && Math.abs(change) < 0.02;
  const good = change == null ? null : invert ? change < 0 : change > 0;
  const Icon = change == null ? null : change > 0.02 ? ArrowUpRight : change < -0.02 ? ArrowDownRight : Minus;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
        <span className="truncate">{label}</span>
        {sample && <span className="shrink-0 rounded-[5px] bg-[var(--surface-3)] px-1.5 text-xs text-[var(--text-muted)]">sample</span>}
      </span>
      <span className="tabular font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[var(--text)]">{value == null ? "—" : format(value)}</span>
      <span className="text-xs text-[var(--text-subtle)]">
        {change == null ? (previous === 0 && value ? "new this period" : hint ?? "no earlier data") : (
          <span className={cn("inline-flex items-center gap-0.5", flat ? "text-[var(--text-muted)]" : good ? "text-[var(--success)]" : "text-[var(--danger)]")}>
            {Icon && <Icon size={14} aria-hidden />}
            {change > 0.02 ? "+" : change < -0.02 ? "−" : ""}{Math.abs(Math.round(change * 100))}% <span className="text-[var(--text-subtle)]">vs {vs}</span>
          </span>
        )}
      </span>
    </div>
  );
}

export const pctFmt = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;
export const money = (minor: number, currency?: string | null) => `${currency ?? ""} ${(minor / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`.trim();
