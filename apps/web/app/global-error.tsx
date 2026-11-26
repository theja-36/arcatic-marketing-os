"use client";
import "./globals.css";
import { ErrorView } from "@/components/ErrorView";

/** Replaces the root layout when the layout itself fails. */
export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased"><main><ErrorView {...props} /></main></body>
    </html>
  );
}
