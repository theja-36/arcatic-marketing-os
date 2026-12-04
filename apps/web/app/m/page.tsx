"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { Avatar, EmptyState, Skeleton, buttonClass } from "@arcatic/ui";
import { useApi } from "@/lib/use-api";
import { Wordmark } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

/** PWA start page: jump straight into the last workspace, or pick one. With none, point to set-up or sign-in rather than a dead end. */
export default function MobileStart() {
  const router = useRouter();
  const me = useApi<{ memberships: Array<{ role: string; workspace: { id: string; name: string } | null }> }>("/me");
  const list = (me.data?.memberships ?? []).filter((m) => m.workspace);
  useEffect(() => {
    let last: string | null = null;
    try { last = localStorage.getItem("arcatic:lastWorkspace"); } catch { /* private mode */ }
    if (list.length === 1) router.replace(`/m/${list[0]!.workspace!.id}`);
    else if (last && list.some((m) => m.workspace!.id === last)) router.replace(`/m/${last}`);
  }, [list.length]);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 bg-[var(--bg)] px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[max(1.25rem,env(safe-area-inset-top))]">
      <Wordmark />
      <div>
        <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em]">Choose a workspace</h1>
        <p className="mt-1.5 text-[15px] text-[var(--text-muted)]">Approvals, quick posts and what&apos;s going out, on your phone.</p>
      </div>

      {me.loading && !me.data && (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-[68px] rounded-[16px]" />)}
        </div>
      )}

      {me.error && (
        <div role="alert">
          <EmptyState art={<Spot name={me.status === 401 ? "door" : "kite-loose"} />} title={me.status === 401 ? "Sign in to continue" : "Couldn't open your workspaces"}
            body={me.status === 401 ? "Sign in once on this phone and your workspaces open here." : <>Your workspaces couldn&apos;t be loaded: {me.error}</>}
            action={<><Link href="/sign-in" className={buttonClass("primary", "lg")}>Sign in</Link><button type="button" className={buttonClass("secondary", "lg")} onClick={() => void me.reload()}>Try again</button></>} />
        </div>
      )}

      {me.data && list.length === 0 && (
        <EmptyState art={<Spot name="door" />} title="No workspace yet"
          body="A workspace holds your brands, posts and team. Set one up first; the phone app opens it from then on."
          action={<><Link href="/onboarding" className={buttonClass("primary", "lg")}>Set up a workspace</Link><Link href="/sign-in" className={buttonClass("ghost", "lg")}>Use another account</Link></>} />
      )}

      {list.length > 0 && (
        <ul className="flex flex-col divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border)]">
          {list.map((m, i) => (
            <li key={m.workspace!.id} className="rise" style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
              <Link href={`/m/${m.workspace!.id}`}
                className="flex min-h-[68px] items-center gap-3.5 px-4 py-3 transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] active:bg-[var(--surface-2)]">
                <Avatar name={m.workspace!.name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[17px] font-semibold">{m.workspace!.name}</span>
                  <span className="block text-[13px] text-[var(--text-muted)]">{m.role.charAt(0).toUpperCase() + m.role.slice(1)}</span>
                </span>
                <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
