"use client";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleSlash } from "lucide-react";
import { Button, Card, ProgressBar, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { MugguLoader } from "@/components/art/Muggu";

type Job = { status: string; progress: number; error: { message: string } | null; events: Array<{ message: string | null }>; output: unknown };

/** Live progress for one background job; calls onDone when it finishes. */
export function JobProgress({ workspaceId, jobId, label, onDone }: { workspaceId: string; jobId: string; label: string; onDone: (job: Job) => void }) {
  const [job, setJob] = useState<Job>();
  const [cancelError, setCancelError] = useState("");
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let stop = false;
    let finished = false;
    const load = async () => {
      try {
        const j = await api<Job>(`/workspaces/${workspaceId}/jobs/${jobId}`);
        if (stop) return;
        setJob(j);
        if (!finished && ["succeeded", "failed", "cancelled"].includes(j.status)) {
          finished = true;
          done.current(j);
        }
      } catch {
        /* keep last */
      }
    };
    void load();
    const ch = supabase().channel(`job:${jobId}`).on("postgres_changes", { event: "*", schema: "public", table: "generation_jobs", filter: `id=eq.${jobId}` }, () => void load()).subscribe();
    const t = setInterval(load, 4000);
    return () => {
      stop = true;
      clearInterval(t);
      void supabase().removeChannel(ch);
    };
  }, [workspaceId, jobId]);
  if (!job || job.status === "succeeded") return null;
  const last = [...job.events].reverse().find((e) => e.message)?.message;
  const failed = job.status === "failed";
  const stopped = job.status === "cancelled";
  const running = !failed && !stopped;
  return (
    <Card className={cn("flex flex-col gap-3", failed && "shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_35%,transparent),var(--shadow-1)]")}>
      <div className="flex items-center gap-3">
        {running ? <MugguLoader size={28} label={label} /> : (
          <span aria-hidden className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", failed ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : "bg-[var(--surface-2)] text-[var(--text-muted)]")}>
            {failed ? <CircleAlert size={16} /> : <CircleSlash size={16} />}
          </span>
        )}
        <span className="min-w-0 flex-1 text-sm font-medium">{failed ? `${label} failed` : stopped ? `${label} cancelled` : `${label}…`}</span>
        <span className="tabular font-display text-[17px] font-medium text-[var(--text-muted)]">{job.progress}%</span>
      </div>
      <ProgressBar value={job.progress} tone={failed ? "warning" : "accent"} label={label} />
      {(job.error?.message ?? last) && <p className={cn("text-[13px]", failed ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>{job.error?.message ?? last}</p>}
      {(failed || stopped) && <p className="text-[13px] text-[var(--text-muted)]">No credits were charged for it.</p>}
      {(job.status === "queued" || job.status === "running") && (
        <div>
          <Button variant="ghost" size="sm" onClick={() => { setCancelError(""); api(`/workspaces/${workspaceId}/jobs/${jobId}/cancel`, { method: "POST" }).then(() => setJob({ ...job, status: "cancelling" })).catch((e: Error) => setCancelError(e.message)); }}>Cancel</Button>
        </div>
      )}
      {cancelError && <p role="alert" className="text-[13px] text-[var(--danger)]">{cancelError}</p>}
    </Card>
  );
}
