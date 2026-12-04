"use client";
import { useEffect, useState } from "react";
import { ArrowRight, MailCheck } from "lucide-react";
import { Button, Field, Input } from "@arcatic/ui";
import { supabase } from "@/lib/supabase";
import { nextCookieHeader } from "@/lib/next-cookie";
import { DoorstepScene } from "@/components/art/Doorstep";
import { Wordmark } from "@/components/art/Muggu";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  useEffect(() => setExpired(new URLSearchParams(window.location.search).get("link") === "expired"), []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setExpired(false);
    // remember where to go in a cookie so the redirect URL is exactly `<origin>/auth/callback` (the entry on the Supabase allow-list)
    document.cookie = nextCookieHeader(new URLSearchParams(window.location.search).get("next") ?? "/", window.location.protocol === "https:");
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError(error.message);
      setState("error");
    } else setState("sent");
  }

  // Local evaluation only (NEXT_PUBLIC_LOCAL_DEMO=1): one-click sign-in as the seeded demo users. Never set this outside a local machine.
  const demo = process.env.NEXT_PUBLIC_LOCAL_DEMO === "1" && !!process.env.NEXT_PUBLIC_DEMO_PASSWORD;
  async function demoSignIn(email: string) {
    setState("sending");
    const { error } = await supabase().auth.signInWithPassword({ email, password: process.env.NEXT_PUBLIC_DEMO_PASSWORD! });
    if (error) { setError(error.message); setState("error"); return; }
    window.location.assign(new URLSearchParams(window.location.search).get("next") ?? "/");
  }

  return (
    <main id="main" className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* the doorstep: day or night with the theme */}
      <div className="relative order-first h-56 overflow-hidden sm:h-72 lg:order-last lg:h-auto">
        <DoorstepScene className="!absolute inset-0 lg:!hidden" label="A shop doorway at festival time, a marigold garland over the door and lit diyas on the steps" />
        <DoorstepScene tall className="!absolute inset-0 !hidden lg:!block" label="A shop doorway at festival time, a marigold garland over the door and lit diyas on the steps" />
      </div>

      <div className="flex flex-col px-6 py-8 sm:px-12 lg:py-10">
        <Wordmark />
        <div className="my-auto w-full max-w-[26rem] py-10">
          <h1 className="rise font-display text-[34px] font-medium leading-[1.08] tracking-[-0.025em] sm:text-[42px]">Plan, write and publish your brand&apos;s posts</h1>
          <p className="rise mt-3 text-[16px] leading-relaxed text-[var(--text-muted)]" style={{ "--i": 1 } as React.CSSProperties}>In English and Telugu, in your brand&apos;s own voice, with your team approving every post before it goes out.</p>

          <div className="rise mt-8" style={{ "--i": 2 } as React.CSSProperties}>
            {state === "sent" ? (
              <div role="status" className="pop flex gap-3.5 rounded-[16px] bg-[var(--surface)] p-5 shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"><MailCheck size={20} aria-hidden /></span>
                <div>
                  <p className="font-medium">Check your inbox</p>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">We sent a sign-in link to <strong className="font-medium text-[var(--text)]">{email}</strong>. It works once and expires soon.</p>
                  <button type="button" className="mt-3 text-sm font-medium text-[var(--accent-ink)] hover:underline" onClick={() => setState("idle")}>Use a different email</button>
                </div>
              </div>
            ) : (
              <form onSubmit={send} className="flex flex-col gap-4">
                {expired && <p role="alert" className="rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] px-4 py-3 text-sm text-[var(--text)]">That sign-in link has expired or was already used. Send yourself a new one.</p>}
                <Field label="Work email" htmlFor="email" error={state === "error" ? error : undefined}>
                  <Input id="email" type="email" required autoComplete="email" placeholder="you@yourbusiness.in" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 text-[15px]" />
                </Field>
                <Button type="submit" size="lg" disabled={state === "sending"}>{state === "sending" ? "Sending…" : <>Email me a sign-in link <ArrowRight size={17} aria-hidden /></>}</Button>
                <p className="text-[13px] text-[var(--text-subtle)]">No password needed. New here? The same link creates your account.</p>
              </form>
            )}
          </div>

          {demo && (
            <section className="rise mt-10 border-t border-[var(--border)] pt-6" style={{ "--i": 3 } as React.CSSProperties} aria-labelledby="demo-title">
              <p id="demo-title" className="text-sm font-medium">Local demo sign-in</p>
              <p className="mb-3 mt-1 text-[13px] text-[var(--text-muted)]">Sample users on this machine only. No email is sent.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[["Customer owner", "demo-owner@arcatic.test"], ["Editor", "demo-editor@arcatic.test"], ["Reviewer / approver", "demo-reviewer@arcatic.test"], ["Service desk manager (staff)", "demo-manager@arcatic.test"], ["Service desk specialist (staff)", "demo-specialist@arcatic.test"]].map(([label, email]) => (
                  <Button key={email} type="button" variant="secondary" size="sm" className="h-auto min-h-9 justify-start !whitespace-normal py-2 text-left" disabled={state === "sending"} onClick={() => demoSignIn(email!)}>Sign in as {label}</Button>
                ))}
              </div>
            </section>
          )}
        </div>
        <p className="text-xs text-[var(--text-subtle)]">Made for shops, kitchens and studios across India</p>
      </div>
    </main>
  );
}
