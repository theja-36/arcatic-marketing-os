"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, EmptyState } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { PageLoading } from "@/components/art/Muggu";
import { Spot } from "@/components/art/Spots";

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
  if (!problem) return <main id="main" className="grid min-h-dvh place-items-center"><PageLoading text="Opening your workspace" /></main>;
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-xl place-items-center p-6">
      <div role="alert" className="w-full">
        <EmptyState art={<Spot name="kite-loose" />} title="Couldn't open your workspace" body={problem}
          action={<Button type="button" variant="secondary" onClick={() => window.location.reload()}>Try again</Button>} />
      </div>
    </main>
  );
}
