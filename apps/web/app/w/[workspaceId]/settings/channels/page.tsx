"use client";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import type { PostingTimes } from "@arcatic/core";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { channelDot } from "@/lib/channels";
import { AnalyticsSources } from "@/components/analytics/AnalyticsSources";
import { PostingTimesEditor } from "@/components/publish/PostingTimes";
import { Spot } from "@/components/art/Spots";
import { confirmAction } from "@/components/shell/Confirm";
import { calmClass, noteClass } from "../parts";

type AccountType = { identifier: string; label: string; note?: string };
type Conn = { provider: string; base_url: string; username: string | null; status: string; last_checked_at: string | null; last_error: string | null };
type Account = {
  id: string; brand_id: string | null; provider: string; display_name: string | null; avatar_url: string | null; status: string; channel: string; transport: string;
  enabled: boolean; min_role: string; settings: { identifier?: string; siteUrl?: string }; last_synced_at: string | null; last_error: string | null; posting_times: PostingTimes | null;
};
type Overview = { data: Conn[]; postizConfigured: boolean; mode: "dry_run" | "live"; channels: Array<{ key: string; label: string; transport: string; accountTypes: AccountType[]; maxChars: number | null; media: string }> };
const ROUTE: Record<string, string> = { postiz: "Publishing service (Postiz)", wordpress: "Your WordPress site", mautic: "Your Mautic instance" };
const statusTone = (s: string) => (s === "active" ? "success" : s === "refresh_needed" ? "warning" : s === "disconnected" ? "neutral" : "danger");

