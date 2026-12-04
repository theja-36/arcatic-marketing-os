"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";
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
    <div role="alert" className="pop fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-[16px] bg-[var(--surface)] p-3 pl-4 text-sm shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--danger)_35%,transparent),var(--shadow-3)] md:bottom-5">
      <CloudOff size={18} aria-hidden className="shrink-0 text-[var(--danger)]" />
      <p className="min-w-0 flex-1">Some of this page couldn&rsquo;t be loaded, so it may look empty. Nothing was lost.</p>
      <button type="button" className="h-9 shrink-0 rounded-[10px] px-3 font-medium shadow-[inset_0_0_0_1px_var(--border-strong)] transition-colors hover:bg-[var(--surface-2)]" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}
