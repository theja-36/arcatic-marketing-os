"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ChevronRight, ClipboardCheck, Lock, Megaphone, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { celebrate } from "@/components/art/Celebrate";
import { ConfirmDialog } from "@/components/ads/ConfirmDialog";
import { OBJECTIVES, money, statusTone } from "@/components/ads/format";

type Account = { id: string; provider: "google_ads" | "meta_ads"; account_ref: string; display_name: string | null; brand_id: string | null; policy: { manage_enabled: boolean; max_daily_budget_minor: number; currency: string } | null };
type Campaign = { id: string; name: string; platform: "google" | "meta"; objective: string; status: string; daily_budget_minor: number | null; currency: string; updated_at: string; compliance: { passed: boolean } | null; openRequest: { action: string; status: string } | null };
type Request = { id: string; action: string; summary: string; payload: { confirm?: string }; requested_by: string | null; created_at: string; campaign: { id: string; name: string; platform: string } | Array<{ id: string; name: string; platform: string }> | null };

const lbl = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)] [&_input]:font-normal [&_select]:font-normal [&_textarea]:font-normal";
const PLATFORM_DOT = { google: "#4285f4", meta: "#1877f2" } as const;

function Ads() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const router = useRouter();
  const promote = useSearchParams().get("promote");
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const role = ws.data?.role ?? "";
  const canRead = ["owner", "admin", "editor", "reviewer"].includes(role);
  const canManage = ["owner", "admin", "editor"].includes(role);
  const canApprove = ["owner", "admin"].includes(role);
  const list = useApi<{ data: Campaign[] }>(canRead ? `${base}/ads/campaigns` : null);
  const requests = useApi<{ data: Request[] }>(canRead ? `${base}/ads/requests` : null);
  const accounts = useApi<{ data: Account[]; sidecar: boolean }>(canRead ? `/workspaces/${workspaceId}/ads/accounts` : null);
  const usable = (accounts.data?.data ?? []).filter((a) => !a.brand_id || a.brand_id === brandId);
  const [form, setForm] = useState({ connectionId: "", name: "", objective: "", budget: "", landingUrl: "" });
  const [deciding, setDeciding] = useState<{ r: Request; decision: "approved" | "rejected" }>();
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  useEffect(() => {
    const ch = supabase().channel(`ads:${brandId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "ad_campaigns", filter: `brand_id=eq.${brandId}` }, () => { void list.reload(); void requests.reload(); })
      .subscribe();
    return () => void supabase().removeChannel(ch);
  }, [brandId]);  // eslint-disable-line react-hooks/exhaustive-deps

  const acct = usable.find((a) => a.id === form.connectionId);
  const platform = acct ? (acct.provider === "google_ads" ? "google" : "meta") : null;

  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(undefined);
    try {
      const c = await api<{ id: string }>(`${base}/ads/campaigns`, { method: "POST", body: JSON.stringify({
        connectionId: form.connectionId, platform, name: form.name, objective: form.objective || Object.keys(OBJECTIVES[platform!])[0],
        dailyBudgetMinor: form.budget ? Math.round(Number(form.budget) * 100) : null, landingUrl: form.landingUrl || null,
      }) });
      router.push(`/w/${workspaceId}/b/${brandId}/ads/${c.id}`);
    } catch (err) { setMsg({ err: true, text: (err as Error).message }); }
  }
  async function promoteNow() {
    setMsg(undefined);
    try {
      const c = await api<{ id: string }>(`${base}/ads/promote`, { method: "POST", body: JSON.stringify({ contentItemId: promote, connectionId: form.connectionId, dailyBudgetMinor: form.budget ? Math.round(Number(form.budget) * 100) : undefined }) });
      router.push(`/w/${workspaceId}/b/${brandId}/ads/${c.id}`);
    } catch (err) { setMsg({ err: true, text: (err as Error).message }); }
  }
  const camp = (r: Request) => (Array.isArray(r.campaign) ? r.campaign[0] : r.campaign);

  if (ws.data && !canRead) return (
    <div>
      <PageHeader eyebrow="Insights" title="Ads" art={<Spot name="speaker" />} />
      <EmptyState art={<Spot name="key" />} title="Paid campaigns are kept to a few roles" body="Your role can't see paid campaigns. Ask an owner or admin." />
    </div>
  );

  const campaigns = list.data?.data ?? [];

  return (
    <div>
      <PageHeader eyebrow="Insights" title="Ads" art={<Spot name="speaker" />}
        description="Turn a post or an offer into a paid campaign. Nothing spends until an owner or admin approves it." />

      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3 rounded-[14px] bg-[color-mix(in_srgb,var(--warning)_8%,var(--surface))] p-4 text-sm leading-relaxed shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--warning)_30%,transparent)]">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[var(--surface)] text-[var(--warning)]"><ShieldCheck size={17} /></span>
          <div className="min-w-0">
            <p className="font-medium">Paid campaigns spend real money.</p>
            <p className="text-[var(--text-muted)]">Arcatic creates campaigns <b className="font-medium text-[var(--text)]">paused</b>. Creating, turning on and changing budgets each need an approval from an owner or admin who types a confirmation; editing a campaign cancels earlier approvals. Pausing works any time. Limits per ad account are set in <Link className="font-medium text-[var(--accent-ink)] hover:underline" href={`/w/${workspaceId}/settings/ads`}>Settings → Ad accounts</Link>.</p>
          </div>
        </div>
        {msg && <p className={cn("rounded-[12px] px-3.5 py-2.5 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}

        {(requests.data?.data.length ?? 0) > 0 && (
          <Card className="shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-1)]">
            <CardHeader title="Waiting for approval" description={canApprove ? "Approving asks you to type the confirmation shown." : undefined} />
            <ul className="flex flex-col gap-2">
              {requests.data!.data.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] bg-[var(--bg)] p-3 text-sm">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><ClipboardCheck size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2"><Link className="font-medium hover:underline" href={`/w/${workspaceId}/b/${brandId}/ads/${camp(r)?.id}`}>{camp(r)?.name}</Link><Badge tone="warning">{r.action.replace("_", " ")}</Badge></p>
                    <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{r.summary}</p>
                  </div>
                  {canApprove && <div className="flex gap-1.5"><Button size="sm" onClick={() => setDeciding({ r, decision: "approved" })}>Approve…</Button><Button variant="ghost" size="sm" onClick={() => setDeciding({ r, decision: "rejected" })}>Reject</Button></div>}
                </li>
              ))}
            </ul>
            {!canApprove && <p className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[var(--text-subtle)]"><Lock size={13} aria-hidden />Owners and admins approve these.</p>}
          </Card>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {canManage && (
            <Card className={cn("self-start lg:order-2 lg:col-span-5", promote && "shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-1)]")}>
              <CardHeader title={promote ? "Promote a post as an ad" : "New campaign"} description="Starts as a paused draft. You can edit everything before asking for approval." />
              {accounts.data && !accounts.data.sidecar && <p className="mb-3 rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] px-3 py-2 text-[13px] text-[var(--warning)]">The ads service isn&apos;t deployed, so campaigns can be drafted but not launched.</p>}
              {accounts.loading && !accounts.data ? <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : usable.length === 0 ? (
                <p className="rounded-[12px] bg-[var(--bg)] px-4 py-4 text-sm leading-relaxed text-[var(--text-muted)]">Connect a Google Ads or Meta ad account in Analytics → Sources first.</p>
              ) : (
                <form className="flex flex-col gap-3 text-sm" onSubmit={promote ? (e) => { e.preventDefault(); void promoteNow(); } : create}>
                  <label className={lbl}>Ad account
                    <select required className="field h-10" value={form.connectionId} onChange={(e) => setForm({ ...form, connectionId: e.target.value, objective: "" })} aria-label="Ad account">
                      <option value="">Ad account…</option>
                      {usable.map((a) => <option key={a.id} value={a.id}>{a.provider === "google_ads" ? "Google Ads" : "Meta"} · {a.display_name ?? a.account_ref}{a.policy?.manage_enabled ? "" : " (management off)"}</option>)}
                    </select>
                  </label>
                  {!promote && platform && (
                    <label className={lbl}>Objective
                      <select className="field h-10" value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} aria-label="Objective">
                        {Object.entries(OBJECTIVES[platform]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </label>
                  )}
                  {!promote && <>
                    <label className={lbl}>Campaign name<Input required placeholder="Campaign name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Campaign name" /></label>
                    <label className={lbl}>Landing page<Input type="url" placeholder="https://…" value={form.landingUrl} onChange={(e) => setForm({ ...form, landingUrl: e.target.value })} aria-label="Landing page" /></label>
                  </>}
                  <label className={lbl}>Daily budget
                    <span className="relative block w-40">
                      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]">₹</span>
                      <Input className="pl-7" type="number" min={1} step="1" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} aria-label="Daily budget" />
                    </span>
                  </label>
                  {acct?.policy && <p className="text-[13px] text-[var(--text-muted)]">This account allows up to {money(acct.policy.max_daily_budget_minor, acct.policy.currency)} per day per campaign.</p>}
                  <div className="pt-1"><Button type="submit" disabled={!form.connectionId}><Megaphone size={16} aria-hidden />{promote ? "Create draft from post" : "Create draft"}</Button></div>
                </form>
              )}
            </Card>
          )}

          <Card className={cn("lg:order-1", canManage ? "lg:col-span-7" : "lg:col-span-12")}>
            <CardHeader title="Campaigns" description={campaigns.length ? `${campaigns.length} in this brand` : undefined} />
            {list.loading && !list.data ? <div className="space-y-2" aria-busy="true"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
              : campaigns.length === 0 ? <EmptyState compact art={<Spot name="speaker" />} title="No campaigns yet" body="Draft one with the form, or promote a top post from Analytics." /> : (
              <ul className="flex flex-col gap-1.5">
                {campaigns.map((c, i) => (
                  <li key={c.id} className={i < 6 ? "rise" : undefined} style={{ "--i": i } as React.CSSProperties}>
                    <Link href={`/w/${workspaceId}/b/${brandId}/ads/${c.id}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[12px] bg-[var(--bg)] p-3 pr-4 text-sm transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PLATFORM_DOT[c.platform] }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium group-hover:underline">{c.name}</span>
                        <span className="block text-xs text-[var(--text-subtle)]">{c.platform === "google" ? "Google" : "Meta"} · updated {new Date(c.updated_at).toLocaleDateString()}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                        {c.compliance && !c.compliance.passed && c.status === "draft" && <Badge tone="danger">needs fixes</Badge>}
                        {c.openRequest && <Badge tone="warning">{c.openRequest.action.replace("_", " ")} {c.openRequest.status}</Badge>}
                      </span>
                      <span className="tabular w-full text-[13px] text-[var(--text-muted)] sm:w-auto sm:text-right">{money(c.daily_budget_minor, c.currency)}/day</span>
                      <ChevronRight size={16} aria-hidden className="hidden shrink-0 text-[var(--text-subtle)] transition-transform duration-[var(--dur)] group-hover:translate-x-0.5 sm:block" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {deciding && (
        <ConfirmDialog
          title={deciding.decision === "approved" ? `Approve: ${deciding.r.action.replace("_", " ")}` : "Reject request"}
          summary={deciding.r.summary}
          phrase={deciding.decision === "approved" ? deciding.r.payload.confirm ?? null : null}
          actionLabel={deciding.decision === "approved" ? "Approve" : "Reject"}
          danger={deciding.decision === "approved"}
          onClose={() => setDeciding(undefined)}
          onConfirm={async (typed) => {
            await api(`${base}/ads/requests/${deciding.r.id}/decide`, { method: "POST", body: JSON.stringify({ decision: deciding.decision, confirmation: typed }) });
            if (deciding.decision === "approved") celebrate();
            setMsg({ text: deciding.decision === "approved" ? "Approved. Running it now — the campaign updates in a moment." : "Rejected." });
            void requests.reload(); void list.reload();
          }}
        />
      )}
    </div>
  );
}

export default function AdsPage() {
  return <Suspense><Ads /></Suspense>;
}