function Channels() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const base = `/workspaces/${workspaceId}`;
  const overview = useApi<Overview>(`${base}/publishing/connections`);
  const accounts = useApi<{ data: Account[] }>(`${base}/connected-accounts`);
  const brands = useApi<{ data: Array<{ id: string; name: string }> }>(`${base}/brands`);
  const me = useApi<{ role: string }>(base);
  const manage = ["owner", "admin"].includes(me.data?.role ?? "");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  const [postizKey, setPostizKey] = useState("");
  const [wp, setWp] = useState({ siteUrl: "", username: "", appPassword: "", brandId: "" });
  const [mautic, setMautic] = useState({ baseUrl: "", username: "", password: "" });
  const synced = useRef(false);

  const postiz = overview.data?.data.find((c) => c.provider === "postiz" && c.status === "active");
  const mauticConn = overview.data?.data.find((c) => c.provider === "mautic" && c.status === "active");

  async function run(fn: () => Promise<unknown>, ok: string | ((r: any) => string)) {
    setBusy(true);
    setMsg(undefined);
    try {
      const r = await fn();
      setMsg({ text: typeof ok === "string" ? ok : ok(r) });
      await Promise.all([overview.reload(), accounts.reload()]);
      return true;
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const syncText = (r: { postiz?: { added: number; disconnected: number; unsupported: string[]; overLimit: number } }) =>
    r.postiz ? `Synced: ${r.postiz.added} new, ${r.postiz.disconnected} disconnected${r.postiz.overLimit ? `, ${r.postiz.overLimit} added switched off (plan limit)` : ""}${r.postiz.unsupported.length ? `; not supported here: ${r.postiz.unsupported.join(", ")}` : ""}.` : "Synced.";

  // back from a Postiz connect page → pull the new account in
  useEffect(() => {
    if (!search.get("connected") || synced.current || !manage) return;
    synced.current = true;
    void run(() => api(`${base}/connected-accounts/sync`, { method: "POST" }), syncText).then(() => router.replace(`/w/${workspaceId}/settings/channels`));
  }, [search, manage]);  // eslint-disable-line react-hooks/exhaustive-deps

  const connect = (identifier: string) => run(async () => {
    const r = await api<{ url: string }>(`${base}/connected-accounts/connect`, { method: "POST", body: JSON.stringify({ identifier }) });
    window.location.href = r.url;
  }, "Opening the connection page…");
  const patch = (id: string, body: Record<string, unknown>) => run(() => api(`${base}/connected-accounts/${id}`, { method: "PATCH", body: JSON.stringify(body) }), "Saved.");

  const disconnectService = async () => {
    if (!(await confirmAction({ title: "Disconnect the publishing service?", body: "Its accounts are disconnected and scheduled posts to them will fail.", confirm: "Disconnect", tone: "danger" }))) return;
    void run(() => api(`${base}/publishing/connections/postiz`, { method: "DELETE" }), "Publishing service disconnected.");
  };
  const disconnectAccount = async (a: Account) => {
    if (!(await confirmAction({ title: `Disconnect ${a.display_name}?`, body: "Posts scheduled to it are cancelled.", confirm: "Disconnect", tone: "danger" }))) return;
    const also = a.transport === "postiz" && await confirmAction({ title: "Also remove it from the publishing service?", body: "Choose Keep it there to leave the account in Postiz for later.", confirm: "Remove it too", cancel: "Keep it there", tone: "danger" });
    void run(() => api(`${base}/connected-accounts/${a.id}${also ? "?removeFromPostiz=1" : ""}`, { method: "DELETE" }), "Disconnected.");
  };
  const disconnectMautic = async () => {
    if (!(await confirmAction({ title: "Disconnect Mautic?", body: "Scheduled emails will fail.", confirm: "Disconnect", tone: "danger" }))) return;
    void run(() => api(`${base}/publishing/connections/mautic`, { method: "DELETE" }), "Mautic disconnected.");
  };

  const social = overview.data?.channels.filter((c) => c.transport === "postiz") ?? [];
  const list = accounts.data?.data ?? [];

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Channels" art={<Spot name="tincans" />} description="Connect the accounts Arcatic publishes to. Nothing is posted without an approved version." />
      <div className="flex flex-col gap-5">
        {msg && <p className={noteClass(msg.err)} role="status">{msg.text}</p>}

        <Card>
          <CardHeader title="Social accounts" description="Social network accounts, connected through the publishing service."
            action={overview.data && (postiz ? <Badge tone="success">publishing service connected</Badge> : <Badge>not set up</Badge>)} />
          {!overview.data ? (
            overview.error
              ? <p role="alert" className={noteClass(true)}>{overview.error}</p>
              : <div className="flex flex-col gap-2"><div aria-hidden className="skeleton h-4 w-2/3" /><Skeleton className="h-10 max-w-md" /></div>
          ) : !overview.data.postizConfigured ? (
            <p className={calmClass()}>Social publishing isn&apos;t available on this installation yet (the Postiz service URL isn&apos;t configured).</p>
          ) : !postiz ? (
            manage ? (
              <form className="flex max-w-2xl flex-col gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/publishing/connections/postiz`, { method: "PUT", body: JSON.stringify({ apiKey: postizKey }) }).then((r) => { setPostizKey(""); return r; }), (r: { sync: { added: number } }) => `Connected; ${r.sync.added} account(s) found.`); }}>
                <p className="leading-relaxed text-[var(--text-muted)]">Each workspace has its own organisation in the publishing service (Postiz). Paste that organisation&apos;s public API key (Postiz → Settings → Public API). It&apos;s stored encrypted.</p>
                <div className="flex flex-col gap-2 sm:flex-row"><Input type="password" required minLength={10} value={postizKey} onChange={(e) => setPostizKey(e.target.value)} placeholder="Postiz API key" aria-label="Postiz API key" /><Button type="submit" disabled={busy}>Connect</Button></div>
              </form>
            ) : <p className={calmClass()}>An owner or admin needs to set up social publishing.</p>
          ) : manage ? (
            <div className="flex flex-col gap-4">
              <div>
                <p className="mb-2.5 text-sm text-[var(--text-muted)]">Add an account (you&apos;ll sign in to the platform, then come back here):</p>
                <div className="flex flex-wrap gap-2">
                  {social.flatMap((c) => c.accountTypes.map((t) => (
                    <Button key={t.identifier} variant="secondary" size="sm" disabled={busy} title={t.note} onClick={() => void connect(t.identifier)}>
                      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: channelDot(c.key) }} /><Plus size={14} aria-hidden />{t.label}
                    </Button>
                  )))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-3">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run(() => api(`${base}/connected-accounts/sync`, { method: "POST" }), syncText)}><RefreshCw size={14} aria-hidden />Sync accounts</Button>
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void disconnectService()}>Disconnect publishing service</Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="p-0">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6"><CardHeader title="Connected accounts" description="Who each account posts for, who may publish to it, and when queued posts go out." className="mb-4" /></div>
          {!accounts.data && (accounts.error
            ? <p role="alert" className={noteClass(true, "mx-5 mb-5 sm:mx-6")}>{accounts.error}</p>
            : <div className="flex flex-col gap-3 px-5 pb-5 sm:px-6"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>)}
          {accounts.data && list.length === 0 && (
            <div className="pb-2"><EmptyState compact art={<Spot name="tincans" />} title="No accounts yet" body="Connect social accounts, a WordPress site or a Mautic instance, and they'll be listed here." /></div>
          )}
          {list.length > 0 && (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {list.map((a) => (
                <li key={a.id} className={cn("flex flex-col gap-3 px-5 py-4 sm:px-6", !a.enabled && "bg-[color-mix(in_srgb,var(--surface-2)_45%,transparent)]")}>
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="relative shrink-0">
                        {a.avatar_url ? <img src={a.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-[var(--surface-2)] text-[13px] font-medium text-[var(--text-muted)]">{a.channel.slice(0, 2).toUpperCase()}</span>}
                        <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full shadow-[0_0_0_2px_var(--surface)]" style={{ background: channelDot(a.channel) }} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{a.display_name ?? a.provider}</p>
                        <p className="truncate text-[13px] text-[var(--text-muted)]">{overview.data?.channels.find((c) => c.key === a.channel)?.label ?? a.channel}{a.last_error ? <span className="text-[var(--danger)]"> · {a.last_error}</span> : ""}</p>
                      </div>
                      <Badge tone={statusTone(a.status)}>{a.status.replace("_", " ")}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <label className={cn("inline-flex h-8 items-center gap-2 rounded-[8px] bg-[var(--bg)] px-2.5", manage && !busy && "cursor-pointer hover:bg-[var(--surface-2)]")}>
                        <input type="checkbox" checked={a.enabled} disabled={!manage || busy} onChange={(e) => void patch(a.id, { enabled: e.target.checked })} /> On
                      </label>
                      <select className="field field-sm w-auto" value={a.brand_id ?? ""} disabled={!manage || busy} aria-label="Brand" onChange={(e) => void patch(a.id, { brandId: e.target.value || null })}>
                        <option value="">All brands</option>{brands.data?.data.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                      <select className="field field-sm w-auto" value={a.min_role} disabled={!manage || busy} aria-label="Who can publish" onChange={(e) => void patch(a.id, { minRole: e.target.value })}>
                        <option value="editor">Editors+ can publish</option><option value="admin">Admins+ can publish</option><option value="owner">Owners only</option>
                      </select>
                      {manage && a.transport === "postiz" && a.settings.identifier && a.status !== "active" && <Button variant="secondary" size="sm" onClick={() => void connect(a.settings.identifier!)}>Reconnect</Button>}
                      {manage && a.status !== "disconnected" && (
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void disconnectAccount(a)}>Disconnect</Button>
                      )}
                    </div>
                  </div>
                  {a.status !== "disconnected" && (
                    <PostingTimesEditor account={a.display_name ?? a.provider} value={a.posting_times} canEdit={manage} busy={busy}
                      onSave={(next) => run(() => api(`${base}/connected-accounts/${a.id}/posting-times`, { method: "PUT", body: JSON.stringify(next) }), "Posting times saved.")} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <AnalyticsSources workspaceId={workspaceId} brands={brands.data?.data ?? []} manage={manage} />

        {manage && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <form className="flex flex-col gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); void run(() => api(`${base}/connected-accounts/wordpress`, { method: "POST", body: JSON.stringify({ ...wp, brandId: wp.brandId || null }) }).then(() => setWp({ siteUrl: "", username: "", appPassword: "", brandId: "" })), "WordPress site connected."); }}>
                <CardHeader title="WordPress site" className="mb-1" description="Use an Application Password (WordPress → Users → Profile → Application Passwords), not your login password. HTTPS only." />
                <Input type="url" required placeholder="https://blog.example.com" value={wp.siteUrl} onChange={(e) => setWp({ ...wp, siteUrl: e.target.value })} aria-label="Site URL" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input required placeholder="WordPress username" value={wp.username} onChange={(e) => setWp({ ...wp, username: e.target.value })} aria-label="Username" />
                  <Input type="password" required placeholder="Application password" value={wp.appPassword} onChange={(e) => setWp({ ...wp, appPassword: e.target.value })} aria-label="Application password" />
                </div>
                <Field label="Brand" htmlFor="wp-brand">
                  <Select id="wp-brand" value={wp.brandId} onChange={(e) => setWp({ ...wp, brandId: e.target.value })}>
                    <option value="">All brands</option>{brands.data?.data.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                </Field>
                <div className="pt-1"><Button type="submit" disabled={busy}>Connect site</Button></div>
              </form>
            </Card>
            <Card>
              <form className="flex flex-col gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); void run(() => api<{ segments: number }>(`${base}/publishing/connections/mautic`, { method: "PUT", body: JSON.stringify(mautic) }).then((r) => { setMautic({ baseUrl: "", username: "", password: "" }); return r; }), (r: { segments: number }) => `Mautic connected; ${r.segments} segment(s) found. Switch on the ones you'll send to.`); }}>
                <CardHeader title="Email (Mautic)" className="mb-1" action={mauticConn && <Badge tone="success">connected</Badge>}
                  description="Each segment becomes an email target. Mautic needs its API and HTTP basic auth enabled (Configuration → API Settings)." />
                <Input type="url" required placeholder="https://mautic.example.com" value={mautic.baseUrl} onChange={(e) => setMautic({ ...mautic, baseUrl: e.target.value })} aria-label="Mautic URL" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input required placeholder="API user" value={mautic.username} onChange={(e) => setMautic({ ...mautic, username: e.target.value })} aria-label="Mautic user" />
                  <Input type="password" required placeholder="Password" value={mautic.password} onChange={(e) => setMautic({ ...mautic, password: e.target.value })} aria-label="Mautic password" />
                </div>
                <div className="flex flex-wrap gap-2 pt-1"><Button type="submit" disabled={busy}>{mauticConn ? "Update" : "Connect Mautic"}</Button>
                  {mauticConn && <Button type="button" variant="ghost" disabled={busy} onClick={() => void disconnectMautic()}>Disconnect</Button>}
                </div>
              </form>
            </Card>
          </div>
        )}

        {overview.data && (
          <Card className="p-0">
            <div className="px-5 pt-5 sm:px-6 sm:pt-6">
              <CardHeader title="What each channel accepts" className="mb-3"
                description={<>Checked before anything is queued. The platform can still refuse a post, for example over its daily quota or file size.{overview.data.mode === "dry_run" && " This installation is in dry-run mode: scheduled posts are checked and recorded, not sent."}</>} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[13px] text-[var(--text-subtle)]">
                  <tr><th className="px-5 py-2.5 font-normal sm:px-6">Channel</th><th className="hidden px-3 py-2.5 font-normal md:table-cell">Sent through</th><th className="px-3 py-2.5 font-normal">Text limit</th><th className="px-5 py-2.5 font-normal sm:px-6">Media</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {overview.data.channels.map((c) => (
                    <tr key={c.key} className="align-top">
                      <th scope="row" className="px-5 py-3 font-medium sm:px-6"><span className="inline-flex items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: channelDot(c.key) }} />{c.label}</span></th>
                      <td className="hidden px-3 py-3 text-[var(--text-muted)] md:table-cell">{ROUTE[c.transport] ?? c.transport}</td>
                      <td className="tabular px-3 py-3">{c.maxChars ? c.maxChars.toLocaleString("en-US") : "—"}</td>
                      <td className="px-5 py-3 text-[var(--text-muted)] sm:px-6">{c.media}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function ChannelsPage() {
  return <Suspense><Channels /></Suspense>;
}
