"use client";
import { ErrorView } from "@/components/ErrorView";

export default function RouteError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <main id="main"><ErrorView {...props} /></main>;
}
