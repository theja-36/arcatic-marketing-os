"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@arcatic/ui";

/**
 * A confirmation dialog in place of the browser's confirm():
 *   if (!(await confirmAction({ title: "Delete this draft?", body: "…", confirm: "Delete", tone: "danger" }))) return;
 * <ConfirmHost /> is mounted once in the root layout. Escape or the scrim cancels; focus starts on Cancel.
 */
type Ask = { title: string; body?: ReactNode; confirm?: string; cancel?: string; tone?: "danger" | "primary" };
type Pending = Ask & { resolve: (ok: boolean) => void };
let push: ((p: Pending) => void) | null = null;

export function confirmAction(ask: Ask): Promise<boolean> {
  if (!push) return Promise.resolve(typeof window !== "undefined" && window.confirm(ask.title));   // host not mounted (tests)
  return new Promise((resolve) => push!({ ...ask, resolve }));
}

export function ConfirmHost() {
  const [cur, setCur] = useState<Pending | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { push = setCur; return () => { push = null; }; }, []);
  useEffect(() => {
    if (!cur) return;
    const prev = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); };
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); prev?.focus?.(); };
  }, [cur]);
  const done = (ok: boolean) => { cur?.resolve(ok); setCur(null); };
  return (
    <AnimatePresence>
      {cur && (
        <div className="fixed inset-0 z-[80] grid place-items-center p-4">
          <motion.div aria-hidden className="absolute inset-0 bg-[var(--overlay)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={() => done(false)} />
          <motion.div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={cur.body ? "confirm-body" : undefined}
            initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.98 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md rounded-[20px] bg-[var(--surface)] p-6 shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)]">
            <h2 id="confirm-title" className="font-display text-xl font-medium leading-snug">{cur.title}</h2>
            {cur.body && <div id="confirm-body" className="mt-2 text-[15px] leading-relaxed text-[var(--text-muted)]">{cur.body}</div>}
            <div className="mt-6 flex justify-end gap-2">
              <Button ref={cancelRef} variant="secondary" onClick={() => done(false)}>{cur.cancel ?? "Cancel"}</Button>
              <Button variant={cur.tone === "danger" ? "danger" : "primary"} onClick={() => done(true)}>{cur.confirm ?? "Continue"}</Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
