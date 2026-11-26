"use client";
import { useState } from "react";
import { Button, Card, Input } from "@arcatic/ui";
import { supabase } from "@/lib/supabase";
import { nextCookieHeader } from "@/lib/next-cookie";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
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
    <main id="main" className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold">Arcatic</h1>
      <p className="mb-6 text-sm text-[var(--text-muted)]">Your brand, planned, made and measured in one place.</p>
      <Card>
        {state === "sent" ? (
          <p className="text-sm">Check <strong>{email}</strong> for a sign-in link.</p>
        ) : (
          <form onSubmit={send} className="flex flex-col gap-3">
            <label className="text-sm font-medium" htmlFor="email">Work email</label>
            <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email me a sign-in link"}</Button>
            {state === "error" && <p className="text-sm text-[var(--danger)]">{error}</p>}
          </form>
        )}
      </Card>
      {demo && (
        <Card className="mt-4">
          <p className="text-sm font-semibold">Local demo sign-in</p>
          <p className="mb-3 mt-1 text-xs text-[var(--text-muted)]">Sample users on this machine only. No email is sent.</p>
          <div className="flex flex-col gap-2">
            {[["Customer owner", "demo-owner@arcatic.test"], ["Editor", "demo-editor@arcatic.test"], ["Reviewer / approver", "demo-reviewer@arcatic.test"], ["Service desk manager (staff)", "demo-manager@arcatic.test"], ["Service desk specialist (staff)", "demo-specialist@arcatic.test"]].map(([label, email]) => (
              <Button key={email} type="button" variant="secondary" disabled={state === "sending"} onClick={() => demoSignIn(email!)}>Sign in as {label}</Button>
            ))}
          </div>
        </Card>
      )}
    </main>
  );
}
