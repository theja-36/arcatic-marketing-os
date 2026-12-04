"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Headset, LogOut, Smartphone, UserRound } from "lucide-react";
import { Avatar, cn } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { supabase } from "@/lib/supabase";
import { Popover, menuItem } from "./Popover";
import { ThemeChoice } from "./ThemeToggle";

/**
 * Who is signed in, and everything that belongs to the person rather than the workspace:
 * switching workspace, day/night, the phone app, the service desk for staff, and signing out.
 */
export function AccountMenu({ workspaceId, staff, compact, side = "top", sub }: { workspaceId: string; staff?: boolean; compact?: boolean; side?: "top" | "bottom"; sub?: string }) {
  const [email, setEmail] = useState<string>("");
  const [name, setName] = useState<string>("");
  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
      setName(String((data.user?.user_metadata as { full_name?: string } | undefined)?.full_name ?? ""));
    }).catch(() => undefined);
  }, []);
  const spaces = useApi<{ data: Array<{ id: string; name: string }> }>("/workspaces");
  const who = name || email.split("@")[0] || "You";
  const [leaving, setLeaving] = useState(false);
  const signOut = async () => {
    setLeaving(true);
    try { await supabase().auth.signOut({ scope: "local" }); } catch { /* signed out locally anyway */ }
    window.location.assign("/sign-in");
  };
  return (
    <Popover label="Account" side={side} align={side === "top" ? "start" : "end"} className="w-[18rem]" trigger={({ open, toggle }) => (
      <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-label={`Account: ${who}`}
        className={cn("flex min-w-0 items-center gap-2.5 rounded-[12px] text-left transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]", compact ? "p-1" : "w-full p-2", open && "bg-[var(--surface-2)]")}>
        <Avatar name={who} size={compact ? 32 : 30} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium leading-tight text-[var(--text)]">{who}</span>
            {(sub || email) && <span className="tabular block truncate text-xs text-[var(--text-subtle)]">{sub ?? email}</span>}
          </span>
        )}
      </button>
    )}>
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-2.5 pb-3 pt-2">
            <Avatar name={who} size={36} />
            <div className="min-w-0"><p className="truncate font-display text-[15px] font-semibold">{who}</p>{email && <p className="truncate text-xs text-[var(--text-subtle)]">{email}</p>}</div>
          </div>
          {(spaces.data?.data.length ?? 0) > 1 && (
            <>
              <p className="px-2.5 pb-1 text-xs text-[var(--text-subtle)]">Workspaces</p>
              <div className="max-h-48 overflow-y-auto">
                {spaces.data!.data.map((w) => (
                  <Link key={w.id} href={`/w/${w.id}`} onClick={close} className={menuItem} aria-current={w.id === workspaceId ? "true" : undefined}>
                    <span className="min-w-0 flex-1 truncate">{w.name}</span>
                    {w.id === workspaceId && <Check aria-label="Current" className="!text-[var(--accent)]" />}
                  </Link>
                ))}
              </div>
              <div className="my-1 h-px bg-[var(--border)]" />
            </>
          )}
          <div className="px-1 py-1.5"><ThemeChoice /></div>
          <div className="my-1 h-px bg-[var(--border)]" />
          <Link href={`/w/${workspaceId}/settings/members`} onClick={close} className={menuItem}><UserRound aria-hidden /> Your account and team</Link>
          <Link href={`/m/${workspaceId}`} onClick={close} className={menuItem}><Smartphone aria-hidden /> Phone view</Link>
          {staff && <Link href="/desk" onClick={close} className={menuItem}><Headset aria-hidden /> Service desk</Link>}
          <div className="my-1 h-px bg-[var(--border)]" />
          <button type="button" onClick={() => void signOut()} disabled={leaving} className={cn(menuItem, "text-[var(--danger)] [&_svg]:!text-[var(--danger)]")}>
            <LogOut aria-hidden /> {leaving ? "Signing out…" : "Sign out"}
          </button>
        </>
      )}
    </Popover>
  );
}
