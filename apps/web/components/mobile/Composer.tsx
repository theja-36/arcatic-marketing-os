"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CONTENT_TYPE_DEFS, LANGUAGES, validateDoc, type ContentDoc } from "@arcatic/core";
import { Button, Card, Skeleton, buttonClass, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import type { MediaAsset } from "@/lib/media";
import { Attachments } from "@/components/content/Attachments";
import { PublishPanel } from "@/components/publish/PublishPanel";
import type { AttachedFile } from "@/components/content/types";
import { channelLabel } from "@/lib/channels";

type Options = { canCreate: boolean; brands: Array<{ id: string; name: string; languages: string[] }> };
type Saved = { id: string; version: number; text: string; media: string; passed: boolean; issues: string[]; sent: boolean };

const CHANNELS = CONTENT_TYPE_DEFS.social_post.channels as readonly string[];
const select = "field h-11 text-base";   // 16px text stops phones zooming into a focused field
const label = "flex flex-col gap-1.5 text-[13px] font-medium";
const calm = "rounded-[12px] bg-[var(--surface-2)] px-4 py-3 text-sm text-[var(--text-muted)]";
const docOf = (text: string): ContentDoc => ({ format: 1, blocks: [{ id: "b1", kind: "body", text, origin: "human" }] });

/** Writing a post by hand on a phone: words, pictures, then approval and scheduling. No AI. */
export function Composer({ ws }: { ws: string }) {
  const { data } = useApi<Options>(`/workspaces/${ws}/quick-create/options`);
  const role = useApi<{ role: string }>(`/workspaces/${ws}`).data?.role ?? "";
  const [brand, setBrand] = useState("");
  const [channel, setChannel] = useState("instagram");
  const [language, setLanguage] = useState("en");
  const [text, setText] = useState("");
  const [media, setMedia] = useState<string[]>([]);
  const [files, setFiles] = useState<Record<string, AttachedFile>>({});
  const [draftId, setDraftId] = useState<string>();   // kept if saving the words fails, so a retry never makes a second draft
  const [saved, setSaved] = useState<Saved>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const chosen = data?.brands.find((b) => b.id === brand) ?? data?.brands[0];
  const brandId = chosen?.id ?? "";
  useEffect(() => { setLanguage(chosen?.languages[0] ?? "en"); }, [brandId]);  // eslint-disable-line react-hooks/exhaustive-deps

  // switching tabs or losing the page must not lose typed words; kept on this phone only until saved
  const key = `arcatic:compose:${ws}`;
  useEffect(() => { try { setText(localStorage.getItem(key) ?? ""); } catch { /* private mode */ } }, [key]);
  const type = (value: string) => { setText(value); try { localStorage.setItem(key, value); } catch { /* private mode */ } };

  // the server checks again with the brand's own rules when saved; this is the platform's limit while typing
  const live = useMemo(() => validateDoc("social_post", docOf(text), channel), [text, channel]);
  const dirty = !saved || saved.text !== text || saved.media !== media.join();
  const empty = !text.trim() && !media.length;
  const here = `/w/${ws}/b/${brandId}`;
  const base = `/workspaces/${ws}/brands/${brandId}`;

  if (!data) return <div className="flex flex-col gap-3" aria-busy="true"><Skeleton className="h-11" /><Skeleton className="h-40" /><Skeleton className="h-12" /></div>;
  if (!data.canCreate) return <p className={calm}>Your role can&apos;t create content.</p>;
  if (!chosen) return <div className={cn(calm, "flex flex-col items-start gap-2")}><p>Add a brand in the full app first.</p><Link href={`/w/${ws}/brands`} className={buttonClass("secondary")}>Open brands</Link></div>;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setErr("");
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const save = () => run(async () => {
    let id = draftId;
    if (!id) {
      const title = text.trim().split("\n")[0]!.slice(0, 80) || "Post";
      id = (await api<{ id: string }>(`${base}/content/draft`, { method: "POST", body: JSON.stringify({ type: "social_post", channel, language, title }) })).id;
      setDraftId(id);
    }
    const baseVersion = saved?.version ?? 1;
    const r = await api<{ version: { version: number }; validation: { passed: boolean; issues: Array<{ message: string }> } }>(`${base}/content/${id}/versions`, {
      method: "POST", body: JSON.stringify({ baseVersion, doc: docOf(text), mediaAssetIds: media }),
    });
    setSaved({ id, version: r.version.version, text, media: media.join(), passed: r.validation.passed, issues: r.validation.issues.map((i) => i.message), sent: false });
    try { localStorage.removeItem(key); } catch { /* private mode */ }
  });
  const submit = () => run(async () => {
    await api(`${base}/content/${saved!.id}/submit`, { method: "POST", body: "{}" });
    setSaved((s) => s && { ...s, sent: true });
  });
  function startOver() {
    setText(""); setMedia([]); setFiles({}); setDraftId(undefined); setSaved(undefined); setErr("");
    try { localStorage.removeItem(key); } catch { /* private mode */ }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <label className={cn(label, "col-span-2")}>Brand
          <select className={select} value={brandId} disabled={!!draftId || media.length > 0} onChange={(e) => setBrand(e.target.value)}>{data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        </label>
        <label className={label}>Channel
          <select className={select} value={channel} disabled={!!draftId} onChange={(e) => setChannel(e.target.value)}>{CHANNELS.map((c) => <option key={c} value={c}>{channelLabel(c)}</option>)}</select>
        </label>
        <label className={label}>Language
          <select className={select} value={language} disabled={!!draftId} onChange={(e) => setLanguage(e.target.value)}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      <label className={label}>Post
        <textarea className="field min-h-44 py-3 text-base font-normal" value={text} maxLength={20000} onChange={(e) => type(e.target.value)} placeholder="Write your post. Hashtags can go at the end." />
        <span className={cn("tabular self-end text-[13px] font-normal", live.stats.limit && live.stats.length > live.stats.limit ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}>{live.stats.length}{live.stats.limit ? ` / ${live.stats.limit}` : ""} characters</span>
      </label>
      {text.trim() && live.issues.filter((i) => i.code !== "empty").map((i) => <p key={i.message} className={cn("text-[13px]", i.severity === "error" ? "text-[var(--danger)]" : "text-[var(--warning)]")}>{i.message}</p>)}

      <Attachments key={brandId} workspaceId={ws} brandId={brandId} channel={channel} ids={media} files={files} readOnly={false} afterDesign={false}
        onChange={(ids, added) => { if (added) setFiles((f) => ({ ...f, ...Object.fromEntries(added.map((a) => [a.id, a])) })); setMedia(ids); }}
        onUploaded={(a: MediaAsset) => { setFiles((f) => ({ ...f, [a.id]: a })); setMedia((list) => (list.includes(a.id) ? list : [...list, a.id])); }} />

      <Button size="lg" className="w-full" disabled={busy || empty || !dirty} onClick={() => void save()}>{busy ? "Working…" : saved && !dirty ? "Saved" : saved ? "Save changes" : "Save draft"}</Button>
      {err && <p className="rounded-[12px] bg-[color-mix(in_srgb,var(--danger)_8%,var(--surface))] px-3.5 py-2.5 text-sm text-[var(--danger)]" role="alert">{err}</p>}

      {saved && (
        <Card className="pop flex flex-col gap-3 p-4">
          <p className={cn("text-sm font-medium", !dirty && "text-[var(--success)]")} role="status">{dirty ? "You have changes that aren't saved yet." : saved.sent ? "Sent for approval." : "Draft saved."}</p>
          {!dirty && !saved.passed && saved.issues.map((m) => <p key={m} className="text-[13px] text-[var(--danger)]">{m}</p>)}
          <Button variant="secondary" size="lg" className="w-full" disabled={busy || dirty || saved.sent || !saved.passed} onClick={() => void submit()}>Send for approval</Button>
          <div className="flex justify-between gap-2 text-sm">
            <Link className="inline-flex min-h-11 items-center font-medium text-[var(--accent-ink)]" href={`${here}/content/${saved.id}`}>Open the full draft</Link>
            <button type="button" className="min-h-11 rounded-[10px] px-2 font-medium text-[var(--accent-ink)] hover:bg-[var(--surface-2)]" onClick={startOver}>New post</button>
          </div>
        </Card>
      )}
      {/* publishing sends the saved words, so it is offered only when nothing is unsaved */}
      {saved && !dirty && <PublishPanel key={`${saved.id}:${saved.version}:${saved.sent}`} workspaceId={ws} brandId={brandId} contentId={saved.id} contentType="social_post" title={text.slice(0, 100)} canPublish={["owner", "admin", "editor"].includes(role)} />}
    </div>
  );
}
