"use client";
import Link from "next/link";
import { PlugZap } from "lucide-react";
import { useApi } from "@/lib/use-api";

const NEEDS = {
  ai: { name: "No AI model is set up here.", effect: "is refused until one is configured, and nothing is made up in the meantime." },
  firecrawl: { name: "The website crawler is not set up here.", effect: "is refused until it is configured." },
  comfyui: { name: "Image generation is not set up here.", effect: "is refused until it is configured." },
} as const;

/** Shown where work needs a service this installation doesn't have; renders nothing once it is configured. */
export function ProviderNotice({ workspaceId, need, what }: { workspaceId: string; need: keyof typeof NEEDS; what: string }) {
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`/workspaces/${workspaceId}/providers`);
  if (providers.data?.data.find((p) => p.key === need)?.status !== "not_configured") return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-sm">
      <PlugZap size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
      <p><strong>{NEEDS[need].name}</strong> {what} {NEEDS[need].effect} <Link className="font-medium text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/settings/integrations`}>See set-up</Link></p>
    </div>
  );
}
