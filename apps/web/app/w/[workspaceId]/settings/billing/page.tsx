"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, ProgressBar, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { LineChart } from "@/components/analytics/LineChart";
import { Spot } from "@/components/art/Spots";
import { confirmAction } from "@/components/shell/Confirm";
import { noteClass, warnClass } from "../parts";

type Plan = { key: string; name: string; monthly_credits: number; price_minor: number | null; currency: string; limits: Record<string, number | boolean>; features?: Record<string, unknown> };
type Billing = {
  subscription: { plan_key: string; status: string; current_period_end: string; cancel_at_period_end: boolean; pending_plan_key: string | null; past_due_since: string | null; cancelled_at: string | null };
  plan: Plan; state: { canSpend: boolean; reason?: string; warning?: string }; usage: Record<string, number>; plans: Plan[];
  packs: Array<{ key: string; name: string; credits: number; price_minor: number; currency: string }>;
  credits: { balance: number; held: number; available: number };
  topups: Array<{ id: string; pack_key: string; credits: number; status: string; created_at: string }>;
  invoices: Array<{ number: string | null; status: string; invoice_type: string | null; amount_minor: number; currency: string; issued_at: string | null; pdf_url: string | null }>;
  billingConfigured: boolean;
};
type Tx = { id: number; delta: number; kind: string; reference: string | null; balance_after: number; created_at: string };
const money = (minor: number | null, cur = "INR") => (minor == null ? "Custom" : new Intl.NumberFormat("en-IN", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(minor / 100));
const LIMIT: Record<string, string> = { max_brands: "Brands", max_seats: "Seats", max_connected_accounts: "Connected accounts" };
const STATUS: Record<string, string> = { trialing: "Trial", incomplete: "Awaiting first payment", active: "Active", past_due: "Payment overdue", cancelled: "Cancelled", paused: "Paused" };
const KIND: Record<string, string> = { grant: "Plan credits", topup: "Credit pack", debit: "Used", refund: "Refund", adjustment: "Adjustment", expiry: "Expired" };
const nf = (n: number) => n.toLocaleString("en-IN");
const th = "px-5 py-2.5 text-[13px] font-normal text-[var(--text-subtle)] sm:px-6";
const td = "px-5 py-3 sm:px-6";

export default function BillingPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const base = `/workspaces/${workspaceId}`;
  const b = useApi<Billing>(`${base}/billing`);
  const usage = useApi<{ byDay: Array<{ date: string; used: number }>; byKind: Array<{ kind: string; used: number }> }>(`${base}/billing/usage?days=30`);
  const tx = useApi<{ data: Tx[] }>(`${base}/credits/transactions?limit=50`);
  const me = useApi<{ role: string }>(base);
  const owner = me.data?.role === "owner";
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string; details?: string[] }>();

  async function run(fn: () => Promise<unknown>, ok: string | ((r: any) => string)) {
    setBusy(true); setMsg(undefined);
    try { const r = await fn(); setMsg({ text: typeof ok === "string" ? ok : ok(r) }); await b.reload(); }
    catch (e) { setMsg({ err: true, text: (e as Error).message, details: e instanceof ApiError && Array.isArray(e.details) ? (e.details as Array<{ message: string }>).map((d) => d.message) : undefined }); }
    finally { setBusy(false); }
  }
  const redirect = (path: string, method = "POST") => run(async () => { const r = await api<{ url: string }>(`${base}${path}`, { method }); window.location.href = r.url; }, "Opening…");

  const header = <PageHeader eyebrow="Settings" title="Billing & credits" art={<Spot name="hundi" />} description="Your plan, the credits in the wallet and where they went." />;
  if (b.error) return <div>{header}<p role="alert" className={noteClass(true, "max-w-2xl")}>{b.error}</p></div>;
  const d = b.data;
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10));
  const used = new Map((usage.data?.byDay ?? []).map((x) => [x.date, x.used]));

  /** Changing plan says which plan, what it costs and when it takes effect before anything is charged. */
  async function choosePlan(p: Plan, verb: string, higher: boolean) {
    if (!d) return;
    const starting = d.subscription.status === "trialing" || d.subscription.status === "cancelled";
    const ok = await confirmAction({
      title: `${verb}?`,
      confirm: verb,
      tone: "primary",
      body: (
        <div className="flex flex-col gap-3">
          <div className="rounded-[12px] bg-[var(--bg)] px-4 py-3">
            <p className="font-display text-[17px] font-medium text-[var(--text)]">{p.name}</p>
            <p className="text-sm"><span className="tabular font-medium text-[var(--text)]">{money(p.price_minor, p.currency)}</span> a month · <span className="tabular">{nf(p.monthly_credits)}</span> credits a month</p>
          </div>
          <p className="text-sm">{starting ? "Credits are added when the first payment goes through." : higher ? "Takes effect now: Lago charges the prorated difference." : "Takes effect at the end of this period, once you're within the smaller plan's limits."} Prices exclude taxes.</p>
        </div>
      ),
    });
    if (!ok) return;
    void run(() => api<{ kind: string; effective: string }>(`${base}/billing/plan`, { method: "POST", body: JSON.stringify({ planKey: p.key }) }), (r: { kind: string; effective: string }) => r.effective === "now" ? (r.kind === "start" ? `${p.name} started. Credits are added when the first payment goes through.` : `Upgraded to ${p.name}. Lago bills the difference; extra credits arrive when it's paid.`) : `Moving to ${p.name} at the end of this period.`);
  }
  async function cancelPlan() {
    const ok = await confirmAction({ title: "Cancel at the end of this billing period?", body: "You keep everything until then; unused credits stay in the wallet.", confirm: "Cancel plan", cancel: "Keep plan", tone: "danger" });
    if (ok) void run(() => api(`${base}/billing/cancel`, { method: "POST" }), "Your plan will end at the end of this period.");
  }
  async function buyPack(p: Billing["packs"][number]) {
    const ok = await confirmAction({ title: `Buy ${p.name}?`, confirm: "Buy", tone: "primary",
      body: <><span className="tabular font-medium text-[var(--text)]">{nf(p.credits)}</span> credits for <span className="tabular font-medium text-[var(--text)]">{money(p.price_minor, p.currency)}</span>. Pack credits never expire. Prices exclude taxes.</> });
    if (ok) void run(() => api(`${base}/billing/topups`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ packKey: p.key }) }), (r: { note: string }) => r.note);
  }

  return (
    <div>
      {header}
      <div className="flex flex-col gap-5">
        {d && !d.state.canSpend && <p role="status" className={noteClass(true)}><span className="font-medium">Creating is paused.</span> {d.state.reason}</p>}
        {d?.state.warning && d.state.canSpend && <p className={warnClass()}>{d.state.warning}</p>}
        {msg && <div role="status" className={noteClass(msg.err)}>{msg.text}{msg.details && <ul className="mt-1 list-disc pl-5">{msg.details.map((x) => <li key={x}>{x}</li>)}</ul>}</div>}

        {!d && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="flex flex-col gap-4 lg:col-span-8"><div aria-hidden className="skeleton h-7 w-1/3" /><div aria-hidden className="skeleton h-4 w-2/3" /><div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div></Card>
            <Card className="flex flex-col gap-3 lg:col-span-4"><div aria-hidden className="skeleton h-4 w-1/2" /><div aria-hidden className="skeleton h-10 w-2/3" /><Skeleton className="h-4" /></Card>
          </div>
        )}

        {d && (
          <>
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <Card className="flex flex-col gap-4 lg:col-span-8">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-[22px] font-medium leading-tight">{d.plan.name} plan</h2>
                    <Badge tone={d.subscription.status === "active" ? "success" : d.subscription.status === "past_due" || d.subscription.status === "cancelled" ? "danger" : "warning"}>{STATUS[d.subscription.status] ?? d.subscription.status}</Badge>
                  </div>
                  <p className="mt-1.5 text-[15px] text-[var(--text-muted)]">
                    {d.subscription.status === "trialing" ? `Trial ends ${new Date(d.subscription.current_period_end).toDateString()}.` : d.subscription.cancel_at_period_end ? `Ends ${new Date(d.subscription.current_period_end).toDateString()}.` : d.subscription.status === "cancelled" ? `Cancelled ${d.subscription.cancelled_at ? new Date(d.subscription.cancelled_at).toDateString() : ""}.` : `Renews ${new Date(d.subscription.current_period_end).toDateString()} · ${nf(d.plan.monthly_credits)} credits each month.`}
                    {d.subscription.pending_plan_key && ` Moves to ${d.plans.find((p) => p.key === d.subscription.pending_plan_key)?.name ?? d.subscription.pending_plan_key} at the end of this period.`}
                  </p>
                </div>
                <ul className="grid gap-4 sm:grid-cols-3">
                  {Object.entries(LIMIT).map(([k, label]) => {
                    const max = d.plan.limits[k] as number | undefined;
                    const n = d.usage[k] ?? 0;
                    const full = max !== undefined && n >= max;
                    return (
                      <li key={k} className="flex flex-col gap-1.5 rounded-[12px] bg-[var(--bg)] p-3">
                        <span className="text-[13px] text-[var(--text-muted)]">{label}</span>
                        <span className={cn("tabular font-display text-[17px] font-medium", full && "text-[var(--warning)]")}>{n} of {max ?? "unlimited"}</span>
                        {typeof max === "number" && max > 0 && <ProgressBar value={(n / max) * 100} tone={full ? "warning" : "accent"} label={`${label}: ${n} of ${max}`} />}
                      </li>
                    );
                  })}
                </ul>
                {owner && d.billingConfigured && (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => void redirect("/billing/payment-method")}>Payment method</Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => void redirect("/billing/portal", "GET")}>Billing portal</Button>
                    {d.subscription.status !== "trialing" && d.subscription.status !== "cancelled" && !d.subscription.cancel_at_period_end && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void cancelPlan()}>Cancel plan</Button>}
                    {(d.subscription.cancel_at_period_end || d.subscription.status === "cancelled") && <Button size="sm" disabled={busy} onClick={() => void run(() => api(`${base}/billing/reactivate`, { method: "POST" }), "Reactivated.")}>Reactivate</Button>}
                  </div>
                )}
                {!d.billingConfigured && <p className="text-[13px] text-[var(--text-muted)]">Paid plans aren&apos;t enabled on this installation yet.</p>}
              </Card>
              <Card className="flex flex-col gap-1.5 lg:col-span-4">
                <span className="text-sm text-[var(--text-muted)]">Credits available</span>
                <span className="tabular font-display text-[40px] font-medium leading-none tracking-[-0.02em] text-[var(--accent-ink)]">{nf(d.credits.available)}</span>
                <span className="mt-1 text-[13px] text-[var(--text-muted)]">{d.credits.held ? `${d.credits.held} on hold for running jobs · ` : ""}balance {nf(d.credits.balance)}</span>
                <span className="mt-auto rounded-[10px] bg-[var(--bg)] px-3 py-2 text-[13px] leading-relaxed text-[var(--text-muted)]">Each job holds its maximum cost and is charged only what it used; failed jobs cost nothing.</span>
              </Card>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="font-display text-[20px] font-medium">Plans</h2>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {d.plans.filter((p) => p.price_minor).map((p, i) => {
                  const current = p.key === d.plan.key && d.subscription.status !== "trialing" && d.subscription.status !== "cancelled";
                  const higher = (p.price_minor ?? 0) > (d.plan.price_minor ?? 0);
                  const verb = d.subscription.status === "trialing" || d.subscription.status === "cancelled" ? `Choose ${p.name}` : higher ? `Upgrade to ${p.name}` : `Downgrade to ${p.name}`;
                  return (
                    <div key={p.key} style={{ "--i": Math.min(i, 5) } as React.CSSProperties}
                      className={cn("rise flex flex-col gap-4 rounded-[16px] p-5 sm:p-6", current ? "bg-[var(--surface)] shadow-[inset_0_0_0_1.5px_var(--accent),var(--shadow-2)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]")}>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-[19px] font-medium leading-tight">{p.name}</h3>
                        {current && <Badge tone="accent">Current plan</Badge>}
                      </div>
                      <p className="flex items-baseline gap-1">
                        <span className="tabular font-display text-[32px] font-medium leading-none tracking-[-0.02em]">{money(p.price_minor, p.currency)}</span>
                        <span className="text-sm text-[var(--text-muted)]">/month</span>
                      </p>
                      <p className="rounded-[10px] bg-[var(--accent-soft)] px-3 py-2 text-sm font-medium text-[var(--accent-ink)]"><span className="tabular">{nf(p.monthly_credits)}</span> credits a month</p>
                      <ul className="flex flex-col gap-2 text-sm text-[var(--text-muted)]">
                        {Object.entries(LIMIT).map(([k, l]) => <li key={k} className="flex items-center gap-2"><Check size={15} aria-hidden className="shrink-0 text-[var(--success)]" />{String(p.limits[k] ?? "Unlimited")} {l.toLowerCase()}</li>)}
                        <li className="flex items-center gap-2">{p.limits.video ? <Check size={15} aria-hidden className="shrink-0 text-[var(--success)]" /> : <Minus size={15} aria-hidden className="shrink-0 text-[var(--text-subtle)]" />}{p.limits.video ? "Video rendering included" : "No final video rendering"}</li>
                      </ul>
                      {owner && d.billingConfigured && !current && (
                        <Button className="mt-auto w-full" variant={higher || d.subscription.status === "trialing" ? "primary" : "secondary"} disabled={busy} onClick={() => void choosePlan(p, verb, higher)}>
                          {verb}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">Upgrades take effect now (Lago charges the prorated difference). Downgrades take effect at the end of the period, once you&apos;re within the smaller plan&apos;s limits. Prices exclude taxes.</p>
            </section>

            {d.packs.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="font-display text-[20px] font-medium">Credit packs</h2>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                  {d.packs.map((p) => (
                    <Card key={p.key} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-[17px] font-medium">{p.name}</p>
                        <p className="text-sm text-[var(--text-muted)]"><span className="tabular">{money(p.price_minor, p.currency)}</span> · never expire</p>
                      </div>
                      {owner && d.billingConfigured && <Button variant="secondary" size="sm" disabled={busy || !d.state.canSpend || d.subscription.status === "trialing"} onClick={() => void buyPack(p)}>Buy</Button>}
                    </Card>
                  ))}
                </div>
                {d.topups.length > 0 && <p className="text-[13px] text-[var(--text-muted)]">Recent: {d.topups.map((t) => `${t.credits} credits (${t.status})`).join(" · ")}</p>}
              </section>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader title="Credits used per day" description="The last 30 days" />
                {usage.loading && !usage.data ? <Skeleton className="h-40" /> : <LineChart label="Credits" points={days.map((date) => ({ date, value: Math.round((used.get(date) ?? 0) * 10) / 10 }))} />}
              </Card>
              <Card className="lg:col-span-5">
                <CardHeader title="Where credits went" description="30 days" />
                {usage.loading && !usage.data ? <div className="flex flex-col gap-2"><Skeleton /><Skeleton /><Skeleton /></div> : !usage.data?.byKind.length ? (
                  <EmptyState compact art={<Spot name="hundi" />} title="Nothing used yet" body="Each AI job shows its cost on its button; what it used lands here." />
                ) : (
                  <ul className="flex flex-col divide-y divide-[var(--border)] text-sm">
                    {usage.data.byKind.slice(0, 10).map((k) => <li key={k.kind} className="flex justify-between gap-3 py-2 first:pt-0"><span className="min-w-0 truncate">{k.kind.replace(/[._]/g, " ")}</span><span className="tabular font-medium">{Math.round(k.used * 10) / 10}</span></li>)}
                  </ul>
                )}
              </Card>
            </div>

            {d.invoices.length > 0 && (
              <Card className="p-0">
                <div className="px-5 pt-5 sm:px-6 sm:pt-6"><CardHeader title="Invoices" className="mb-2" /></div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm"><tbody className="divide-y divide-[var(--border)]">
                    {d.invoices.map((i, n) => <tr key={n}><td className={td}>{i.issued_at ? new Date(i.issued_at).toLocaleDateString() : "—"}</td><td className={td}>{i.number}</td><td className={td}>{i.invoice_type === "subscription" ? "Plan" : "Credit pack"}</td><td className={cn(td, "tabular text-right")}>{money(i.amount_minor, i.currency)}</td><td className={td}><Badge tone={i.status === "paid" ? "success" : i.status === "failed" ? "danger" : "neutral"}>{i.status}</Badge></td><td className={td}>{i.pdf_url && <a className="font-medium text-[var(--accent-ink)] hover:underline" href={i.pdf_url} target="_blank" rel="noreferrer">PDF</a>}</td></tr>)}
                  </tbody></table>
                </div>
              </Card>
            )}
          </>
        )}

        <Card className="p-0">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6"><CardHeader title="Credit history" className="mb-2" /></div>
          {tx.error && <p role="alert" className={noteClass(true, "mx-5 mb-5 sm:mx-6")}>{tx.error}</p>}
          {!tx.data && !tx.error && <div className="flex flex-col gap-2 px-5 pb-5 sm:px-6"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div>}
          {tx.data && tx.data.data.length === 0 && <p className="px-5 pb-5 text-sm text-[var(--text-muted)] sm:px-6">No credit movements yet.</p>}
          {!!tx.data?.data.length && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left"><tr><th className={th}>When</th><th className={th}>Type</th><th className={cn(th, "text-right")}>Change</th><th className={cn(th, "text-right")}>Balance</th></tr></thead>
                <tbody className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {tx.data.data.map((t) => (
                    <tr key={t.id}>
                      <td className={cn(td, "text-[var(--text-muted)]")}>{new Date(t.created_at).toLocaleString()}</td>
                      <td className={td}>{KIND[t.kind] ?? t.kind}</td>
                      <td className={cn(td, "tabular text-right font-medium", t.delta < 0 ? "" : "text-[var(--success)]")}>{t.delta > 0 ? "+" : ""}{t.delta}</td>
                      <td className={cn(td, "tabular text-right")}>{t.balance_after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
