"use client";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { AiStatus } from "@/lib/ai";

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
  const [confirming, setConfirming] = useState(false);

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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">AI</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Which AI writes your drafts, whose account pays for it, and the limits that apply.</p>
      </div>
      {status.error && <p role="alert" className="text-sm text-[var(--danger)]">{status.error}</p>}
      {!d && !status.error && <p role="status" className="text-sm text-[var(--text-muted)]">Checking the AI connection…</p>}
      {message && <p role={message.bad ? "alert" : "status"} className={`text-sm ${message.bad ? "text-[var(--danger)]" : ""}`}>{message.text}</p>}

      {d && (
        <Card className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{d.mode ? `Connected via ${d.via}` : "AI not connected"}</p>
            <Badge tone={d.mode ? "success" : "danger"}>{d.mode ? "Connected" : "Off"}</Badge>
          </div>
          {!d.mode && <p className="text-sm text-[var(--text-muted)]">Drafting, rewriting, translation, strategy and website analysis stay off. Nothing is made up in the meantime. Writing by hand works.</p>}
          {d.mode === "managed" && <p className="text-sm text-[var(--text-muted)]">Each job uses the credits shown on its button. If it fails or you cancel it, you aren&apos;t charged.</p>}
          {d.mode === "byo" && (
            <p className="text-sm text-[var(--text-muted)]">
              {d.connection?.label ? `${d.connection.label}. ` : ""}OpenRouter bills your account directly.{" "}
              {d.feePercent ? `Arcatic charges a platform fee of ${d.feePercent}% of the credit price.` : "Arcatic charges no credits for these jobs."}
            </p>
          )}
          {canChange && (
            <div className="flex flex-wrap items-center gap-2">
              {d.mode !== "byo" && <Button disabled={busy || !d.canConnect} onClick={connect}>Connect your OpenRouter account</Button>}
              {d.mode === "byo" && !confirming && <Button variant="secondary" disabled={busy} onClick={() => setConfirming(true)}>Disconnect</Button>}
              {d.mode === "byo" && confirming && (
                <>
                  <Button disabled={busy} onClick={() => { setConfirming(false); void run(() => api(`${base}/ai/openrouter`, { method: "DELETE" }), "Disconnected. To revoke the key itself, delete it at openrouter.ai under Keys."); }}>Yes, disconnect</Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button>
                </>
              )}
            </div>
          )}
          {canChange && !d.canConnect && d.mode !== "byo" && <p className="text-xs text-[var(--text-muted)]">Connecting an account isn&apos;t available until the server has an encryption key and its web address set.</p>}
          {!canChange && workspace.data && <p className="text-xs text-[var(--text-muted)]">Owners and admins can change this.</p>}
        </Card>
      )}

      {d?.routed && d.tasks.length > 0 && (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-medium">Model for each kind of work</h2>
            <p className="text-sm text-[var(--text-muted)]">Compare models on your own kind of content before choosing; see the evaluation report in the project docs.</p>
          </div>
          {models.error && <p className="text-sm text-[var(--danger)]">{models.error}</p>}
          {d.tasks.map((t) => (
            <div key={t.task} className="grid gap-1 sm:grid-cols-[220px_1fr] sm:items-center">
              <div>
                <label htmlFor={`model-${t.task}`} className="text-sm font-medium">{t.label}</label>
                <p className="text-xs text-[var(--text-muted)]">{t.covers}</p>
              </div>
              <div>
                {canChange ? (
                  <select id={`model-${t.task}`} className="h-9 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm" disabled={busy || !models.data}
                    value={t.source === "workspace" ? t.model! : ""}
                    onChange={(e) => run(() => api(`${base}/ai/routes`, { method: "PUT", body: JSON.stringify({ task: t.task, model: e.target.value || null }) }), "Saved.")}>
                    <option value="">{t.source === "workspace" ? "Use the server's choice" : t.model ? `Server's choice: ${t.model}` : "No model chosen"}</option>
                    {t.source === "workspace" && !models.data?.data.some((m) => m.id === t.model) && <option value={t.model!}>{t.model}</option>}
                    {models.data?.data.map((m) => <option key={m.id} value={m.id}>{m.id} ({price(m)}{m.structured ? "" : ", JSON not enforced"})</option>)}
                  </select>
                ) : <p className="text-sm">{t.model ?? "No model chosen"}</p>}
                {t.source && <p className="mt-0.5 text-xs text-[var(--text-subtle)]">Using {SOURCE[t.source]}</p>}
              </div>
            </div>
          ))}
          <p className="text-xs text-[var(--text-muted)]">Search embeddings are set for the whole server, because changing them means indexing the library again.</p>
        </Card>
      )}

      {d?.limits && (
        <Card className="flex flex-col gap-1 text-sm">
          <h2 className="font-medium">Limits</h2>
          <p>{d.usage ? `${d.usage.requestsToday} of ${d.limits.perDay} model requests used today (resets 00:00 UTC).` : `Up to ${d.limits.perDay} model requests a day.`} Free models: {d.limits.perMinute} a minute; extra requests wait their turn.</p>
          <p>One request: up to {d.limits.maxInputTokens.toLocaleString()} tokens in and {d.limits.maxOutputTokens.toLocaleString()} out.</p>
          <p>{d.limits.allowPaid
            ? `Spending: at most $${d.limits.runSpendUsd} for one job and $${d.limits.dailySpendUsd} a day.${d.usage?.spendTodayUsd != null ? ` Spent today: $${d.usage.spendTodayUsd.toFixed(4)}.` : ""}`
            : "Paid models are switched off: nothing can be charged."}</p>
        </Card>
      )}

      {d && <Card className="flex flex-col gap-1 text-sm">
        <h2 className="font-medium">What is sent to the model</h2>
        <p>Your brand details, matching passages from your Knowledge library and your instructions go to {d?.routed ? "OpenRouter and the company that runs the chosen model" : "the AI service"}.</p>
        {d?.limits && <p>{d.limits.dataCollection === "allow"
          ? "This server allows companies that may keep prompts or train on them (many free models require it)."
          : "Only companies that say they don't keep or train on prompts are used."}</p>}
        <p><strong>Leave out personal information</strong> about customers or staff (names with contact details, health, payment or identity numbers) from briefs, instructions and uploaded documents.</p>
      </Card>}
    </div>
  );
}
