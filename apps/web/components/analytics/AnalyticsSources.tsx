"use client";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { confirmAction } from "@/components/shell/Confirm";

type Conn = { id: string; brand_id: string | null; provider: string; display_name: string | null; status: string; last_synced_at: string | null; last_error: string | null };
const NAME: Record<string, string> = { matomo: "Matomo (website)", google_ads: "Google Ads", meta_ads: "Meta ads", google_analytics: "Google Analytics (website)" };
const DOT: Record<string, string> = { matomo: "var(--art-door)", google_analytics: "var(--art-marigold-2)", google_ads: "#4285f4", meta_ads: "#1877f2" };
const hint = "text-[13px] leading-relaxed text-[var(--text-muted)] sm:col-span-2";

export function AnalyticsSources({ workspaceId, brands, manage }: { workspaceId: string; brands: Array<{ id: string; name: string }>; manage: boolean }) {
  const base = `/workspaces/${workspaceId}/analytics`;
  const conns = useApi<{ data: Conn[]; adsSyncAvailable: boolean }>(`${base}/connections`);
  const runs = useApi<{ data: Array<{ source: string; status: string; rows_written: number; error: string | null; started_at: string }> }>(`${base}/sync-runs`);
  const [tab, setTab] = useState<"matomo" | "ga" | "google" | "meta">("matomo");
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(undefined);
    try { await fn(); setMsg({ text: ok }); setF({}); await Promise.all([conns.reload(), runs.reload()]); }
    catch (e) { setMsg({ err: true, text: (e as Error).message }); }
    finally { setBusy(false); }
  }
  const brandSelect = <select className="field h-10" value={f.brandId ?? ""} onChange={set("brandId")} aria-label="Brand"><option value="">All brands</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>;
  const live = (conns.data?.data ?? []).filter((c) => c.status !== "disconnected");
  const noSync = <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_10%,var(--surface))] px-3 py-2 text-[13px] text-[var(--warning)] sm:col-span-2">The ads sync service isn&apos;t running on this installation, so these details can&apos;t be checked yet and nothing will sync until it is.</p>;

  return (
    <Card>
      <CardHeader title="Analytics sources"
        description="Social post figures come from the publishing service automatically, and email figures from Mautic. Add your website and ad accounts here. Figures sync every 2 hours and insights are recalculated nightly; credentials are stored encrypted."
        action={<Button variant="secondary" size="sm" disabled={busy} onClick={() => void run(() => api(`${base}/sync`, { method: "POST" }), "Sync started; figures update in a few minutes.")}><RefreshCw size={14} aria-hidden />Sync now</Button>} />
      <div className="flex flex-col gap-4">
      {live.length > 0 && (
        <ul className="divide-y divide-[var(--border)] rounded-[12px] bg-[var(--bg)] px-3 text-sm">
          {live.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: DOT[c.provider] ?? "var(--text-subtle)" }} />
              <span className="min-w-0 flex-1 truncate"><span className="font-medium">{NAME[c.provider]}</span> <span className="text-[var(--text-muted)]">· {c.display_name}</span></span>
              <span className="text-xs text-[var(--text-subtle)]">{brands.find((b) => b.id === c.brand_id)?.name ?? "All brands"}</span>
              <Badge tone={c.last_error ? "danger" : c.status === "active" ? "success" : "neutral"}>{c.last_error ? "error" : c.last_synced_at ? `synced ${new Date(c.last_synced_at).toLocaleDateString()}` : "not synced yet"}</Badge>
              {manage && <Button variant="ghost" size="sm" disabled={busy} onClick={async () => {
                if (await confirmAction({ title: "Remove this source?", body: "Figures already collected are kept.", confirm: "Remove", tone: "danger" })) void run(() => api(`${base}/connections/${c.id}`, { method: "DELETE" }), "Removed.");
              }}>Remove</Button>}
            </li>
          ))}
        </ul>
      )}
      {manage && (
        <div className="flex flex-col gap-3 rounded-[14px] p-4 shadow-[inset_0_0_0_1px_var(--border)]">
          <div className="inline-flex max-w-full gap-1 self-start overflow-x-auto rounded-[12px] bg-[var(--surface-2)] p-1" role="group" aria-label="Add source">
            {([["matomo", "Matomo"], ["ga", "Google Analytics"], ["google", "Google Ads"], ["meta", "Meta ads"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => { setTab(k); setF({}); }} aria-pressed={tab === k}
                className={cn("inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-[8px] px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)]",
                  tab === k ? "bg-[var(--surface)] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]" : "text-[var(--text-muted)] hover:text-[var(--text)]")}>{l}</button>
            ))}
          </div>
          {tab === "matomo" && (
            <form className="grid gap-2.5 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/connections/matomo`, { method: "PUT", body: JSON.stringify({ baseUrl: f.baseUrl, siteId: f.siteId, token: f.token, brandId: f.brandId || null }) }), "Matomo connected."); }}>
              <Input type="url" required placeholder="https://stats.example.com" value={f.baseUrl ?? ""} onChange={set("baseUrl")} aria-label="Matomo URL" />
              <Input required inputMode="numeric" placeholder="Site ID (e.g. 1)" value={f.siteId ?? ""} onChange={set("siteId")} aria-label="Site ID" />
              <Input type="password" required placeholder="Auth token (Personal → Security)" value={f.token ?? ""} onChange={set("token")} aria-label="Matomo token" />
              {brandSelect}
              <p className={hint}>Links in published posts carry utm_campaign tags, so visits and goals are matched to campaigns. A view-only token is enough.</p>
              <div><Button type="submit" disabled={busy}>Connect Matomo</Button></div>
            </form>
          )}
          {tab === "ga" && (
            <form className="grid gap-2.5 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/connections/google-analytics`, { method: "PUT", body: JSON.stringify({ propertyId: f.propertyId, serviceAccountKey: f.serviceAccountKey, brandId: f.brandId || null }) }), "Google Analytics connected."); }}>
              <Input required inputMode="numeric" pattern="\d{5,15}" title="The numeric property ID (Admin → Property settings), not the G- measurement ID." placeholder="Property ID (numbers only)" value={f.propertyId ?? ""} onChange={set("propertyId")} aria-label="Property ID" />
              {brandSelect}
              <label className="flex flex-col gap-1.5 text-[13px] font-medium sm:col-span-2">Service account key (the whole JSON file)
                <input type="file" accept="application/json,.json" className="text-[13px] font-normal text-[var(--text-muted)] file:mr-3 file:h-8 file:cursor-pointer file:rounded-[8px] file:border-0 file:bg-[var(--surface-2)] file:px-3 file:text-[13px] file:font-medium file:text-[var(--text)] hover:file:bg-[var(--surface-3)]"
                  onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then((serviceAccountKey) => setF((v) => ({ ...v, serviceAccountKey }))); }} />
              </label>
              <p className={hint}>In Google Cloud, create a service account with the Google Analytics Data API enabled and download its key. Then add that account&apos;s email as a Viewer on the property. The key is stored encrypted.</p>
              <div><Button type="submit" disabled={busy || !f.serviceAccountKey}>Connect Google Analytics</Button></div>
            </form>
          )}
          {tab === "google" && (
            <form className="grid gap-2.5 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/connections/google-ads`, { method: "PUT", body: JSON.stringify({ customerId: f.customerId, loginCustomerId: f.loginCustomerId || null, refreshToken: f.refreshToken, brandId: f.brandId || null }) }), "Google Ads connected."); }}>
              <Input required placeholder="Customer ID 123-456-7890" value={f.customerId ?? ""} onChange={set("customerId")} aria-label="Customer ID" />
              <Input placeholder="Manager (login) customer ID, if any" value={f.loginCustomerId ?? ""} onChange={set("loginCustomerId")} aria-label="Login customer ID" />
              <Input type="password" required placeholder="OAuth refresh token (read access)" value={f.refreshToken ?? ""} onChange={set("refreshToken")} aria-label="Refresh token" />
              {brandSelect}
              {!conns.data?.adsSyncAvailable && noSync}
              <div><Button type="submit" disabled={busy}>Connect Google Ads</Button></div>
            </form>
          )}
          {tab === "meta" && (
            <form className="grid gap-2.5 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/connections/meta-ads`, { method: "PUT", body: JSON.stringify({ adAccountId: f.adAccountId, accessToken: f.accessToken, brandId: f.brandId || null }) }), "Meta ad account connected."); }}>
              <Input required placeholder="Ad account ID (act_…)" value={f.adAccountId ?? ""} onChange={set("adAccountId")} aria-label="Ad account ID" />
              <Input type="password" required placeholder="System-user access token (ads_read)" value={f.accessToken ?? ""} onChange={set("accessToken")} aria-label="Access token" />
              {brandSelect}
              {!conns.data?.adsSyncAvailable && noSync}
              <div><Button type="submit" disabled={busy}>Connect Meta</Button></div>
            </form>
          )}
        </div>
      )}
      {msg && <p className={cn("rounded-[10px] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}
      {runs.data && runs.data.data.length > 0 && (
        <details className="group text-[13px]">
          <summary className="cursor-pointer select-none font-medium text-[var(--text-muted)] hover:text-[var(--text)]">Recent syncs</summary>
          <ul className="mt-2 flex flex-col gap-1 text-xs text-[var(--text-muted)]">{runs.data.data.slice(0, 15).map((r, i) => (
            <li key={i} className={cn("flex gap-2", r.status === "failed" && "text-[var(--danger)]")}>
              <span aria-hidden className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", r.status === "failed" ? "bg-[var(--danger)]" : r.status === "succeeded" ? "bg-[var(--success)]" : "bg-[var(--text-subtle)]")} />
              <span>{new Date(r.started_at).toLocaleString()} · {r.source} · {r.status}{r.status === "succeeded" ? ` (${r.rows_written} rows)` : ""}{r.error ? ` · ${r.error}` : ""}</span>
            </li>
          ))}</ul>
        </details>
      )}
      </div>
    </Card>
  );
}
