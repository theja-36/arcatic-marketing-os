"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button, Field, Input } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { Wordmark } from "@/components/art/Muggu";
import { DoorstepScene } from "@/components/art/Doorstep";

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);

export default function Onboarding() {
  const router = useRouter();
  const [org, setOrg] = useState("");
  const [ws, setWs] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ workspaceId: string }>("/organizations", {
        method: "POST",
        body: JSON.stringify({ organizationName: org, workspaceName: ws || org, workspaceSlug: slug || slugify(ws || org) }),
      });
      router.replace(`/w/${r.workspaceId}`);
    } catch (err) {
      setError(err instanceof ApiError && err.code === "conflict" ? "That workspace address is taken." : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main id="main" className="flex min-h-dvh flex-col px-6 py-8 sm:px-10">
      <Wordmark />
      <div className="mx-auto my-auto grid w-full max-w-5xl items-center gap-12 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="order-last md:order-first">
          <p className="eyebrow rise mb-2">Step 1 of 2 · then add your first brand</p>
          <h1 className="rise font-display text-[34px] font-medium leading-[1.1] tracking-[-0.025em] sm:text-[40px]" style={{ "--i": 1 } as React.CSSProperties}>Set up your workspace</h1>
          <p className="rise mt-3 max-w-md text-[16px] leading-relaxed text-[var(--text-muted)]" style={{ "--i": 2 } as React.CSSProperties}>A workspace holds your brands, team, connected channels and credits. Agencies can add more brands later.</p>
          <form onSubmit={submit} className="rise mt-8 flex max-w-md flex-col gap-5" style={{ "--i": 3 } as React.CSSProperties}>
            <Field label="Business or agency name" htmlFor="org">
              <Input id="org" required placeholder="Annapurna Tiffins" value={org} onChange={(e) => { setOrg(e.target.value); if (!slugTouched) setSlug(slugify(ws || e.target.value)); }} />
            </Field>
            <Field label={<>Workspace name <span className="font-normal text-[var(--text-subtle)]">(optional)</span></>} htmlFor="ws">
              <Input id="ws" value={ws} placeholder={org || "Marketing"} onChange={(e) => { setWs(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value || org)); }} />
            </Field>
            <Field label="Workspace address" htmlFor="slug" hint="Lowercase letters, numbers and dashes" error={error || undefined}>
              <Input id="slug" required pattern="[a-z0-9][a-z0-9-]{1,46}[a-z0-9]" value={slug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} />
            </Field>
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : <>Create workspace <ArrowRight size={17} aria-hidden /></>}</Button>
              <p className="text-[13px] text-[var(--text-subtle)]">Includes a 100-credit trial.</p>
            </div>
          </form>
        </div>
        <div aria-hidden className="pop mx-auto w-full max-w-[22rem] overflow-hidden rounded-[24px] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-2)]">
          <DoorstepScene tall className="h-[320px] w-full md:h-[440px]" />
        </div>
      </div>
    </main>
  );
}
