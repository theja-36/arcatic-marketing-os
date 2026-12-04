"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Globe } from "lucide-react";
import { Button, Card, CardHeader, Input, cn } from "@arcatic/ui";
import { addToContact, type AnyFact, type KitOp } from "@arcatic/core";
import { api } from "@/lib/api";
import { renderValue } from "./FactCard";
import { TABS, type FieldDef } from "./fields";

type Finding = { path: string; value: unknown; from: string; how: string };
type Result = { url: string; pages: Array<{ url: string; type: string }>; skipped: Array<{ url: string; reason: string }>; findings: Finding[] };

const FIELDS = new Map(TABS.flatMap((t) => t.fields ?? []).map((f) => [f.path, f]));
const field = (path: string): FieldDef => FIELDS.get(path) ?? { path, label: path, kind: "short" };
const pageName = (url: string) => new URL(url).pathname.replace(/\/$/, "") || "home page";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** onboarding links here when a website was given, so the reader is already open */
export const SITE_READ_HASH = "#read-website";

/** What ticking a finding would store: contact details are added to when nothing disagrees. */
function proposal(f: Finding, current: unknown) {
  const added = f.path === "profile.contact" && current ? addToContact(current as Record<string, string>, f.value as Record<string, string>) : undefined;
  const value = added ?? f.value;
  return { value, unchanged: same(current, value), onlyAdds: current === undefined || added !== undefined };
}

/**
 * The no-AI read of a website: each fact with its page, and nothing kept until it is ticked.
 * Sits in the Brand Kit's 12-column grid: a small card beside the completeness card while closed, full width while open.
 */
export function SiteRead({ base, defaultUrl, facts, onOps, unsaved }: { base: string; defaultUrl: string | null; facts: Record<string, AnyFact>; onOps: (ops: KitOp[]) => void; unsaved: boolean }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(defaultUrl ?? "");
  const [attest, setAttest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<Result>();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<number>();
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.location.hash !== SITE_READ_HASH) return;
    setOpen(true);
    // centred, so the sticky header never covers the heading
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "center" }));
  }, []);

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setResult(undefined);
    setAdded(undefined);
    try {
      const r = await api<Result>(`${base}/kit/read-website`, { method: "POST", body: JSON.stringify({ url, attestOwnership: attest || undefined }) });
      setResult(r);
      // pre-tick only what adds something; replacing something is always a deliberate tick
      setPicked(new Set(r.findings.filter((f) => { const p = proposal(f, facts[f.path]?.value); return p.onlyAdds && !p.unchanged; }).map((f) => f.path)));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function add() {
    const chosen = result!.findings.filter((f) => picked.has(f.path)).map((f) => ({ path: f.path, ...proposal(f, facts[f.path]?.value) })).filter((p) => !p.unchanged);
    if (chosen.length) onOps(chosen.map((p) => ({ op: "set", path: p.path, value: p.value })));
    setResult(undefined);
    setOpen(false);
    setAdded(chosen.length);
  }

  // "save the draft" is only true while something is still unsaved
  const note = added === 0 ? "Nothing new was added." : added && unsaved ? `${added} item${added === 1 ? "" : "s"} added. Save the draft, then approve it.` : "No AI or credits needed.";

  if (!open) {
    return (
      <Card className="flex flex-col gap-4 lg:col-span-5">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)]"><Globe size={18} /></span>
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-medium leading-tight text-[var(--text)]">From your website</h2>
            <p className={cn("mt-1 text-[13px]", added ? "text-[var(--success)]" : "text-[var(--text-muted)]")} role="status">{note}</p>
          </div>
        </div>
        <div className="mt-auto"><Button variant="secondary" onClick={() => { setOpen(true); setAdded(undefined); }}>Read details from your website</Button></div>
      </Card>
    );
  }

  return (
    <div ref={top} className="lg:col-span-12">
      <Card className="rise flex flex-col gap-5">
        <CardHeader className="mb-0" title="Read details from your website"
          description="Reads up to five of your pages and lists what they state: description, contacts, location, social channels, logo, colours and fonts. Nothing is written for you, and nothing is kept until you tick it." />
        <form onSubmit={read} className="flex flex-col gap-3">
          <div className="relative max-w-xl">
            <Globe size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" />
            <Input className="pl-9" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.in" aria-label="Website address" />
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 py-1 text-sm text-[var(--text-muted)]">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" checked={attest} onChange={(e) => setAttest(e.target.checked)} required />
            I own this website or am authorised to analyse it.
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !attest}>{busy ? "Reading…" : "Read website"}</Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setResult(undefined); setErr(""); }}>Cancel</Button>
          </div>
          {err && <p className="text-sm text-[var(--danger)]" role="alert">{err}</p>}
        </form>

        {result && (
          <div className="flex flex-col gap-4 border-t border-[var(--border)] pt-5">
            <p className="text-sm text-[var(--text)]">
              <span className="font-medium">Read {result.pages.length} page{result.pages.length === 1 ? "" : "s"}.</span>
              {result.findings.length === 0 && " They don't state any of these details in a form that can be read. Add them by hand below."}
            </p>
            {result.skipped.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-xs text-[var(--text-subtle)]">
                {result.skipped.map((s) => <li key={s.url} className="break-all">Not read: {pageName(s.url)} ({s.reason})</li>)}
              </ul>
            )}
            <ul className="grid gap-3 md:grid-cols-2">
              {result.findings.map((f) => {
                const def = field(f.path);
                const current = facts[f.path]?.value;
                const { value, unchanged, onlyAdds } = proposal(f, current);
                return (
                  <li key={f.path} className="min-w-0">
                    <label className={cn("flex h-full items-start gap-3 rounded-[14px] p-4 transition-[background-color,box-shadow] duration-[var(--dur)]",
                      unchanged ? "bg-[var(--bg)] shadow-[inset_0_0_0_1px_var(--border)]"
                        : "cursor-pointer bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border-strong)] hover:bg-[var(--surface-2)] has-[:checked]:bg-[color-mix(in_srgb,var(--accent)_6%,var(--surface))] has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)]")}>
                      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" disabled={unchanged} checked={!unchanged && picked.has(f.path)}
                        onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(f.path); else n.delete(f.path); return n; })} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5 break-words text-sm text-[var(--text)]">
                        <span className="font-medium">{def.label}</span>
                        {renderValue(def.kind, value)}
                        <span className="text-xs text-[var(--text-muted)]">
                          Found in {f.how} · <a className="font-medium text-[var(--accent-ink)] hover:underline" href={f.from} target="_blank" rel="noreferrer noopener">{pageName(f.from)}<ExternalLink size={11} aria-hidden className="ml-0.5 inline align-[-1px]" /></a>
                        </span>
                        {unchanged && <span className="text-xs text-[var(--text-muted)]">Already in your Brand Kit.</span>}
                        {!unchanged && current !== undefined && (onlyAdds
                          ? <span className="text-xs text-[var(--text-muted)]">Adds to what you have now.</span>
                          : <span className="text-xs text-[var(--warning)]">Ticking this replaces what you have now.</span>)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {result.findings.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-4">
                <Button onClick={add} disabled={picked.size === 0}>Add {picked.size} to Brand Kit</Button>
                <span className="text-[13px] text-[var(--text-muted)]">Added items go into the unsaved draft, so you can still change them.</span>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
