"use client";
import Link from "next/link";
import { PlugZap, Sparkles } from "lucide-react";
import { useApi } from "@/lib/use-api";
import type { AiStatus } from "@/lib/ai";

const NEEDS = {
  firecrawl: { name: "The website crawler is not set up here.", effect: "is refused until it is configured." },
  comfyui: { name: "Image generation is not set up here.", effect: "is refused until it is configured." },
} as const;

const BOX = "flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-sm";
const LINK = "font-medium text-[var(--accent)] hover:underline";

/** Next to anything that uses AI: whether it is connected, and through whose account. */
function AiNotice({ workspaceId, what }: { workspaceId: string; what: string }) {
  const { data } = useApi<AiStatus>(`/workspaces/${workspaceId}/ai`);
  if (!data) return null;
  const href = `/w/${workspaceId}/settings/ai`;
  if (!data.mode) {
    return (
      <div role="status" className={BOX}>
        <PlugZap size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
        <p><strong>AI is not connected.</strong> {what} is refused until it is, and nothing is made up in the meantime. <Link className={LINK} href={href}>Set up AI</Link></p>
      </div>
    );
  }
  const unchosen = data.tasks.filter((t) => !t.model);
  if (unchosen.length) {
    return (
      <div role="status" className={BOX}>
        <PlugZap size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
        <p><strong>AI is connected via {data.via}, but no model is chosen</strong> for {unchosen.map((t) => t.label.toLowerCase()).join(", ")}. <Link className={LINK} href={href}>Choose models</Link></p>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
      <Sparkles size={13} aria-hidden /> AI connected via {data.via} · <Link className={LINK} href={href}>AI settings</Link>
    </p>
  );
}

/** Shown where work needs a service this installation doesn't have. For AI it also says what is connected. */
export function ProviderNotice({ workspaceId, need, what }: { workspaceId: string; need: "ai" | keyof typeof NEEDS; what: string }) {
  return need === "ai" ? <AiNotice workspaceId={workspaceId} what={what} /> : <ServiceNotice workspaceId={workspaceId} need={need} what={what} />;
}

function ServiceNotice({ workspaceId, need, what }: { workspaceId: string; need: keyof typeof NEEDS; what: string }) {
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`/workspaces/${workspaceId}/providers`);
  if (providers.data?.data.find((p) => p.key === need)?.status !== "not_configured") return null;
  return (
    <div role="status" className={BOX}>
      <PlugZap size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
      <p><strong>{NEEDS[need].name}</strong> {what} {NEEDS[need].effect} <Link className={LINK} href={`/w/${workspaceId}/settings/integrations`}>See set-up</Link></p>
    </div>
  );
}
