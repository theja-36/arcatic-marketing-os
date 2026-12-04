"use client";
import { useEffect, useState } from "react";
import { CircleCheck, CircleAlert, Upload } from "lucide-react";
import { channelName } from "@arcatic/core";
import { Button, Card, CardHeader, Input, Select, Textarea, cn } from "@arcatic/ui";
import { api, ApiError } from "@/lib/api";
import { uploadFile } from "@/lib/upload";
import { UPLOAD_MAX_MB } from "@/lib/upload-limit";
import { DriveImport } from "./DriveImport";
import { TYPE_ICON } from "./SourceList";

const MODES = [
  { id: "url", label: "Web page" },
  { id: "crawl", label: "Whole website" },
  { id: "file", label: "Document" },
  { id: "media", label: "Video / audio" },
  { id: "text", label: "Note" },
  { id: "social_reference", label: "Social post" },
  { id: "drive", label: "Google Drive" },
] as const;
type Mode = (typeof MODES)[number]["id"];

/** One line under the tabs saying what each kind of source is good for. */
const ABOUT: Record<Mode, string> = {
  url: "One page, read as it is today. Good for a menu, a price list or an FAQ.",
  crawl: "Follows links from the address you give and reads each page it finds.",
  file: "A document you have on this device.",
  media: "A recording is transcribed, so what was said can be searched.",
  text: "Anything you'd tell a new copywriter: policies, details, stories.",
  social_reference: "One of your own posts, so new writing keeps the same feel.",
  drive: "Files from your Google Drive, chosen one by one.",
};

type Account = { id: string; display_name: string; channel: string; transport: string; status: string; enabled: boolean };

const DOC_ACCEPT = ".pdf,.docx,.pptx,.xlsx,.html,.htm,.txt,.md,.csv";
const MEDIA_ACCEPT = "audio/*,video/*";
const INLINE = "flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]";

