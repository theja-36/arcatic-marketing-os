"use client";
import { useEffect } from "react";
import { Button, EmptyState } from "@arcatic/ui";
import { Spot } from "@/components/art/Spots";

/** Shown when a page crashes while rendering. The message itself is never shown: it can contain internals. */
export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert" className="mx-auto grid min-h-[60dvh] w-full max-w-xl place-items-center p-6">
      <EmptyState
        art={<Spot name="kite-loose" />}
        title="This page hit a problem"
        body={`Nothing you saved is lost. Try again; if it keeps happening, tell your administrator${error.digest ? ` and quote reference ${error.digest}` : ""}.`}
        action={<Button onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
