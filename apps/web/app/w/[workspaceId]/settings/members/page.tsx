"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Download, Link2 } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { downloadFromApi } from "@/lib/download";
import { BrandPicker, type BrandOption } from "@/components/team/BrandPicker";
import { Spot } from "@/components/art/Spots";
import { DangerZone } from "./danger-zone";
import { useApi } from "@/lib/use-api";
import { noteClass } from "../parts";

type Member = { user_id: string; role: string; status: string; brand_ids?: string[] | null; user: { email: string; full_name: string | null } };
const ROLES = ["admin", "editor", "contributor", "reviewer", "viewer"];
const roleName = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);

export default function Members() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, reload, error } = useApi<{ data: Member[] }>(`/workspaces/${workspaceId}/members`);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [link, setLink] = useState("");
  const [emailed, setEmailed] = useState(false);
  const [msg, setMsg] = useState("");
  const [exporting, setExporting] = useState("");
  const [exportMsg, setExportMsg] = useState("");
  const brands = useApi<{ data: BrandOption[] }>(`/workspaces/${workspaceId}/brands`);
  const [inviteBrands, setInviteBrands] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<{ userId: string; value: string[] | null }>();
  const [accessMsg, setAccessMsg] = useState("");
  const options = brands.data?.data ?? [];

  async function saveAccess() {
    if (!editing) return;
    setAccessMsg("");
    try {
      await api(`/workspaces/${workspaceId}/members/${editing.userId}/brands`, { method: "PUT", body: JSON.stringify({ brandIds: editing.value }) });
      setEditing(undefined);
      await reload();
    } catch (err) {
      setAccessMsg((err as Error).message);
    }
  }
  const accessLabel = (ids: string[] | null | undefined) => (!ids ? "All brands" : ids.length === 1 ? options.find((b) => b.id === ids[0])?.name ?? "1 brand" : `${ids.length} brands`);

  async function exportData(path: string) {
    setExporting(path); setExportMsg("");
    try {
      await downloadFromApi(path);
      setExportMsg("Download started.");
    } catch (err) {
      setExportMsg((err as Error).message);
    } finally {
      setExporting("");
    }
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const r = await api<{ token: string; emailed?: boolean }>(`/workspaces/${workspaceId}/invites`, { method: "POST", body: JSON.stringify({ email, role, ...(inviteBrands && { brandIds: inviteBrands }) }) });
      setLink(`${window.location.origin}/invite/${r.token}`);
      setEmailed(!!r.emailed);
      setEmail("");
      setInviteBrands(null);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function changeRole(userId: string, newRole: string) {
    try {
      await api(`/workspaces/${workspaceId}/members/${userId}`, { method: "PATCH", body: JSON.stringify({ role: newRole }) });
      await reload();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Team" art={<Spot name="chappals" />} description="Who works in this workspace, what each person can do, and which brands they see." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 lg:self-start">
          <CardHeader title="Invite someone" description="They get a link to join with the role you pick." />
          <form onSubmit={invite} className="flex flex-col gap-3">
            <Field label="Email" htmlFor="invite-email">
              <Input id="invite-email" type="email" required placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
            </Field>
            <div className="flex items-end gap-2">
              <Field label="Role" htmlFor="invite-role" className="flex-1">
                <Select id="invite-role" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
                  {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                </Select>
              </Field>
              <Button type="submit" disabled={inviteBrands?.length === 0}>Invite</Button>
            </div>
            {options.length > 0 && <div className="pt-1"><BrandPicker name="invite-brands" brands={options} value={inviteBrands} onChange={setInviteBrands} /></div>}
          </form>
          {link && (
            <div role="status" className="pop mt-4 rounded-[12px] bg-[var(--accent-soft)] p-4 text-sm shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_28%,transparent)]">
              <p className="flex items-start gap-2 text-[var(--text)]"><Link2 size={16} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-ink)]" /><span>{emailed ? "Invitation emailed. You can also share this link" : "No email was sent. Share this invite link yourself"} (valid 7 days):</span></p>
              <code className="mt-2 block select-all break-all rounded-[8px] bg-[var(--surface)] px-3 py-2 font-mono text-[13px] shadow-[inset_0_0_0_1px_var(--border)]">{link}</code>
            </div>
          )}
          {msg && <p role="alert" className={noteClass(true, "mt-3")}>{msg}</p>}
        </Card>

        <Card className="p-0 lg:col-span-7">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6"><CardHeader title="People" description={data ? `${data.data.length} ${data.data.length === 1 ? "person" : "people"} in this workspace` : undefined} className="mb-3" /></div>
          {error && <p role="alert" className={noteClass(true, "mx-5 mb-5 sm:mx-6")}>The team couldn&apos;t be loaded: {error}</p>}
          {!data && !error && <div className="flex flex-col gap-3 px-5 pb-5 sm:px-6">{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><div aria-hidden className="skeleton h-9 w-9 shrink-0" /><Skeleton className="h-4 flex-1" /><div aria-hidden className="skeleton h-8 w-28" /></div>)}</div>}
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] empty:hidden">
            {data?.data.map((m) => (
              <div key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={m.user.full_name ?? m.user.email} size={36} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{m.user.full_name ?? m.user.email}</p>
                    <p className="truncate text-[13px] text-[var(--text-muted)]">{m.user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {m.status !== "active" && <Badge tone="warning">{m.status}</Badge>}
                  {m.role === "owner" ? <Badge tone="accent">owner</Badge> : (
                    <select className="field field-sm w-auto" value={m.role} onChange={(e) => changeRole(m.user_id, e.target.value)} aria-label={`Role for ${m.user.email}`}>
                      {ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                    </select>
                  )}
                  {m.role !== "owner" && options.length > 0 && (
                    <Button variant="soft" size="sm" className="max-w-[10rem]" aria-expanded={editing?.userId === m.user_id} aria-label={`Brand access for ${m.user.email}: ${accessLabel(m.brand_ids)}`}
                      onClick={() => { setAccessMsg(""); setEditing(editing?.userId === m.user_id ? undefined : { userId: m.user_id, value: m.brand_ids ?? null }); }}><span className="truncate">{accessLabel(m.brand_ids)}</span></Button>
                  )}
                </div>
                {editing?.userId === m.user_id && (
                  <div className="pop flex w-full flex-col gap-3 rounded-[12px] bg-[var(--bg)] p-4">
                    <BrandPicker name={`brands-${m.user_id}`} brands={options} value={editing.value} onChange={(value) => setEditing({ userId: m.user_id, value })} />
                    <div className="flex gap-2"><Button size="sm" disabled={editing.value?.length === 0} onClick={() => void saveAccess()}>Save access</Button><Button size="sm" variant="ghost" onClick={() => setEditing(undefined)}>Close</Button></div>
                    {accessMsg && <p role="alert" className={noteClass(true)}>{accessMsg}</p>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-12">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-[17px] font-medium leading-tight">Export data</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-muted)]">Download records as a JSON file. Uploaded files stay in the media library; passwords and keys are never included. The workspace export is for owners and admins.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={!!exporting} onClick={() => exportData(`/workspaces/${workspaceId}/export`)}><Download size={16} aria-hidden />{exporting.startsWith("/workspaces") ? "Preparing…" : "Export workspace"}</Button>
              <Button variant="secondary" disabled={!!exporting} onClick={() => exportData("/me/export")}><Download size={16} aria-hidden />{exporting === "/me/export" ? "Preparing…" : "Export my data"}</Button>
            </div>
          </div>
          {exportMsg && <p role="status" className="mt-3 text-sm text-[var(--text-muted)]">{exportMsg}</p>}
        </Card>

        <div className="lg:col-span-12"><DangerZone workspaceId={workspaceId} /></div>
      </div>
    </div>
  );
}