export function AddSource({ workspaceId, brandId, onAdded }: { workspaceId: string; brandId: string; onAdded: () => void }) {
  const [mode, setMode] = useState<Mode>("url");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [limit, setLimit] = useState(25);
  const [refreshDays, setRefreshDays] = useState<number | "">("");
  const [language, setLanguage] = useState("auto");
  const [maxMinutes, setMaxMinutes] = useState(60);
  const [platform, setPlatform] = useState("instagram");
  const [visibility, setVisibility] = useState<"brand" | "private">("brand");
  const [tags, setTags] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [days, setDays] = useState(90);
  const importing = mode === "social_reference" && !!accountId;

  useEffect(() => {
    if (mode !== "social_reference") return;
    api<{ data: Account[] }>(`/workspaces/${workspaceId}/connected-accounts?brandId=${brandId}`)
      .then((r) => setAccounts(r.data.filter((a) => a.transport === "postiz" && a.enabled && a.status !== "disconnected")))
      .catch(() => setAccounts([]));   // people who can't see accounts can still paste
  }, [mode, workspaceId, brandId]);

  const base = `/workspaces/${workspaceId}/brands/${brandId}`;
  const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(undefined);
    try {
      let payload: Record<string, unknown> = { type: mode, tags: tagList, visibility, ...(title && { title }) };
      if (mode === "url" || mode === "crawl") payload = { ...payload, url, ...(refreshDays && { refreshDays }), ...(mode === "crawl" && { limit }) };
      if (mode === "text") payload = { ...payload, title: title || "Note", body: text };
      if (importing) payload = { ...payload, type: "social_account", accountId, days, ...(refreshDays && { refreshDays }) };
      else if (mode === "social_reference") payload = { ...payload, platform, body: text, ...(url && { url }) };
      if (mode === "file" || mode === "media") {
        if (!file) throw new Error("Choose a file first.");
        setBusy("Uploading…");
        const asset = await uploadFile(workspaceId, file, brandId);
        payload = { ...payload, mediaAssetId: asset.id, ...(mode === "media" && { language, maxMinutes }) };
      }
      setBusy("Starting…");
      const r = await api<{ credits: { estimate: number; reserved: number } | null }>(`${base}/sources`, { method: "POST", idempotencyKey: crypto.randomUUID(), body: JSON.stringify(payload) });
      setMsg({ text: `Added. ${r.credits ? `About ${r.credits.estimate} credits (up to ${r.credits.reserved} held until it finishes).` : ""}` });
      setUrl(""); setTitle(""); setText(""); setFile(null); setTags("");
      onAdded();
    } catch (err) {
      setMsg({ err: true, text: err instanceof ApiError && err.code === "insufficient_credits" ? "Not enough credits for this source." : (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  return (
    <Card className="rise">
      <CardHeader title="Add knowledge" description="Choose what kind of source it is. Everything added here is read, split into passages and kept with a link back to where it came from." />
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Kind of source">
        {MODES.map((m) => {
          const on = mode === m.id;
          return (
            <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => { setMode(m.id); setMsg(undefined); }}
              className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-[var(--dur)] [&_svg]:size-[15px]",
                on ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--accent)_45%,transparent)]" : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]")}>
              <span aria-hidden className="inline-flex">{TYPE_ICON[m.id]}</span>{m.label}
            </button>
          );
        })}
      </div>
      <p className="mb-5 text-[13px] text-[var(--text-subtle)]">{ABOUT[mode]}</p>

      {mode === "drive" ? (
        <DriveImport workspaceId={workspaceId} brandId={brandId} onDone={onAdded} />
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {mode === "social_reference" && accounts.length > 0 && (
            <label className={cn(INLINE, "sm:col-span-2")}>From
              <select className="field h-10 min-w-0 flex-1 sm:flex-none" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">a post I paste</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>past posts of {a.display_name} · {channelName(a.channel)}</option>)}
              </select>
            </label>
          )}
          {importing && (
            <label className={INLINE}>Posts from the last
              <select className="field field-sm" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {[30, 90, 180, 365].map((n) => <option key={n} value={n}>{n} days</option>)}
              </select>
            </label>
          )}
          {(mode === "url" || mode === "crawl" || (mode === "social_reference" && !importing)) && (
            <Input className="sm:col-span-2" type="url" required={mode !== "social_reference"} placeholder={mode === "social_reference" ? "Link to the post (optional)" : "https://"} value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL" />
          )}
          {mode === "crawl" && (
            <label className={INLINE}>Up to
              <select className="field field-sm" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                {[10, 25, 50, 100, 200].map((n) => <option key={n}>{n}</option>)}
              </select> pages · <span className="tabular">{(limit * 0.1).toFixed(1)}</span> credits max
            </label>
          )}
          {(mode === "url" || mode === "crawl" || importing) && (
            <label className={INLINE}>Re-check every
              <select className="field field-sm" value={refreshDays} onChange={(e) => setRefreshDays(e.target.value ? Number(e.target.value) : "")}>
                <option value="">never</option><option value={7}>week</option><option value={30}>month</option><option value={90}>quarter</option>
              </select>
            </label>
          )}
          {(mode === "file" || mode === "media") && (
            <label className="flex cursor-pointer flex-col gap-3 rounded-[14px] border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-5 text-sm transition-colors duration-[var(--dur)] hover:border-[var(--accent)] sm:col-span-2">
              <span className="flex items-center gap-3">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[var(--surface)] text-[var(--accent-ink)] shadow-[inset_0_0_0_1px_var(--border)]"><Upload size={18} /></span>
                <span className="font-medium text-[var(--text)]">{mode === "file" ? `PDF, Word, PowerPoint, Excel, HTML, text, Markdown or CSV (up to ${Math.min(50, UPLOAD_MAX_MB)} MB)` : `Video or audio (up to ${UPLOAD_MAX_MB} MB)`}</span>
              </span>
              <input type="file" accept={mode === "file" ? DOC_ACCEPT : MEDIA_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="min-w-0 text-[13px] text-[var(--text-muted)] file:mr-3 file:h-9 file:cursor-pointer file:rounded-[8px] file:border-0 file:bg-[var(--surface)] file:px-3.5 file:text-[13px] file:font-medium file:text-[var(--text)] file:shadow-[inset_0_0_0_1px_var(--border-strong)]" />
            </label>
          )}
          {mode === "media" && (<>
            <label className={INLINE}>Spoken language
              <select className="field field-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="auto">Detect</option><option value="te">Telugu</option><option value="en">English</option><option value="hi">Hindi</option><option value="ta">Tamil</option><option value="kn">Kannada</option>
              </select>
            </label>
            <label className={INLINE}>Transcribe up to
              <select className="field field-sm" value={maxMinutes} onChange={(e) => setMaxMinutes(Number(e.target.value))}>
                {[15, 30, 60, 120].map((n) => <option key={n} value={n}>{n} min</option>)}
              </select> · 0.5 credits/min
            </label>
          </>)}
          {mode === "social_reference" && !importing && (
            <Select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform">
              {["instagram", "facebook", "linkedin", "x", "youtube", "tiktok", "threads", "other"].map((p) => <option key={p}>{p}</option>)}
            </Select>
          )}
          {(mode === "text" || (mode === "social_reference" && !importing)) && (
            <Textarea required className="min-h-32 sm:col-span-2" placeholder={mode === "text" ? "Paste or write anything your marketing should know: FAQs, policies, product details…" : "Paste the text of one of your own posts"} value={text} onChange={(e) => setText(e.target.value)} aria-label="Text" />
          )}
          <Input placeholder={mode === "text" ? "Title" : "Title (optional)"} value={title} required={mode === "text"} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
          <Input placeholder="Tags, comma separated" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tags" />

          {mode === "social_reference" && (
            <p className="text-[13px] text-[var(--text-subtle)] sm:col-span-2">
              {importing ? "Imports posts sent through the publishing service. Posts published elsewhere aren't listed there: paste those."
                : accounts.length ? "Only add posts from your own accounts."
                : "Only add posts from your own accounts. To import past posts instead, connect an account under Settings → Channels."}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 border-t border-[var(--border)] pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex min-h-10 items-center gap-2.5 text-sm text-[var(--text-muted)]">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={visibility === "private"} onChange={(e) => setVisibility(e.target.checked ? "private" : "brand")} />
              Private (only me and admins)
            </label>
            <Button type="submit" disabled={!!busy}>{busy || "Add to knowledge"}</Button>
          </div>
          {msg && (
            <p role="status" className={cn("flex items-start gap-2 text-sm sm:col-span-2", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")}>
              {msg.err ? <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" /> : <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0" />}{msg.text}
            </p>
          )}
        </form>
      )}
    </Card>
  );
}
