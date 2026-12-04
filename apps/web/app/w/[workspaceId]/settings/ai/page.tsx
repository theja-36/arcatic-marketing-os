"use client";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardHeader, PageHeader, Select, Skeleton } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { AiStatus } from "@/lib/ai";
import { Spot } from "@/components/art/Spots";
import { MugguLoader } from "@/components/art/Muggu";
import { confirmAction } from "@/components/shell/Confirm";
import { noteClass } from "../parts";

type Model = { id: string; structured: boolean; priceIn: number; priceOut: number };

const price = (m: Model) => (m.id.endsWith(":free") ? "free" : `$${m.priceIn} in / $${m.priceOut} out per million tokens`);
const SOURCE = { workspace: "your choice", installation: "server default", environment: "server setting" } as const;

export default function AiSettings() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const base = `/workspaces/${workspaceId}`;
  const status = useApi<AiStatus>(`${base}/ai`);
  const workspace = useApi<{ role: string }>(base);
  const canChange = ["owner", "admin"].includes(workspace.data?.role ?? "");
  const d = status.data;
  const models = useApi<{ data: Model[] }>(canChange && d?.routed ? `${base}/ai/models` : null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);

  const run = async (what: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await what();
      if (done) setMessage({ text: done });
      await status.reload();
    } catch (e) {
      setMessage({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  };

  // OpenRouter sends the person back here with a one-time code
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current) return;
    const q = new URLSearchParams(window.location.search);
    const code = q.get("code"), state = q.get("state");
    if (!code || !state) return;
    returned.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void run(() => api(`${base}/ai/openrouter/complete`, { method: "POST", body: JSON.stringify({ code, state }) }), "Your OpenRouter account is connected.");
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const connect = () => run(async () => {
    const r = await api<{ url: string }>(`${base}/ai/openrouter/connect`, { method: "POST", body: "{}" });
    window.location.assign(r.url);
  });
  const disconnect = async () => {
    const ok = await confirmAction({
      title: "Disconnect your OpenRouter account?", tone: "danger", confirm: "Yes, disconnect", cancel: "Keep it",
      body: "Drafting with AI stops until an account is connected again. The key itself stays at openrouter.ai until you delete it there.",
    });
    if (ok) void run(() => api(`${base}/ai/openrouter`, { method: "DELETE" }), "Disconnected. To revoke the key itself, delete it at openrouter.ai under Keys.");
  };

  return (
    <div>
      <PageHeader eyebrow="Settings" title="AI" art={d && !d.mode ? undefined : <Spot name="parrot" />} description="Which AI writes your drafts, whose account pays for it, and the limits that apply." />
      {status.error && <p role="alert" className={noteClass(true, "mb-5")}>{status.error}</p>}
      {message && <p role={message.bad ? "alert" : "status"} className={noteClass(message.bad, "mb-5")}>{message.text}</p>}

      {!d && !status.error && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="flex items-center gap-3 lg:col-span-7">
            <MugguLoader size={32} label="Checking the AI connection" />
            <p role="status" className="text-sm text-[var(--text-muted)]">Checking the AI connection…</p>
          </Card>
          <Card className="flex flex-col gap-3 lg:col-span-5"><div aria-hidden className="skeleton h-5 w-1/3" /><Skeleton className="h-4" /><div aria-hidden className="skeleton h-4 w-3/4" /></Card>
        </div>
      )}

      {d && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            {/* the connection: who writes and who pays */}
            <Card className={d.mode ? undefined : "overflow-hidden p-0"}>
              <div className={d.mode ? undefined : "grid sm:grid-cols-[minmax(0,1fr)_200px]"}>
                <div className={d.mode ? "flex flex-col gap-3" : "flex flex-col gap-3 p-5 sm:p-6"}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="font-display text-[20px] font-medium leading-tight">{d.mode ? `Connected via ${d.via}` : "AI not connected"}</h2>
                    <Badge tone={d.mode ? "success" : "warning"}>{d.mode ? "Connected" : "Off"}</Badge>
                  </div>
                  {!d.mode && <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">Drafting, rewriting, translation, strategy and website analysis stay off. Nothing is made up in the meantime. Writing by hand works.</p>}
                  {d.mode === "managed" && <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">Each job uses the credits shown on its button. If it fails or you cancel it, you aren&apos;t charged.</p>}
                  {d.mode === "byo" && (
                    <p className="text-[15px] leading-relaxed text-[var(--text-muted)]">
                      {d.connection?.label ? `${d.connection.label}. ` : ""}OpenRouter bills your account directly.{" "}
                      {d.feePercent ? `Arcatic charges a platform fee of ${d.feePercent}% of the credit price.` : "Arcatic charges no credits for these jobs."}
                    </p>
                  )}
                  {canChange && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {d.mode !== "byo" && <Button disabled={busy || !d.canConnect} onClick={connect}>Connect your OpenRouter account</Button>}
                      {d.mode === "byo" && <Button variant="danger" disabled={busy} onClick={() => void disconnect()}>Disconnect</Button>}
                    </div>
                  )}
                  {canChange && !d.canConnect && d.mode !== "byo" && <p className="text-[13px] text-[var(--text-muted)]">Connecting an account isn&apos;t available until the server has an encryption key and its web address set.</p>}
                  {!canChange && workspace.data && <p className="text-[13px] text-[var(--text-muted)]">Owners and admins can change this.</p>}
                </div>
                {!d.mode && <div aria-hidden className="hidden items-end justify-center bg-[var(--bg)] p-4 sm:flex"><Spot name="parrot" className="h-auto w-full max-w-[180px]" /></div>}
              </div>
            </Card>

            {d.routed && d.tasks.length > 0 && (
              <Card>
                <CardHeader title="Model for each kind of work" description="Compare models on your own kind of content before choosing; see the evaluation report in the project docs." />
                {models.error && <p role="alert" className={noteClass(true, "mb-4")}>{models.error}</p>}
                <ul className="flex flex-col divide-y divide-[var(--border)]">
                  {d.tasks.map((t) => (
                    <li key={t.task} className="grid gap-2 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] sm:items-center sm:gap-5">
                      <div className="min-w-0">
                        <label htmlFor={`model-${t.task}`} className="text-sm font-medium">{t.label}</label>
                        <p className="text-[13px] leading-snug text-[var(--text-muted)]">{t.covers}</p>
                      </div>
                      <div className="min-w-0">
                        {canChange ? (
                          <Select id={`model-${t.task}`} disabled={busy || !models.data}
                            value={t.source === "workspace" ? t.model! : ""}
                            onChange={(e) => run(() => api(`${base}/ai/routes`, { method: "PUT", body: JSON.stringify({ task: t.task, model: e.target.value || null }) }), "Saved.")}>
                            <option value="">{t.source === "workspace" ? "Use the server's choice" : t.model ? `Server's choice: ${t.model}` : "No model chosen"}</option>
                            {t.source === "workspace" && !models.data?.data.some((m) => m.id === t.model) && <option value={t.model!}>{t.model}</option>}
                            {models.data?.data.map((m) => <option key={m.id} value={m.id}>{m.id} ({price(m)}{m.structured ? "" : ", JSON not enforced"})</option>)}
                          </Select>
                        ) : <p id={`model-${t.task}`} className="break-all text-sm">{t.model ?? "No model chosen"}</p>}
                        {t.source && <p className="mt-1 text-[13px] text-[var(--text-subtle)]">Using {SOURCE[t.source]}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-muted)]">Search embeddings are set for the whole server, because changing them means indexing the library again.</p>
              </Card>
            )}
          </div>

          <div className="flex flex-col gap-5 lg:col-span-5">
            {d.limits && (
              <Card>
                <CardHeader title="Limits" />
                <ul className="flex flex-col gap-2.5 text-sm leading-relaxed">
                  <li className="rounded-[10px] bg-[var(--bg)] px-3 py-2.5">{d.usage ? `${d.usage.requestsToday} of ${d.limits.perDay} model requests used today (resets 00:00 UTC).` : `Up to ${d.limits.perDay} model requests a day.`} Free models: {d.limits.perMinute} a minute; extra requests wait their turn.</li>
                  <li className="rounded-[10px] bg-[var(--bg)] px-3 py-2.5">One request: up to {d.limits.maxInputTokens.toLocaleString()} tokens in and {d.limits.maxOutputTokens.toLocaleString()} out.</li>
                  <li className="rounded-[10px] bg-[var(--bg)] px-3 py-2.5">{d.limits.allowPaid
                    ? `Spending: at most $${d.limits.runSpendUsd} for one job and $${d.limits.dailySpendUsd} a day.${d.usage?.spendTodayUsd != null ? ` Spent today: $${d.usage.spendTodayUsd.toFixed(4)}.` : ""}`
                    : "Paid models are switched off: nothing can be charged."}</li>
                </ul>
              </Card>
            )}

            <Card>
              <CardHeader title="What is sent to the model" />
              <div className="flex flex-col gap-2.5 text-sm leading-relaxed">
                <p>Your brand details, matching passages from your Knowledge library and your instructions go to {d.routed ? "OpenRouter and the company that runs the chosen model" : "the AI service"}.</p>
                {d.limits && <p className="text-[var(--text-muted)]">{d.limits.dataCollection === "allow"
                  ? "This server allows companies that may keep prompts or train on them (many free models require it)."
                  : "Only companies that say they don't keep or train on prompts are used."}</p>}
                <p className="flex gap-2.5 rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_9%,var(--surface))] px-3.5 py-3 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--warning)_22%,transparent)]">
                  <ShieldAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--warning)]" />
                  <span><strong className="font-medium">Leave out personal information</strong> about customers or staff (names with contact details, health, payment or identity numbers) from briefs, instructions and uploaded documents.</span>
                </p>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
