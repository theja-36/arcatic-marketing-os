"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Button, Input } from "@arcatic/ui";

/**
 * Typed confirmation for money-moving actions: the person must type `phrase` exactly.
 * The database checks the same phrase again, so this is not only a UI guard.
 * Looks like the shell's confirmAction() dialog; Escape (or the scrim, when idle) cancels.
 */
export function ConfirmDialog({ title, summary, phrase, actionLabel, danger, onConfirm, onClose }: {
  title: string; summary: string; phrase: string | null; actionLabel: string; danger?: boolean;
  onConfirm: (typed: string | undefined) => Promise<void>; onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const ok = !phrase || typed.trim() === phrase;
  // with nothing to type, start on Cancel (as confirmAction does) so Enter never approves by accident
  useEffect(() => { if (!phrase) cancelRef.current?.focus(); }, [phrase]);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="fixed inset-0 z-50 grid place-items-center p-4" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <motion.div aria-hidden className="absolute inset-0 bg-[var(--overlay)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} onClick={() => !busy && onClose()} />
      <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex w-full max-w-md flex-col gap-4 rounded-[20px] bg-[var(--surface)] p-6 shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)]">
        <div>
          <h2 id="confirm-title" className="font-display text-xl font-medium leading-snug">{title}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--text-muted)]">{summary}</p>
        </div>
        {phrase && (
          <label className="flex flex-col gap-2 text-sm">
            <span className="text-[var(--text-muted)]">Type <code className="rounded-[6px] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--text)]">{phrase}</code> to confirm</span>
            <Input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Confirmation" autoComplete="off" spellCheck={false} aria-invalid={typed.length > 0 && !ok ? true : undefined} />
          </label>
        )}
        {err && <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{err}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <Button ref={cancelRef} variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} disabled={!ok || busy} onClick={async () => {
            setBusy(true); setErr(undefined);
            try { await onConfirm(phrase ? typed.trim() : undefined); onClose(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? "Working…" : actionLabel}</Button>
        </div>
      </motion.div>
    </div>
  );
}
