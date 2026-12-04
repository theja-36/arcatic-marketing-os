import { buttonClass } from "@arcatic/ui";
import { Spot } from "@/components/art/Spots";

export const metadata = { title: "Offline · Arcatic" };

/** Served by the service worker when there is no connection. No customer data is cached offline. */
export default function Offline() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-3 p-6 text-center">
      <Spot name="cat" className="mb-2 h-36 w-52" />
      <h1 className="font-display text-2xl font-semibold">You&apos;re offline</h1>
      <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">Arcatic needs a connection; nothing is stored on this device. Reconnect and try again.</p>
      <a href="/m" className={`mt-3 ${buttonClass("primary", "lg")}`}>Try again</a>
    </main>
  );
}
