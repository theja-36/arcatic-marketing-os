"use client";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Input } from "@arcatic/ui";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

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

  if (error) return <Card><p className="text-sm text-[var(--danger)]" role="alert">{error}</p></Card>;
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
  const publish = () => run(() => api(path, { method: "PUT", body: JSON.stringify({ ctaUrl: hasButton ? ctaUrl : null, indexable }) }), page?.live ? "The page is updated. Visitors may see the old one for a minute." : "The page is live.");
  const takeDown = () => run(() => api(path, { method: "DELETE" }), "Taken down. A visitor's browser may keep showing it for a minute.");

  return (
    <Card className="flex flex-col gap-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Web page</h3>
        <Badge tone={page?.live ? "success" : "neutral"}>{page?.live ? "live" : page ? "taken down" : "not published"}</Badge>
      </div>
      {page?.live && (
        <>
          <a className="break-all text-[var(--accent)] hover:underline" href={url} target="_blank" rel="noreferrer">{url}</a>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" className="h-9 px-3 text-xs" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => setMsg({ err: true, text: "Couldn't copy. Select the address instead." }))}>{copied ? "Copied" : "Copy address"}</Button>
            <span className="text-xs text-[var(--text-muted)]">Shows version {page.version}</span>
          </div>
        </>
      )}
      {behind && <p className="text-xs text-[var(--warning)]">Your newer changes aren&apos;t on the page. Approve them, then update it.</p>}
      {canPublish && (
        <>
          {hasButton && (
            <label className="flex flex-col gap-1">Where the button goes
              <Input value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="https://… , mailto: or tel:" inputMode="url" autoCapitalize="none" maxLength={500} />
            </label>
          )}
          <label className="flex items-center gap-2"><input type="checkbox" checked={indexable} onChange={(e) => setIndexable(e.target.checked)} />Let search engines list this page</label>
          <p className="text-xs text-[var(--text-muted)]">Anyone with the address can open the page without signing in. It shows the approved words and attached pictures.</p>
          <div className="flex flex-wrap gap-2">
            <Button className="h-10" disabled={busy || !approved || (hasButton && !ctaUrl.trim())} onClick={() => void publish()}>{page?.live ? "Update page" : "Publish page"}</Button>
            {page?.live && <Button variant="secondary" className="h-10" disabled={busy} onClick={() => void takeDown()}>Take down</Button>}
          </div>
          {!approved && <p className="text-xs text-[var(--text-muted)]">{dirty ? "Save and approve your changes first." : "Only an approved draft can be published."}</p>}
        </>
      )}
      {msg && <p className={msg.err ? "text-xs text-[var(--danger)]" : "text-xs text-[var(--success)]"} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
    </Card>
  );
}
