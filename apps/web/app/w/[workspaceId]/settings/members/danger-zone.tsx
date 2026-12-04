"use client";
import { useState } from "react";
import { Button, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useApi } from "@/lib/use-api";
import { DangerPanel, noteClass, warnClass } from "../parts";

type Deletion = { request: { purge_after: string; last_error: string | null } | null; graceDays: number; mode: "dry_run" | "live" };

export function DangerZone({ workspaceId }: { workspaceId: string }) {
  // only owners may read this; for everyone else it fails and the workspace card is not shown
  const { data, reload } = useApi<Deletion>(`/workspaces/${workspaceId}/deletion`);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [wsMsg, setWsMsg] = useState("");
  const [meMsg, setMeMsg] = useState("");

  async function run(setMsg: (m: string) => void, action: () => Promise<void>) {
    setBusy(true); setMsg("");
    try {
      await action();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const scheduleWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    void run(setWsMsg, async () => {
      await api(`/workspaces/${workspaceId}/deletion`, { method: "POST", body: JSON.stringify({ confirmName: name }) });
      setName("");
      await reload();
    });
  };
  const cancel = () => void run(setWsMsg, async () => {
    await api(`/workspaces/${workspaceId}/deletion`, { method: "DELETE" });
    await reload();
  });
  const deleteMe = (e: React.FormEvent) => {
    e.preventDefault();
    void run(setMeMsg, async () => {
      await api("/me", { method: "DELETE", body: JSON.stringify({ confirmEmail: email }) });
      await supabase().auth.signOut({ scope: "local" });
      window.location.assign("/sign-in");
    });
  };

  // typing the name or address is the confirmation, so these forms ask nothing more
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-[20px] font-medium">Danger zone</h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {data && (
          <DangerPanel title="Delete workspace"
            description={data.request ? undefined : <>Removes brands, content, files, billing records and members after {data.graceDays} days. You can cancel until then. Export anything you need first. Type the workspace name to confirm.</>}>
            {data.mode !== "live" && <p role="note" className={warnClass()}>Removal is switched off on this installation, so a scheduled deletion is recorded but nothing is removed.</p>}
            {data.request ? (
              <>
                <p className="text-sm font-medium text-[var(--text)]">Scheduled: brands, content, files and members will be removed after {new Date(data.request.purge_after).toLocaleDateString()}.</p>
                {data.request.last_error && <p className="text-sm text-[var(--danger)]">{data.request.last_error}</p>}
                <div><Button variant="secondary" disabled={busy} onClick={cancel}>Cancel deletion</Button></div>
              </>
            ) : (
              <form onSubmit={scheduleWorkspace} className="flex flex-col gap-2 sm:flex-row">
                <Input required value={name} onChange={(e) => setName(e.target.value)} aria-label="Workspace name" placeholder="Workspace name" autoComplete="off" />
                <Button type="submit" variant="danger" disabled={busy} className="shrink-0 whitespace-nowrap">Schedule deletion</Button>
              </form>
            )}
            {wsMsg && <p role="alert" className={noteClass(true)}>{wsMsg}</p>}
          </DangerPanel>
        )}
        <DangerPanel title="Delete my account" description="Takes effect immediately and cannot be undone. Work you did stays in its workspaces without your name. Type your email address to confirm.">
          <form onSubmit={deleteMe} className="flex flex-col gap-2 sm:flex-row">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Your email address" placeholder="Your email address" autoComplete="off" />
            <Button type="submit" variant="danger" disabled={busy} className="shrink-0 whitespace-nowrap">Delete account</Button>
          </form>
          {meMsg && <p role="alert" className={noteClass(true)}>{meMsg}</p>}
        </DangerPanel>
      </div>
    </div>
  );
}
