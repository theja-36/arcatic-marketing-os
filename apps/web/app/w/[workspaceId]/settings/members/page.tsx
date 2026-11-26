"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { downloadFromApi } from "@/lib/download";
import { BrandPicker, type BrandOption } from "@/components/team/BrandPicker";
import { DangerZone } from "./danger-zone";
import { useApi } from "@/lib/use-api";

type Member = { user_id: string; role: string; status: string; brand_ids?: string[] | null; user: { email: string; full_name: string | null } };
const ROLES = ["admin", "editor", "contributor", "reviewer", "viewer"];

export default function Members() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, reload } = useApi<{ data: Member[] }>(`/workspaces/${workspaceId}/members`);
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
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Team</h1>
      <Card>
        <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
          <Input type="email" required placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
          <select className="h-9 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <Button type="submit" disabled={inviteBrands?.length === 0}>Invite</Button>
        </form>
        {options.length > 0 && <div className="mt-3"><BrandPicker name="invite-brands" brands={options} value={inviteBrands} onChange={setInviteBrands} /></div>}
        {link && <p role="status" className="mt-3 break-all text-sm">{emailed ? "Invitation emailed. You can also share this link" : "No email was sent. Share this invite link yourself"} (valid 7 days): <code>{link}</code></p>}
        {msg && <p className="mt-3 text-sm text-[var(--danger)]">{msg}</p>}
      </Card>
      <Card className="divide-y divide-[var(--border)] p-0 empty:hidden">
        {data?.data.map((m) => (
          <div key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{m.user.full_name ?? m.user.email}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">{m.user.email}</p>
            </div>
            <div className="flex items-center gap-2">
              {m.status !== "active" && <Badge tone="warning">{m.status}</Badge>}
              {m.role === "owner" ? <Badge tone="accent">owner</Badge> : (
                <select className="h-8 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-sm" value={m.role} onChange={(e) => changeRole(m.user_id, e.target.value)} aria-label={`Role for ${m.user.email}`}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              )}
              {m.role !== "owner" && options.length > 0 && (
                <Button variant="ghost" className="h-8 px-2 text-xs" aria-expanded={editing?.userId === m.user_id} aria-label={`Brand access for ${m.user.email}: ${accessLabel(m.brand_ids)}`}
                  onClick={() => { setAccessMsg(""); setEditing(editing?.userId === m.user_id ? undefined : { userId: m.user_id, value: m.brand_ids ?? null }); }}>{accessLabel(m.brand_ids)}</Button>
              )}
            </div>
            {editing?.userId === m.user_id && (
              <div className="flex w-full flex-col gap-2 rounded-md bg-[var(--surface-2)] p-3">
                <BrandPicker name={`brands-${m.user_id}`} brands={options} value={editing.value} onChange={(value) => setEditing({ userId: m.user_id, value })} />
                <div><Button className="h-8 px-3 text-xs" disabled={editing.value?.length === 0} onClick={() => void saveAccess()}>Save access</Button></div>
                {accessMsg && <p role="alert" className="text-sm text-[var(--danger)]">{accessMsg}</p>}
              </div>
            )}
          </div>
        ))}
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Export data</h2>
        <p className="text-sm text-[var(--text-muted)]">Download records as a JSON file. Uploaded files stay in the media library; passwords and keys are never included. The workspace export is for owners and admins.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!!exporting} onClick={() => exportData(`/workspaces/${workspaceId}/export`)}>{exporting.startsWith("/workspaces") ? "Preparing…" : "Export workspace"}</Button>
          <Button variant="secondary" disabled={!!exporting} onClick={() => exportData("/me/export")}>{exporting === "/me/export" ? "Preparing…" : "Export my data"}</Button>
        </div>
        {exportMsg && <p role="status" className="text-sm">{exportMsg}</p>}
      </Card>
      <DangerZone workspaceId={workspaceId} />
    </div>
  );
}
