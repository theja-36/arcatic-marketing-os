"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { PenLine, Sparkles } from "lucide-react";
import { WIZARDS, type WizardGroup } from "@arcatic/core";
import { Badge, Button, Card, Input, PageHeader } from "@arcatic/ui";
import { NewDesign } from "@/components/content/NewDesign";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

const ORDER: WizardGroup[] = ["Ideas", "Social", "Long-form", "Sales & web", "Visual", "Video", "Documents", "Repurpose"];

const HAND_TYPES: Array<[string, string, string]> = [["social_post", "Social post", "instagram"], ["carousel", "Carousel", "instagram"], ["email", "Email", "email"], ["blog", "Blog article", "blog"], ["x_thread", "X thread", "x"], ["newsletter", "Newsletter", "email"], ["ad", "Ad copy", "facebook"]];

/** Start from a blank, brand-checked page. No AI involved, no credits used. Needs an approved Brand Kit: its rules are what the draft is checked against. */
function WriteYourself({ workspaceId, brandId }: { workspaceId: string; brandId: string }) {
  const brand = useApi<{ active_kit_version_id: string | null }>(`/workspaces/${workspaceId}/brands/${brandId}`);
  const needsKit = !!brand.data && !brand.data.active_kit_version_id;
  const router = useRouter();
  const [type, setType] = useState("social_post");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await api<{ id: string }>(`/workspaces/${workspaceId}/brands/${brandId}/content/draft`, { method: "POST", body: JSON.stringify({ type, title }) });
      router.push(`/w/${workspaceId}/b/${brandId}/content/${r.id}`);
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  }
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2"><PenLine size={18} aria-hidden className="text-[var(--accent)]" /><h2 className="font-display text-lg font-semibold">Write it yourself</h2><Badge tone="success">no AI needed</Badge></div>
      <p className="text-sm text-[var(--text-muted)]">Start from a blank draft. Your Brand Kit&apos;s rules (blocked words, disclaimers, claims, platform limits) are checked as you write, then review, approve and export work the same as for any draft.</p>
      {needsKit && <p role="status" className="text-sm font-medium">Approve a Brand Kit version before writing: drafts are checked against it. <Link className="text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/kit`}>Open the Brand Kit</Link></p>}
      <form onSubmit={go} className="flex flex-wrap gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Format" className="h-9 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm">{HAND_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Working title, e.g. Holiday box launch" aria-label="Title" className="min-w-48 flex-1" />
        <Button type="submit" disabled={busy || needsKit || !title.trim()}>{busy ? "Creating…" : "Start writing"}</Button>
      </form>
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
    </Card>
  );
}

function Hub() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const project = useSearchParams().get("project");
  const b = `/w/${workspaceId}/b/${brandId}`;
  const q = project ? `?project=${project}` : "";
  const providers = useApi<{ data: Array<{ key: string; status: string }> }>(`/workspaces/${workspaceId}/providers`);
  const aiOff = providers.data?.data.find((p) => p.key === "ai")?.status === "not_configured";
  const href = (id: string) => {
    const w = WIZARDS.find((x) => x.id === id)!;
    if (w.href === "repurpose") return `${b}/repurpose${q}`;
    if (!w.steps.length) return `${b}/create/classic?type=${w.type}`;
    return `${b}/create/${w.id}${q}`;
  };
  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Studio" title="Create" description={<>Write or design it yourself, or let a guide write the first draft in your brand voice from your Knowledge.{project && " New drafts will be filed in the selected project."} Prefer one form for everything? <Link className="text-[var(--accent)] hover:underline" href={`${b}/create/classic`}>Use the quick form</Link>.</>} />
      <WriteYourself workspaceId={workspaceId} brandId={brandId} />
      <NewDesign workspaceId={workspaceId} brandId={brandId} />
      {aiOff && (
        <div role="status" className="flex items-start gap-3 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 text-sm">
          <Sparkles size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)]" />
          <p><strong>AI drafting is not set up here.</strong> The guides below need an AI model. They stay visible so you can see what they ask, but submitting one is refused until a model is configured, and nothing is made up in the meantime. <Link className="font-medium text-[var(--accent)] hover:underline" href={`/w/${workspaceId}/settings/integrations`}>See set-up</Link></p>
        </div>
      )}
      {ORDER.map((g) => {
        const list = WIZARDS.filter((w) => w.group === g);
        if (!list.length) return null;
        return (
          <section key={g} className="flex flex-col gap-2">
            <h2 className="eyebrow">{g}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((w) => (
                <Link key={w.id} href={href(w.id)} className="group">
                  <Card className="flex h-full flex-col gap-1 p-4 transition group-hover:border-[var(--accent)]">
                    <span className="flex items-center gap-2 font-medium">{w.label}{aiOff && w.href !== "repurpose" && <Badge tone="neutral">needs AI model</Badge>}</span>
                    <span className="text-sm text-[var(--text-muted)]">{w.description}</span>
                  </Card>
                </Link>
              ))}
              {g === "Video" && (
                <Link href={`${b}/videos`} className="group">
                  <Card className="flex h-full flex-col gap-1 p-4 transition group-hover:border-[var(--accent)]">
                    <span className="font-medium">Video editor</span>
                    <span className="text-sm text-[var(--text-muted)]">Combine clips, photos, text and music into a branded video for each platform.</span>
                  </Card>
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function CreatePage() {
  return <Suspense><Hub /></Suspense>;
}
