"use client";
import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { Button, EmptyState } from "@arcatic/ui";
import { api } from "@/lib/api";
import { driveConfigured, pickDriveFiles } from "@/lib/google-drive";
import { Spot } from "@/components/art/Spots";

export function DriveImport({ workspaceId, brandId, onDone }: { workspaceId: string; brandId: string; onDone: () => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!driveConfigured) {
    return (
      <EmptyState compact art={<Spot name="folders" />} title="Google Drive import is not set up"
        body="Google Drive import isn't configured for this installation (needs a Google Cloud OAuth client and Picker API key)." />
    );
  }

  async function pick() {
    setBusy(true);
    setMsg("");
    try {
      const { token, files } = await pickDriveFiles();
      if (!files.length) return;
      const r = await api<{ data: Array<{ error?: { message: string } }> }>(`/workspaces/${workspaceId}/brands/${brandId}/sources/drive`, {
        method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify({ accessToken: token, files }),
      });
      const failed = r.data.filter((x) => x.error);
      setMsg(failed.length ? `${files.length - failed.length} file(s) importing; ${failed.length} couldn't start: ${failed[0]!.error!.message}` : `${files.length} file(s) importing.`);
      onDone();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-[14px] bg-[var(--bg)] p-4 sm:flex-row sm:items-center sm:p-5">
      <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-[var(--surface)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1px_var(--border)]"><FolderOpen size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-[var(--text)]">Import from Google Drive</p>
        <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">Pick Docs, Sheets, Slides, PDFs or Office files. Arcatic only gets access to the files you pick.</p>
        {msg && <p role="status" className="mt-2 text-[13px] text-[var(--text)]">{msg}</p>}
      </div>
      <Button onClick={pick} disabled={busy}>{busy ? "Working…" : "Choose from Google Drive"}</Button>
    </div>
  );
}
