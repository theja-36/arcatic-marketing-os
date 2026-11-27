"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";

/** Send people to their first workspace, or to onboarding if they have none. */
export default function Root() {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    api<{ data: Array<{ id: string }> }>("/workspaces")
      .then((r) => router.replace(r.data[0] ? `/w/${r.data[0].id}` : "/onboarding"))
      .catch((e) => {
        // only a missing or refused session means "sign in": a server that can't be reached must not look like being signed out
        if (e instanceof ApiError && e.status === 401) router.replace("/sign-in");
        else setProblem(e instanceof ApiError ? e.message : "Arcatic couldn't reach its server.");
      });
  }, [router]);
  if (!problem) return <p className="p-8 text-sm text-[var(--text-muted)]">Loading…</p>;
  return (
    <main id="main" className="p-8 text-sm">
      <p role="alert" className="mb-3">{problem}</p>
      <Button type="button" variant="secondary" onClick={() => window.location.reload()}>Try again</Button>
    </main>
  );
}
