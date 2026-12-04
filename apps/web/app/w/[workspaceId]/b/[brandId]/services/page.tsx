"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Check, ChevronRight, Clock, Paperclip, RotateCcw, Send } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Skeleton, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { Spot } from "@/components/art/Spots";
import { MediaPicker } from "@/components/media/MediaPicker";
import { stageTone } from "@/components/services/format";

type Field = { key: string; label: string; type: "text" | "textarea" | "select"; required: boolean; max?: number; options?: string[] };
type Offering = { key: string; name: string; description: string; category: string; credits: number; turnaround_hours: number; included_revisions: number; extra_revision_credits: number; deliverable_kind: string; needs_source_content: boolean; intake_fields: Field[] };
type Req = { id: string; title: string; offering_key: string; status: string; stage: string; due_at: string | null; credits: number | null; updated_at: string };
const turnaround = (h: number) => (h < 48 ? `${h} hours` : `${Math.round(h / 24)} days`);
const lbl = "flex flex-col gap-1.5 text-[13px] font-medium text-[var(--text)] [&_input]:font-normal [&_select]:font-normal [&_textarea]:font-normal";

function Services() {
  const { workspaceId, brandId } = useParams<{ workspaceId: string; brandId: string }>();
  const router = useRouter();
  const pre = useSearchParams();
  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const offerings = useApi<{ data: Offering[] }>(`/workspaces/${workspaceId}/services/offerings`);
  const list = useApi<{ data: Req[] }>(`${base}/services`);
  const content = useApi<{ data: Array<{ id: string; title: string | null; type: string }> }>(`${base}/content?limit=50`);
  const [pick, setPick] = useState<string | null>(pre.get("offering"));
  const [title, setTitle] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [source, setSource] = useState(pre.get("content") ?? "");
  const [refs, setRefs] = useState<Array<{ id: string; title: string | null }>>([]);
  const [picker, setPicker] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  const o = offerings.data?.data.find((x) => x.key === pick);
  const requests = list.data?.data ?? [];

  async function create(submit: boolean) {
    if (!o) return;
    setBusy(true); setMsg(undefined); setErrors({});
    try {
      const r = await api<{ id: string }>(`${base}/services`, { method: "POST", body: JSON.stringify({ offeringKey: o.key, title: title || o.name, intake: values, sourceContentItemId: source || null, referenceAssetIds: refs.map((x) => x.id) }) });
      if (submit) await api(`${base}/services/${r.id}/submit`, { method: "POST", body: "{}" });
      router.push(`/w/${workspaceId}/b/${brandId}/services/${r.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.details && typeof e.details === "object") setErrors(e.details as Record<string, string>);
      setMsg({ err: true, text: e instanceof ApiError && e.code === "insufficient_credits" ? "Not enough credits for this service." : (e as Error).message });
    } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader eyebrow="Done for you" title="Services" art={<Spot name="tiffin" />}
        description="Hand work to Arcatic's service team when it needs a human touch. You see the price before you submit; credits are held and only charged when you approve the delivery. Cancel any time before work starts." />

      <div className="flex flex-col gap-5">
        <section aria-label="Services you can request">
          {offerings.loading && !offerings.data ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <Card key={i} className="space-y-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-12" /><Skeleton className="h-4 w-1/2" /></Card>)}</div>
          ) : offerings.data && offerings.data.data.length === 0 ? (
            <p className="rounded-[14px] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text-muted)] shadow-[inset_0_0_0_1px_var(--border)]">No services are offered in this workspace yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {offerings.data?.data.map((x, i) => {
                const on = pick === x.key;
                return (
                  <button key={x.key} type="button" aria-pressed={on} onClick={() => { setPick(x.key); setValues({}); setErrors({}); }}
                    className={cn("group flex h-full flex-col gap-2 rounded-[16px] bg-[var(--surface)] p-5 text-left transition-[box-shadow,transform] duration-200 ease-[var(--ease)] hover:-translate-y-0.5",
                      on ? "shadow-[inset_0_0_0_2px_var(--accent),var(--shadow-2)]" : "shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)] hover:shadow-[inset_0_0_0_1px_var(--border-strong),var(--shadow-2)]", i < 6 && "rise")}
                    style={{ "--i": i } as React.CSSProperties}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-display text-[17px] font-medium leading-snug">{x.name}</span>
                      {on ? <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)]"><Check size={14} /></span> : <Badge>{x.category}</Badge>}
                    </span>
                    <span className="text-sm leading-relaxed text-[var(--text-muted)]">{x.description}</span>
                    <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-muted)]">
                      <span className="tabular font-display text-[17px] font-medium text-[var(--text)]">{x.credits} <span className="font-sans text-[13px] font-normal text-[var(--text-muted)]">credits</span></span>
                      <span className="inline-flex items-center gap-1"><Clock size={13} aria-hidden />about {turnaround(x.turnaround_hours)}</span>
                      <span className="inline-flex items-center gap-1"><RotateCcw size={13} aria-hidden />{x.included_revisions} revision{x.included_revisions === 1 ? "" : "s"} included</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {o && (
            <Card className="pop self-start lg:col-span-7">
              <CardHeader title={o.name} description={`${o.credits} credits held on submit · about ${turnaround(o.turnaround_hours)} · ${o.included_revisions} revision${o.included_revisions === 1 ? "" : "s"} included`} />
              <div className="flex flex-col gap-3.5 text-sm">
                <label className={lbl}>Title<Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={o.name} maxLength={200} /></label>
                {o.needs_source_content && (
                  <label className={lbl}>Draft to finish
                    <select className="field h-10" value={source} onChange={(e) => setSource(e.target.value)}>
                      <option value="">Choose a draft…</option>
                      {content.data?.data.map((c) => <option key={c.id} value={c.id}>{c.title ?? "Untitled"} · {c.type.replace(/_/g, " ")}</option>)}
                    </select>
                  </label>
                )}
                {o.intake_fields.map((f) => (
                  <label key={f.key} className={lbl}>
                    <span>{f.label}{f.required && <span className="text-[var(--danger)]"> *</span>}</span>
                    {f.type === "textarea" ? <textarea className="field min-h-24 py-2.5 leading-relaxed" maxLength={f.max} value={values[f.key] ?? ""} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
                      : f.type === "select" ? <select className="field h-10" value={values[f.key] ?? ""} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}><option value="">Choose…</option>{f.options?.map((x) => <option key={x}>{x}</option>)}</select>
                      : <Input maxLength={f.max} value={values[f.key] ?? ""} aria-invalid={errors[f.key] ? true : undefined} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />}
                    {errors[f.key] && <span className="text-[13px] font-normal text-[var(--danger)]">{errors[f.key]}</span>}
                  </label>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={() => setPicker(true)}><Paperclip size={16} aria-hidden />Attach reference files</Button>
                  {refs.map((r) => <Badge key={r.id}>{r.title ?? "file"}</Badge>)}
                </div>
                <p className="rounded-[12px] bg-[var(--bg)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--text-muted)]">The team sees this form, your Brand Kit essentials and the files you attach — not the rest of your workspace.</p>
                <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
                  <Button disabled={busy} onClick={() => void create(true)}><Send size={16} aria-hidden />Submit · {o.credits} credits held</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => void create(false)}>Save as draft</Button>
                </div>
                {msg && <p className={cn("rounded-[10px] px-3 py-2 text-sm", msg.err ? "bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))] text-[var(--danger)]" : "bg-[color-mix(in_srgb,var(--success)_10%,var(--surface))] text-[var(--success)]")} role="status">{msg.text}</p>}
              </div>
            </Card>
          )}

          <Card className={cn("self-start", o ? "lg:col-span-5" : "lg:col-span-12")}>
            <CardHeader title="Requests" description={requests.length ? "Open one to follow its progress and talk to the team" : undefined} />
            {list.loading && !list.data ? <div className="space-y-2" aria-busy="true"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
              : requests.length === 0 ? <EmptyState compact art={<Spot name="tiffin" />} title="No requests yet" body={(offerings.data?.data.length ?? 0) > 0 ? "Pick a service above to send your first request." : "Requests you send to the service team show up here."} /> : (
              <ul className="flex flex-col gap-1.5">
                {requests.map((r, i) => (
                  <li key={r.id} className={i < 6 ? "rise" : undefined} style={{ "--i": i } as React.CSSProperties}>
                    <Link href={`/w/${workspaceId}/b/${brandId}/services/${r.id}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[12px] bg-[var(--bg)] p-3 pr-4 text-sm transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)]">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium group-hover:underline">{r.title}</span>
                        <span className="block truncate text-xs text-[var(--text-subtle)]">
                          {offerings.data?.data.find((x) => x.key === r.offering_key)?.name ?? r.offering_key} · updated {new Date(r.updated_at).toLocaleString()}
                          {r.due_at && !["approved", "cancelled", "delivered", "draft"].includes(r.status) && <> · due {new Date(r.due_at).toLocaleDateString()}</>}
                        </span>
                      </span>
                      <Badge tone={stageTone(r.status)}>{r.stage}</Badge>
                      <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--text-subtle)] transition-transform duration-[var(--dur)] group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      {picker && <MediaPicker workspaceId={workspaceId} kinds={["image", "video", "audio"]} multiple title="Reference files" onClose={() => setPicker(false)} onPick={(a) => { setRefs(a.map((x) => ({ id: x.id, title: x.title }))); setPicker(false); }} />}
    </div>
  );
}

export default function ServicesPage() {
  return <Suspense><Services /></Suspense>;
}
