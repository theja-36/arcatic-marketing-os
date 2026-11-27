"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Input } from "@arcatic/ui";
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

/** The no-AI read of a website: each fact with its page, and nothing kept until it is ticked. */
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
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => { setOpen(true); setAdded(undefined); }}>Read details from your website</Button>
        <span className="text-sm text-[var(--text-muted)]" role="status">{note}</span>
      </div>
    );
  }

  return (
    <div ref={top}>
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">Read details from your website</h2>
        <p className="text-sm text-[var(--text-muted)]">Reads up to five of your pages and lists what they state: description, contacts, location, social channels, logo, colours and fonts. Nothing is written for you, and nothing is kept until you tick it.</p>
      </div>
      <form onSubmit={read} className="flex flex-col gap-3">
        <Input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.in" aria-label="Website address" />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={attest} onChange={(e) => setAttest(e.target.checked)} required />
          I own this website or am authorised to analyse it.
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !attest}>{busy ? "Reading…" : "Read website"}</Button>
          <Button type="button" variant="ghost" onClick={() => { setOpen(false); setResult(undefined); setErr(""); }}>Cancel</Button>
        </div>
        {err && <p className="text-sm text-[var(--danger)]" role="alert">{err}</p>}
      </form>

      {result && (
        <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3">
          <p className="text-sm">
            Read {result.pages.length} page{result.pages.length === 1 ? "" : "s"}.
            {result.findings.length === 0 && " They don't state any of these details in a form that can be read. Add them by hand below."}
          </p>
          {result.skipped.length > 0 && (
            <ul className="text-xs text-[var(--text-muted)]">
              {result.skipped.map((s) => <li key={s.url} className="break-all">Not read: {pageName(s.url)} ({s.reason})</li>)}
            </ul>
          )}
          <ul className="flex flex-col gap-2">
            {result.findings.map((f) => {
              const def = field(f.path);
              const current = facts[f.path]?.value;
              const { value, unchanged, onlyAdds } = proposal(f, current);
              return (
                <li key={f.path} className="rounded-md border border-[var(--border)] p-3">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" className="mt-1" disabled={unchanged} checked={!unchanged && picked.has(f.path)}
                      onChange={(e) => setPicked((p) => { const n = new Set(p); if (e.target.checked) n.add(f.path); else n.delete(f.path); return n; })} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1 break-words text-sm">
                      <span className="font-medium">{def.label}</span>
                      {renderValue(def.kind, value)}
                      <span className="text-xs text-[var(--text-muted)]">
                        Found in {f.how} · <a className="text-[var(--accent)] hover:underline" href={f.from} target="_blank" rel="noreferrer noopener">{pageName(f.from)}</a>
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
          {result.findings.length > 0 && <div><Button onClick={add} disabled={picked.size === 0}>Add {picked.size} to Brand Kit</Button></div>}
        </div>
      )}
    </Card>
    </div>
  );
}
