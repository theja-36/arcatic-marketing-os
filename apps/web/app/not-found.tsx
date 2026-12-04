import Link from "next/link";
import { EmptyState, buttonClass } from "@arcatic/ui";
import { Spot } from "@/components/art/Spots";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto grid min-h-[70dvh] w-full max-w-xl place-items-center p-6">
      <EmptyState
        art={<Spot name="kite-tree" />}
        title="Page not found"
        body="The address may be mistyped, or what it pointed to was moved or removed."
        action={<Link href="/" className={buttonClass("secondary")}>Go to your workspace</Link>}
      />
    </main>
  );
}
