"use client";
import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, TriangleAlert } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, cn } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { celebrate } from "@/components/art/Celebrate";

type Page = { slug: string; path: string; version: number; live: boolean; publishedAt: string; ctaUrl: string | null; indexable: boolean };

/** An approved landing-page draft as a web page anyone can open. The page keeps the words it was published with. */
export function LandingPageCard({ workspaceId, brandId, contentId, status, version, hasButton, dirty, canPublish }: {
  workspaceId: string; brandId: string; contentId: string; status: string; version: number; hasButton: boolean; dirty: boolean; canPublish: boolean;
}) {
  const path = `/workspaces/${workspaceId}/brands/${brandId}/content/${contentId}/page`;
  const { data, error, reload } = useApi<{ page: Page | null }>(path);
  const page = data?.page;
  const [ctaUrl, setCtaUrl] = useState("");
  const [indexable, setIndexable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ err?: boolean; text: string }>();
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (page) { setCtaUrl(page.ctaUrl ?? ""); setIndexable(page.indexable); } }, [page?.publishedAt]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Card><p className="rounded-[10px] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-sm text-[var(--danger)]" role="alert">{error}</p></Card>;
  if (!data) return null;
  const url = page ? `${process.env.NEXT_PUBLIC_API_URL}${page.path}` : "";
  const approved = status === "approved" && !dirty;
  const behind = !!page?.live && (page.version !== version || dirty);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(undefined);
    try {
      await fn();
      await reload();
      setMsg({ text: ok });
    } catch (e) {
      setMsg({ err: true, text: (e as Error).message });
    } finally { setBusy(false); }
  }
  const publish = () => run(async () => { const first = !page?.live; await api(path, { method: "PUT", body: JSON.stringify({ ctaUrl: hasButton ? ctaUrl : null, indexable }) }); if (first) celebrate(); }, page?.live ? "The page is updated. Visitors may see the old one for a minute." : "The page is live.");
  const takeDown = () => run(() => api(path, { method: "DELETE" }), "Taken down. A visitor's browser may keep showing it for a minute.");

  return (
    <Card className="flex flex-col gap-4 text-sm">
      <CardHeader className="mb-0" title="Web page" description="An approved landing page, open to anyone with the address"
        action={<Badge tone={page?.live ? "success" : page ? "warning" : "neutral"}>{page?.live ? "live" : page ? "taken down" : "not published"}</Badge>} />
      {page?.live && (
        <div className="flex flex-col gap-2.5 rounded-[12px] bg-[var(--bg)] p-3.5">
          <a className="inline-flex items-start gap-1.5 break-all font-medium text-[var(--accent-ink)] hover:underline" href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden className="mt-[3px] shrink-0" />{url}</a>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => setMsg({ err: true, text: "Couldn't copy. Select the address instead." }))}>{copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{copied ? "Copied" : "Copy address"}</Button>
            <span className="text-[13px] text-[var(--text-subtle)]">Shows version {page.version}</span>
          </div>
        </div>
      )}
      {behind && <p className="flex items-start gap-2 rounded-[10px] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] px-3 py-2 text-[13px] text-[var(--warning)]"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />Your newer changes aren&apos;t on the page. Approve them, then update it.</p>}
      {canPublish && (
        <>
          {hasButton && (
            <label className="flex flex-col gap-1.5 text-[13px] font-medium">Where the button goes
              <Input value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="https://… , mailto: or tel:" inputMode="url" autoCapitalize="none" maxLength={500} />
            </label>
          )}
          <label className="flex min-h-8 cursor-pointer items-center gap-2"><input type="checkbox" checked={indexable} onChange={(e) => setIndexable(e.target.checked)} />Let search engines list this page</label>
          <p className="text-[13px] text-[var(--text-muted)]">Anyone with the address can open the page without signing in. It shows the approved words and attached pictures.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !approved || (hasButton && !ctaUrl.trim())} onClick={() => void publish()}>{page?.live ? "Update page" : "Publish page"}</Button>
            {page?.live && <Button variant="secondary" disabled={busy} onClick={() => void takeDown()}>Take down</Button>}
          </div>
          {!approved && <p className="text-[13px] text-[var(--text-subtle)]">{dirty ? "Save and approve your changes first." : "Only an approved draft can be published."}</p>}
        </>
      )}
      {msg && <p className={cn("text-[13px]", msg.err ? "text-[var(--danger)]" : "text-[var(--success)]")} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
    </Card>
  );
}
