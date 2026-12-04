"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Skeleton } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { money } from "@/components/ads/format";
import { Spot } from "@/components/art/Spots";
import { CheckRow, calmClass, noteClass, warnClass } from "../parts";

type Policy = { manage_enabled: boolean; max_daily_budget_minor: number; monthly_spend_cap_minor: number | null; auto_pause_on_cap: boolean; require_separate_approver: boolean; page_id: string | null; instagram_user_id: string | null; currency: string };
type Account = { id: string; provider: "google_ads" | "meta_ads"; account_ref: string; display_name: string | null; status: string; policy: Policy | null };

function AccountCard({ workspaceId, a, canEdit, onSaved }: { workspaceId: string; a: Account; canEdit: boolean; onSaved: () => void }) {
  const p = a.policy;
  const [f, setF] = useState({
    manageEnabled: p?.manage_enabled ?? false, maxDaily: String((p?.max_daily_budget_minor ?? 100_000) / 100), monthlyCap: p?.monthly_spend_cap_minor != null ? String(p.monthly_spend_cap_minor / 100) : "",
    autoPause: p?.auto_pause_on_cap ?? true, separate: p?.require_separate_approver ?? true, pageId: p?.page_id ?? "", igId: p?.instagram_user_id ?? "", confirm: "",
  });
  const [needConfirm, setNeedConfirm] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  async function save() {
    setMsg(undefined);
    try {
      await api(`/workspaces/${workspaceId}/ads/accounts/${a.id}/policy`, { method: "PUT", body: JSON.stringify({
        manageEnabled: f.manageEnabled, maxDailyBudgetMinor: Math.round(Number(f.maxDaily) * 100), monthlySpendCapMinor: f.monthlyCap ? Math.round(Number(f.monthlyCap) * 100) : null,
        autoPauseOnCap: f.autoPause, requireSeparateApprover: f.separate, pageId: f.pageId || null, instagramUserId: f.igId || null, confirm: f.confirm || undefined,
      }) });
      setMsg({ text: "Saved." }); setNeedConfirm(false); setF({ ...f, confirm: "" }); onSaved();
    } catch (e) {
      if (e instanceof ApiError && /Type the ad account id/.test(e.message)) setNeedConfirm(true);
      setMsg({ err: true, text: (e as Error).message });
    }
  }
  const id = (k: string) => `ads-${a.id}-${k}`;
  return (
    <Card className="flex flex-col gap-4">
      <CardHeader className="mb-0"
        title={<>{a.provider === "google_ads" ? "Google Ads" : "Meta"} · {a.display_name ?? a.account_ref}</>}
        description={<span className="tabular">{a.account_ref}</span>}
        action={<Badge tone={p?.manage_enabled ? "warning" : "neutral"}>{p?.manage_enabled ? "management on" : "read-only (reporting)"}</Badge>} />

      <CheckRow disabled={!canEdit} checked={f.manageEnabled} onChange={(v) => setF({ ...f, manageEnabled: v })} title="Let Arcatic create and change campaigns in this account">
        Each launch, activation and budget change still needs an approval
      </CheckRow>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Max daily budget per campaign (₹)" htmlFor={id("max")}>
          <Input id={id("max")} type="number" min={1} disabled={!canEdit} value={f.maxDaily} onChange={(e) => setF({ ...f, maxDaily: e.target.value })} className="tabular" />
        </Field>
        <Field label="Monthly spend cap (₹)" htmlFor={id("cap")} hint="Leave empty for no cap">
          <Input id={id("cap")} type="number" min={1} disabled={!canEdit} value={f.monthlyCap} onChange={(e) => setF({ ...f, monthlyCap: e.target.value })} placeholder="none" className="tabular" />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <CheckRow disabled={!canEdit} checked={f.autoPause} onChange={(v) => setF({ ...f, autoPause: v })} title="Pause automatically at the cap">
          Pause this account&apos;s Arcatic campaigns when the month&apos;s spend reaches the cap
        </CheckRow>
        <CheckRow disabled={!canEdit} checked={f.separate} onChange={(v) => setF({ ...f, separate: v })} title="Require a second person to approve">
          The requester can&apos;t approve their own launch or budget change
        </CheckRow>
      </div>

      {a.provider === "meta_ads" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Facebook Page id" htmlFor={id("page")}>
            <Input id={id("page")} inputMode="numeric" disabled={!canEdit} value={f.pageId} onChange={(e) => setF({ ...f, pageId: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <Field label="Instagram account id (optional)" htmlFor={id("ig")}>
            <Input id={id("ig")} inputMode="numeric" disabled={!canEdit} value={f.igId} onChange={(e) => setF({ ...f, igId: e.target.value.replace(/\D/g, "") })} />
          </Field>
        </div>
      )}

      {needConfirm && (
        <Field label={<>Type the ad account id <code className="rounded-[6px] bg-[var(--surface-2)] px-1.5 py-0.5 text-[13px]">{a.account_ref}</code> to confirm</>} htmlFor={id("confirm")}>
          <Input id={id("confirm")} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="off" />
        </Field>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
        {p ? <p className="text-[13px] text-[var(--text-muted)]">Now: up to {money(p.max_daily_budget_minor, p.currency)}/day per campaign{p.monthly_spend_cap_minor ? `, ${money(p.monthly_spend_cap_minor, p.currency)} per month` : ", no monthly cap"}.</p> : <span />}
        {canEdit && <Button onClick={() => void save()}>Save</Button>}
      </div>
      {msg && <p className={noteClass(msg.err)} role="status">{msg.text}</p>}
    </Card>
  );
}

export default function AdAccountsSettings() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const ws = useApi<{ role: string }>(`/workspaces/${workspaceId}`);
  const canRead = ["owner", "admin", "editor", "reviewer"].includes(ws.data?.role ?? "");
  const canEdit = ["owner", "admin"].includes(ws.data?.role ?? "");
  const accounts = useApi<{ data: Account[]; sidecar: boolean }>(canRead ? `/workspaces/${workspaceId}/ads/accounts` : null);
  const loading = (!ws.data && !ws.error) || (canRead && !accounts.data && !accounts.error);
  return (
    <div>
      <PageHeader eyebrow="Settings" title="Ad accounts" art={<Spot name="speaker" />}
        description="Connected Google Ads and Meta ad accounts report results to Analytics." />
      <div className="flex max-w-3xl flex-col gap-5">
        <p className={calmClass()}>Campaign management is off until an owner or admin switches it on here; switching it on or raising a limit asks you to type the account id. Every change is recorded in the audit log.</p>
        {ws.error && <p role="alert" className={noteClass(true)}>{ws.error}</p>}
        {accounts.error && <p role="alert" className={noteClass(true)}>The ad accounts couldn&apos;t be loaded: {accounts.error}</p>}
        {ws.data && !canRead && <p className={calmClass()}>Your role can&apos;t see ad accounts.</p>}
        {accounts.data && !accounts.data.sidecar && <p className={warnClass()}>The ads service (ADS_SYNC_URL) isn&apos;t configured: reporting and campaign management are unavailable.</p>}
        {loading && (
          <Card className="flex flex-col gap-4">
            <div aria-hidden className="skeleton h-6 w-1/2" />
            <Skeleton className="h-14" />
            <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          </Card>
        )}
        {accounts.data?.data.length === 0 && (
          <EmptyState art={<Spot name="speaker" />} title="No ad accounts yet" body="Connect one under a brand's Analytics → Sources. It reports here first; management stays off until you switch it on." />
        )}
        {accounts.data?.data.map((a, i) => (
          <div key={a.id} className="rise" style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
            <AccountCard workspaceId={workspaceId} a={a} canEdit={canEdit} onSaved={() => void accounts.reload()} />
          </div>
        ))}
      </div>
    </div>
  );
}
