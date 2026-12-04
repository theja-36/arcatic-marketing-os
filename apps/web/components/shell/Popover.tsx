"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@arcatic/ui";

/**
 * A button that opens a small panel. Closes on outside click, Escape, or when `close()` is called.
 * The panel fades and rises a few pixels from where it opens.
 */
export function Popover({ trigger, children, align = "start", side = "bottom", className, label }: {
  trigger: (p: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); (ref.current?.querySelector("button") as HTMLButtonElement | null)?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label={label}
            initial={{ opacity: 0, y: side === "bottom" ? -4 : 4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: side === "bottom" ? -4 : 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={cn("absolute z-50 min-w-[14rem] rounded-[14px] bg-[var(--surface)] p-1.5 shadow-[inset_0_0_0_1px_var(--border),var(--shadow-3)]",
              side === "bottom" ? "top-[calc(100%+6px)]" : "bottom-[calc(100%+6px)]", align === "end" ? "right-0 origin-top-right" : "left-0 origin-top-left", className)}>
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** A row inside a popover menu. */
export const menuItem = "flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-sm text-[var(--text)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] [&_svg]:size-4 [&_svg]:text-[var(--text-subtle)]";
