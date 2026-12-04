"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { MugguLoader, Wordmark } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

/** Arriving from an invite link: a doorstep welcome while the invite is accepted, then straight into the workspace. */
export default function AcceptInvite() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ workspaceId: string }>("/invites/accept", { method: "POST", body: JSON.stringify({ token }) })
      .then((r) => router.replace(`/w/${r.workspaceId}`))
      .catch((e: Error) => setError(e.message));
  }, [token, router]);
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center px-4 py-8 sm:py-12">
      <Link href="/" aria-label="Arcatic home" className="rounded-[8px]"><Wordmark /></Link>
      <div className="flex w-full flex-1 items-center justify-center py-8">
        <div className="rise w-full max-w-md overflow-hidden rounded-[20px] bg-[var(--surface)] text-center shadow-[inset_0_0_0_1px_var(--border),var(--shadow-2)]">
          <div className="bg-[var(--art-sky)] px-6 pt-6">
            <Spot name={error ? "kite-loose" : "door"} className="mx-auto h-40 w-56" />
          </div>
          <div className="flex flex-col items-center gap-3 px-6 pb-7 pt-5 sm:px-8">
            <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.02em]">Join a workspace</h1>
            <p role="status" className={cn("text-[15px] leading-relaxed", error ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>
              {error ? `This invite can't be used: ${error}` : "Joining workspace…"}
            </p>
            {!error && <MugguLoader size={36} label="Joining workspace" />}
            {error && (
              <>
                <p className="text-sm text-[var(--text-muted)]">Invite links last 7 days. Ask the person who invited you for a new one, or check that you&apos;re signed in to the right account.</p>
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <Link href="/sign-in" className={buttonClass("primary")}>Sign in</Link>
                  <Link href="/" className={buttonClass("secondary")}>Open Arcatic</Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
