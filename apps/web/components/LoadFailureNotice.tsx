"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LOAD_FAILURE_EVENT } from "@/lib/load-failure";

/** Without this, a failing server looked the same as an empty workspace. */
export function LoadFailureNotice() {
  const path = usePathname();
  const [failedOn, setFailedOn] = useState<string | null>(null);
  useEffect(() => {
    const on = () => setFailedOn(window.location.pathname);
    window.addEventListener(LOAD_FAILURE_EVENT, on);
    return () => window.removeEventListener(LOAD_FAILURE_EVENT, on);
  }, []);
  if (failedOn !== path) return null;
  return (
    <div role="alert" className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-[var(--radius)] border border-[var(--danger)] bg-[var(--surface)] p-3 text-sm shadow-[var(--shadow-3)] md:bottom-4">
      <p className="min-w-0 flex-1">Some of this page couldn&rsquo;t be loaded, so it may look empty. Nothing was lost.</p>
      <button type="button" className="h-9 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3 font-medium" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}
