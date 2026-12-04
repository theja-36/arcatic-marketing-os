"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { noteClass } from "../parts";

type Key = { id: string; name: string; prefix: string; role: string; scopes: string[]; last_used_at: string | null; revoked_at: string | null };

export default function ApiKeys() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { data, reload, error } = useApi<{ data: Key[] }>(`/workspaces/${workspaceId}/api-keys`);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");

  const [msg, setMsg] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const r = await api<{ key: string }>(`/workspaces/${workspaceId}/api-keys`, { method: "POST", body: JSON.stringify({ name, role: "editor" }) });
      setSecret(r.key);
      setName("");
      await reload();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  const revoke = (id: string) => {
    setMsg("");
    api(`/workspaces/${workspaceId}/api-keys/${id}`, { method: "DELETE" }).then(reload).catch((err: Error) => setMsg(err.message));
  };

  return (
    <div>
      <PageHeader eyebrow="Settings" title="API keys" art={<Spot name="key" />}
        description="Keys let other tools, like Zapier or your own scripts, work in this workspace with editor access." />
      {error && <p role="alert" className={noteClass(true, "mb-5")}>The keys couldn&apos;t be loaded: {error}</p>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5 lg:self-start">
          <CardHeader title="New key" description="Name it after where it will be used, so it's easy to revoke later." />
          <form onSubmit={create} className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
            <Input required placeholder="Key name, e.g. Zapier" value={name} onChange={(e) => setName(e.target.value)} aria-label="Key name" />
            <Button type="submit" className="shrink-0 whitespace-nowrap">Create key</Button>
          </form>
          {msg && <p role="alert" className={noteClass(true, "mt-3")}>{msg}</p>}
          {secret && (
            <div className="pop mt-4 rounded-[12px] bg-[var(--accent-soft)] p-4 text-sm shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_30%,transparent)]">
              <p className="flex items-center gap-2 font-medium text-[var(--accent-ink)]"><KeyRound size={16} aria-hidden />Copy this key now — it won't be shown again.</p>
              <code className="mt-2 block select-all break-all rounded-[8px] bg-[var(--surface)] px-3 py-2 font-mono text-[13px] text-[var(--text)] shadow-[inset_0_0_0_1px_var(--border)]">{secret}</code>
            </div>
          )}
        </Card>

        <Card className="p-0 lg:col-span-7">
          <div className="px-5 pt-5 sm:px-6 sm:pt-6"><CardHeader title="Keys" description="Revoking a key stops it working straight away." className="mb-3" /></div>
          {!data && !error && <div className="flex flex-col gap-3 px-5 pb-5 sm:px-6"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
          {data?.data.length === 0 && <div className="pb-2"><EmptyState compact art={<Spot name="key" />} title="No keys yet" body="Create one when a tool needs to read or write in this workspace." /></div>}
          {!!data?.data.length && (
            <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {data.data.map((k) => (
                <li key={k.id} className={cn("flex items-center justify-between gap-3 px-5 py-3.5 text-sm sm:px-6", k.revoked_at && "text-[var(--text-muted)]")}>
                  <div className="min-w-0">
                    <p className={cn("truncate font-medium", k.revoked_at ? "text-[var(--text-muted)]" : "text-[var(--text)]")}>{k.name}</p>
                    <p className="truncate text-[13px] text-[var(--text-subtle)]"><span className="font-mono">{k.prefix}…</span> · {k.role} · {k.last_used_at ? `used ${new Date(k.last_used_at).toLocaleDateString()}` : "never used"}</p>
                  </div>
                  {k.revoked_at ? <Badge>revoked</Badge> : (
                    <Button variant="danger" size="sm" onClick={() => revoke(k.id)}>Revoke</Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
