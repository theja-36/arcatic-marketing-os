"use client";
import { CircleAlert, CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { Version } from "./types";
import { Card, cn } from "@arcatic/ui";

/** Ready-to-ship checklist from deterministic validation (blocks approval when there are errors). */
export function Checklist({ report, dirty, passedTitle = "Ready to submit" }: { report: Version["validation_report"]; dirty: boolean; passedTitle?: string }) {
  if (!report) return null;
  const all = [...report.issues, ...(report.scene?.issues ?? [])];
  const errors = all.filter((i) => i.severity === "error");
  const warnings = all.filter((i) => i.severity === "warning");
  const ok = report.passed && (report.scene?.passed ?? true);
  const over = !!report.stats?.limit && report.stats.length > report.stats.limit;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-[10px] [&_svg]:size-[18px]",
            ok ? "bg-[color-mix(in_srgb,var(--success)_13%,transparent)] text-[var(--success)]" : "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]")}>
            {ok ? <CircleCheck /> : <CircleAlert />}
          </span>
          {/* older callers pass a title with a tick in it; the icon says that now */}
          <h3 className="font-display text-[17px] font-medium leading-tight">{ok ? passedTitle.replace(/^✓\s*/, "") : "Needs fixes"}</h3>
        </div>
        {report.stats?.limit ? <span className={cn("tabular shrink-0 pt-1.5 text-xs", over ? "font-medium text-[var(--danger)]" : "text-[var(--text-subtle)]")}>{report.stats.length} / {report.stats.limit}</span> : null}
      </div>
      {dirty && <p className="rounded-[10px] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--text-muted)]">Save to re-check your edits.</p>}
      {(errors.length > 0 || warnings.length > 0) && (
        <ul className="flex flex-col gap-2">
          {errors.map((i) => <li key={i.message} className="flex gap-2 text-sm leading-snug text-[var(--danger)]"><CircleX size={16} aria-hidden className="mt-0.5 shrink-0" />{i.message}</li>)}
          {warnings.map((i) => <li key={i.message} className="flex gap-2 text-sm leading-snug text-[var(--warning)]"><TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />{i.message}</li>)}
        </ul>
      )}
      {!all.length && <p className="text-sm leading-relaxed text-[var(--text-muted)]">Brand words, platform limits, disclaimers and claims all check out.</p>}
    </Card>
  );
}
