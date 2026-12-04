"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import type { Brief, BriefSection } from "@arcatic/core";
import { Button, Card, CardHeader, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Mascot } from "@/components/art/Doorstep";

type Row = { id: string; brief_date: string; headline: string; sections: BriefSection[]; stats: Brief["stats"]; source: "schedule" | "user"; updated_at: string };
type List = { data: Row[]; today: string; settings: { enabled: boolean; sendEmail: boolean } };

const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toLowerCase();

export default function BriefPage() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const list = useApi<List>(`${base}/briefs`);
  const [picked, setPicked] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const built = useRef(false);

  async function refresh() {
    setBusy(true);
    setErr("");
    try { await api(`${base}/briefs/refresh`, { method: "POST" }); setPicked(undefined); await list.reload(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  // the first visit of the day builds it, so the page is never empty on a working brand
  useEffect(() => {
    if (!list.data || built.current) return;
    if (!list.data.data.some((b) => b.brief_date === list.data!.today)) { built.current = true; void refresh(); }
  }, [list.data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveSettings(next: { enabled: boolean; sendEmail: boolean }) {
    setErr("");
    try { await api(`${base}/briefs/settings`, { method: "PUT", body: JSON.stringify(next) }); await list.reload(); }
    catch (e) { setErr((e as Error).message); }
  }

  const rows = list.data?.data ?? [];
  const shown = rows.find((r) => r.brief_date === (picked ?? list.data?.today)) ?? rows[0];
  const s = list.data?.settings;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageHeader title="Daily brief" description={shown ? `${longDate(shown.brief_date)}. Built ${clock(shown.updated_at)} from your calendar, approvals and results.` : "What needs you today, what is going out and what is coming."}
        actions={<Button variant="secondary" disabled={busy} onClick={() => void refresh()}><RefreshCw size={16} aria-hidden className={busy ? "animate-spin" : undefined} />{busy ? "Updating…" : "Refresh"}</Button>} />

      {err && <p role="alert" className="rounded-[12px] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--danger)] shadow-[inset_0_0_0_1px_var(--border)]">{err}</p>}

      {!shown ? (
        <div className="flex flex-col gap-4"><Skeleton className="h-28" /><Skeleton className="h-40" /></div>
      ) : (<>
        <Card panel className="flex items-center gap-4 p-5 sm:p-6">
          <svg viewBox="0 0 150 110" className="hidden h-20 w-28 shrink-0 sm:block" aria-hidden><Mascot mood={shown.stats.failed || shown.stats.pendingApprovals ? "wow" : "happy"} lines={false} /></svg>
          <p className="display text-[22px] leading-snug sm:text-[26px]"><span className="hl">{shown.headline}</span></p>
        </Card>

        <div className="flex flex-col gap-4">
          {shown.sections.map((sec) => (
            <Card key={sec.id}>
              <CardHeader title={sec.title} />
              <ul className="divide-y divide-[var(--border)]">
                {sec.items.map((it, i) => (
                  <li key={i}>
                    {it.link ? (
                      <Link href={it.link} className="group flex items-start gap-3 px-1 py-3 text-sm hover:bg-[var(--surface-2)]">
                        <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", it.tone === "attention" ? "bg-[var(--accent)]" : it.tone === "good" ? "bg-[var(--success)]" : "bg-[var(--border-strong)]")} />
                        <span className="min-w-0 flex-1 whitespace-pre-wrap text-[var(--text)]">{it.text}</span>
                        <ArrowRight size={15} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-subtle)] transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    ) : <p className="px-1 py-3 text-sm text-[var(--text)]">{it.text}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>

        <p className="text-[13px] text-[var(--text-subtle)]">Reach and engagement numbers are on <Link className="underline" href={`/w/${workspaceId}/b/${brandId}/analytics`}>Analytics</Link>. This brief only states what your own data shows.</p>
      </>)}

      {rows.length > 1 && (
        <Card>
          <CardHeader title="Earlier briefs" />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Earlier briefs">
            {rows.map((r) => (
              <button key={r.id} type="button" aria-pressed={shown?.id === r.id} onClick={() => setPicked(r.brief_date)}
                className={cn("inline-flex h-9 items-center rounded-full bg-[var(--surface)] px-3 text-[13px] transition-[box-shadow]", shown?.id === r.id ? "font-medium shadow-[var(--panel-sm)]" : "shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)]")}>
                {new Date(`${r.brief_date}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}
              </button>
            ))}
          </div>
        </Card>
      )}

      {s && (
        <Card>
          <CardHeader title="Delivery" />
          <div className="flex flex-col gap-3 text-sm">
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--ink)]" checked={s.enabled} onChange={(e) => void saveSettings({ ...s, enabled: e.target.checked })} />
              <span>Build a brief every morning around 7:00 am and tell the owners and admins in the app.</span></label>
            <label className={cn("flex items-start gap-3", !s.enabled && "opacity-50")}><input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--ink)]" disabled={!s.enabled} checked={s.sendEmail} onChange={(e) => void saveSettings({ ...s, sendEmail: e.target.checked })} />
              <span>Also send it by email. Only works when email sending is set up on this installation.</span></label>
          </div>
        </Card>
      )}
    </div>
  );
}
