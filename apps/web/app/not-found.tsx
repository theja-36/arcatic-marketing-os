import Link from "next/link";
import { EmptyState } from "@arcatic/ui";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl p-6">
      <EmptyState
        title="Page not found"
        body="The address may be mistyped, or what it pointed to was moved or removed."
        action={<Link href="/" className="text-sm font-medium underline underline-offset-4">Go to your workspace</Link>}
      />
    </main>
  );
}
