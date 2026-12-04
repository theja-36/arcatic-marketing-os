"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clapperboard, FileStack, FileText, Film, Image as ImageIcon, Lightbulb, MessageCircle, Recycle, Store, TriangleAlert, type LucideIcon } from "lucide-react";
import { WIZARDS, type WizardGroup } from "@arcatic/core";
import { Badge, Button, Card, Input, PageHeader } from "@arcatic/ui";
import { NewDesign } from "@/components/content/NewDesign";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { ProviderNotice } from "@/components/ProviderNotice";
import { Spot } from "@/components/art/Spots";

const ORDER: WizardGroup[] = ["Ideas", "Social", "Long-form", "Sales & web", "Visual", "Video", "Documents", "Repurpose"];
const GROUP_ICON: Partial<Record<WizardGroup, LucideIcon>> = { Ideas: Lightbulb, Social: MessageCircle, "Long-form": FileText, "Sales & web": Store, Visual: ImageIcon, Video: Clapperboard, Documents: FileStack, Repurpose: Recycle };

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
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start gap-4">
        <Spot name="signboard" className="hidden h-[72px] w-[100px] shrink-0 sm:block" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-[20px] font-medium leading-tight">Write it yourself</h2>
            <Badge tone="success">no AI needed</Badge>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">Start from a blank draft. Your Brand Kit&apos;s rules (blocked words, disclaimers, claims, platform limits) are checked as you write, then review, approve and export work the same as for any draft.</p>
        </div>
      </div>
      {needsKit && (
        <p role="status" className="flex gap-2 rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] px-3.5 py-2.5 text-sm">
          <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>Approve a Brand Kit version before writing: drafts are checked against it. <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/b/${brandId}/kit`}>Open the Brand Kit</Link></span>
        </p>
      )}
      <form onSubmit={go} className="mt-auto flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Format" className="field h-10">{HAND_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Working title, e.g. Holiday box launch" aria-label="Title" />
        </div>
        <div><Button type="submit" disabled={busy || needsKit || !title.trim()}>{busy ? "Creating…" : "Start writing"}</Button></div>
      </form>
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{err}</p>}
    </Card>
  );
}

/** One guided format: what it makes, and whether it can run here. */
function GuideCard({ href, icon: Icon, title, body, badge }: { href: string; icon: LucideIcon; title: string; body: string; badge?: string }) {
  return (
    <Link href={href} className="group rounded-[16px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]">
      <Card interactive className="flex h-full gap-3.5 p-4 sm:p-4">
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--surface-2)] text-[var(--text-muted)] transition-colors duration-[var(--dur)] group-hover:bg-[var(--accent-soft)] group-hover:text-[var(--accent-ink)]"><Icon size={18} /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium leading-snug">{title}{badge && <Badge tone="neutral">{badge}</Badge>}</span>
          <span className="text-[13px] leading-relaxed text-[var(--text-muted)]">{body}</span>
        </span>
        <ArrowRight size={16} aria-hidden className="mt-1 shrink-0 text-[var(--text-subtle)] transition-[transform,color] duration-[var(--dur)] group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)]" />
      </Card>
    </Link>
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
    <div>
      <PageHeader eyebrow="Studio" title="Create"
        description={<>Write or design it yourself, or let a guide write the first draft in your brand voice from your Knowledge.{project && " New drafts will be filed in the selected project."} Prefer one form for everything? <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`${b}/create/classic`}>Use the quick form</Link>.</>} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rise lg:col-span-5" style={{ "--i": 1 } as React.CSSProperties}><WriteYourself workspaceId={workspaceId} brandId={brandId} /></div>
        <div className="rise lg:col-span-7" style={{ "--i": 2 } as React.CSSProperties}><NewDesign workspaceId={workspaceId} brandId={brandId} /></div>
      </div>

      <section aria-labelledby="guides" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="guides" className="font-display text-[22px] font-medium leading-tight">Write with a guide</h2>
            <p className="mt-1 max-w-2xl text-[15px] text-[var(--text-muted)]">Answer a few questions and the AI writes a first draft for you to edit, check and approve.</p>
          </div>
        </div>
        <div className="mb-5"><ProviderNotice workspaceId={workspaceId} need="ai" what="Writing a draft with one of the guides below" /></div>
        <div className="flex flex-col gap-7">
          {ORDER.map((g) => {
            const list = WIZARDS.filter((w) => w.group === g);
            if (!list.length) return null;
            const Icon = GROUP_ICON[g] ?? FileText;
            return (
              <section key={g} aria-label={g} className="flex flex-col gap-2.5">
                <h3 className="text-[13px] font-medium text-[var(--text-muted)]">{g}</h3>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((w) => (
                    <GuideCard key={w.id} href={href(w.id)} icon={Icon} title={w.label} body={w.description} badge={aiOff && w.href !== "repurpose" ? "needs AI model" : undefined} />
                  ))}
                  {g === "Video" && (
                    <GuideCard href={`${b}/videos`} icon={Film} title="Video editor" body="Combine clips, photos, text and music into a branded video for each platform." />
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function CreatePage() {
  return <Suspense><Hub /></Suspense>;
}
