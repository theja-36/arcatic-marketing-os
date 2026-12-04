import { Spot } from "@/components/art/Spots";

export const metadata = { title: "Offline · Arcatic" };

/** Served by the service worker when there is no connection. No customer data is cached offline. */
export default function Offline() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-3 p-6 text-center">
      <Spot name="cat" className="mb-2 h-36 w-52" />
      <h1 className="font-display text-2xl font-medium">You&apos;re offline</h1>
      <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">Arcatic needs a connection to show your approvals, calendar and media. Nothing is stored on this device. Reconnect and try again.</p>
      <a href="/m" className="mt-3 inline-flex h-11 items-center rounded-[12px] bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-fg)]">Try again</a>
    </main>
  );
}
