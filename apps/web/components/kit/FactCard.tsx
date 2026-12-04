"use client";
import { useState } from "react";
import { Check, ExternalLink, ImageIcon, Pencil, Plus, Sparkles, X } from "lucide-react";
import { Badge, Button, Textarea, cn } from "@arcatic/ui";
import type { AnyFact, KitOp } from "@arcatic/core";
import type { FieldDef } from "./fields";
import { MediaPicker } from "@/components/media/MediaPicker";
import { useSignedUrl } from "@/lib/media";

type Color = { hex: string; role: string };
type Font = { family: string; role: string };

export function renderValue(kind: FieldDef["kind"], v: unknown) {
  if (v === undefined || v === null) return <span className="text-[var(--text-subtle)]">Not set</span>;
  if (kind === "colors") {
    return (
      <div className="flex flex-wrap gap-2">
        {(v as Color[]).map((c) => (
          <span key={c.hex + c.role} className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--surface-2)] py-1 pl-1 pr-2.5 text-xs">
            <span className="h-6 w-6 rounded-[7px] shadow-[inset_0_0_0_1px_rgb(0_0_0/10%)]" style={{ background: c.hex }} aria-hidden />
            <span className="tabular font-medium text-[var(--text)]">{c.hex}</span><span className="capitalize text-[var(--text-muted)]">{c.role}</span>
          </span>
        ))}
      </div>
    );
  }
  if (kind === "logo") return <span>A picture from your media library</span>;
  if (kind === "fonts") {
    return (
      <ul className="flex flex-col gap-1.5">
        {(v as Font[]).map((f) => (
          <li key={f.family + f.role} className="flex items-baseline gap-2">
            <span className="text-[15px] text-[var(--text)]" style={{ fontFamily: `"${f.family}", var(--font-sans)` }}>{f.family}</span>
            <span className="text-xs text-[var(--text-subtle)]">{f.role}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (kind === "contact") {
    return (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {Object.entries(v as Record<string, string>).map(([k, x]) => (
          <div key={k} className="contents"><dt className="capitalize text-[var(--text-subtle)]">{k}</dt><dd className="break-words">{x}</dd></div>
        ))}
      </dl>
    );
  }
  if (Array.isArray(v)) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {(v as string[]).map((x) => <span key={x} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[13px] leading-tight text-[var(--text)]">{x}</span>)}
      </div>
    );
  }
  return <span className="whitespace-pre-wrap leading-relaxed">{String(v)}</span>;
}

function toDraft(kind: FieldDef["kind"], v: unknown): string {
  if (v === undefined) return "";
  if (kind === "list") return (v as string[]).join("\n");
  if (kind === "colors") return (v as Color[]).map((c) => `${c.hex} ${c.role}`).join("\n");
  if (kind === "fonts") return (v as Font[]).map((f) => `${f.family} | ${f.role}`).join("\n");
  if (kind === "contact") return Object.entries(v as Record<string, string>).map(([k, x]) => `${k}: ${x}`).join("\n");
  return String(v);
}

function fromDraft(kind: FieldDef["kind"], s: string): unknown {
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
  if (kind === "list") return lines;
  if (kind === "colors") return lines.map((l) => { const [hex, role = "other"] = l.split(/\s+/); return { hex: (hex ?? "").toLowerCase(), role }; });
  if (kind === "fonts") return lines.map((l) => { const [family, role = "other"] = l.split("|").map((x) => x.trim()); return { family, role }; });
  if (kind === "contact") return Object.fromEntries(lines.map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }).filter(([k, x]) => k && x));
  return s.trim();
}

const placeholders: Partial<Record<FieldDef["kind"], string>> = {
  list: "One item per line",
  colors: "#e85d04 primary\n#2a9d8f secondary",
  fonts: "Poppins | heading\nNoto Sans Telugu | body",
  contact: "email: hello@example.in\nphone: +91 …\naddress: …",
};

const pageLabel = (url: string) => { try { return new URL(url).pathname || "/"; } catch { return url; } };

export function Sources({ fact }: { fact: Pick<AnyFact, "sources" | "unverified"> }) {
  if (!fact.sources.length) return fact.unverified ? <p className="mt-2 text-xs text-[var(--warning)]">No verified source — check before approving.</p> : null;
  return (
    <ul className="mt-3 flex flex-col gap-1 border-l-2 border-[var(--border)] pl-3">
      {fact.sources.slice(0, 3).map((s, i) => (
        <li key={i} className="text-xs leading-relaxed text-[var(--text-muted)]">
          {s.quote && <span className="italic">“{s.quote}” </span>}
          {s.url && (
            <a className="font-medium text-[var(--accent-ink)] underline-offset-2 hover:underline" href={s.url} target="_blank" rel="noreferrer noopener">
              {s.kind === "page" ? pageLabel(s.url) : s.kind}<ExternalLink size={11} aria-hidden className="ml-0.5 inline align-[-1px]" />
            </a>
          )}
          {!s.url && <span className="text-[var(--text-subtle)]">{s.kind}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The chosen logo itself; the text stays if the file can't be opened any more. */
function Logo({ workspaceId, assetId }: { workspaceId: string; assetId: string }) {
  const url = useSignedUrl(workspaceId, assetId);
  return url
    ? <img src={url} alt="Chosen logo" className="h-20 max-w-full rounded-[10px] bg-[var(--surface-2)] object-contain p-2" />
    : <span className="text-[var(--text-muted)]">A picture from your media library</span>;
}

export function FactCard({ def, fact, canEdit, onOps, library }: { def: FieldDef; fact?: AnyFact; canEdit: boolean; onOps: (ops: KitOp[]) => void; library: { workspaceId: string; brandId: string } }) {
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const status = fact?.status;
  const empty = !fact && !editing;

  return (
    <div className={cn("flex flex-col rounded-[16px] p-5 transition-[box-shadow,background-color] duration-[var(--dur)]",
      status === "suggested" ? "bg-[color-mix(in_srgb,var(--accent)_5%,var(--surface))] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--accent)_45%,transparent)]"
        : empty ? "bg-[color-mix(in_srgb,var(--surface)_55%,var(--bg))] shadow-[inset_0_0_0_1px_var(--border)]"
        : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]")}>
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-display text-[15px] font-medium leading-snug text-[var(--text)]">{def.label}</h3>
        {status === "approved" && <Badge tone="success">approved</Badge>}
        {status === "suggested" && <Badge tone="accent">AI suggestion</Badge>}
        {status === "rejected" && <Badge tone="danger">rejected</Badge>}
        {fact?.confidence !== undefined && fact.origin === "ai" && <Badge>{Math.round(fact.confidence * 100)}% confident</Badge>}
        {fact?.origin === "onboarding" && <Badge>from onboarding</Badge>}
      </div>
      {def.help && !editing && !fact && <p className="mb-2 text-[13px] leading-relaxed text-[var(--text-subtle)]">{def.help}</p>}

      {editing ? (
        <div className="flex flex-col gap-2.5">
          <Textarea
            className="text-sm"
            value={draft}
            placeholder={placeholders[def.kind]}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={def.label}
            autoFocus
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => { onOps([{ op: "set", path: def.path, value: fromDraft(def.kind, draft) }]); setEditing(false); }}><Check size={14} aria-hidden />Done</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className={cn("text-sm text-[var(--text)]", status === "rejected" && "line-through opacity-60")}>
          {def.kind === "logo" && fact?.value ? <Logo workspaceId={library.workspaceId} assetId={fact.value as string} /> : renderValue(def.kind, fact?.value)}
        </div>
      )}
      {fact && !editing && <Sources fact={fact} />}

      {fact?.suggestion && (
        <div className="mt-4 rounded-[12px] bg-[var(--bg)] p-3.5 shadow-[inset_0_0_0_1px_var(--border)]">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-ink)]"><Sparkles size={14} aria-hidden />Website analysis suggests ({Math.round(fact.suggestion.confidence * 100)}%):</p>
          <div className="text-sm text-[var(--text)]">{renderValue(def.kind, fact.suggestion.value)}</div>
          <Sources fact={{ sources: fact.suggestion.sources }} />
          {canEdit && (
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="soft" onClick={() => onOps([{ op: "accept_suggestion", id: fact.id }])}>Use this</Button>
              <Button size="sm" variant="ghost" onClick={() => onOps([{ op: "dismiss_suggestion", id: fact.id }])}>Keep mine</Button>
            </div>
          )}
        </div>
      )}

      {canEdit && !editing && (
        <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
          {status === "suggested" && <Button size="sm" variant="secondary" onClick={() => onOps([{ op: "approve", id: fact!.id }])}><Check size={14} aria-hidden />Approve</Button>}
          {status === "suggested" && <Button size="sm" variant="ghost" onClick={() => onOps([{ op: "reject", id: fact!.id }])}>Reject</Button>}
          {def.kind === "logo"
            ? <Button size="sm" variant={fact ? "ghost" : "soft"} onClick={() => setPicking(true)}><ImageIcon size={14} aria-hidden />{fact ? "Change" : "Choose from library"}</Button>
            : <Button size="sm" variant={fact ? "ghost" : "soft"} onClick={() => { setDraft(toDraft(def.kind, fact?.value)); setEditing(true); }}>{fact ? <Pencil size={14} aria-hidden /> : <Plus size={14} aria-hidden />}{fact ? "Edit" : "Add"}</Button>}
          {fact && <Button size="sm" variant="ghost" onClick={() => onOps([{ op: "clear", path: def.path }])}><X size={14} aria-hidden />Clear</Button>}
        </div>
      )}
      {picking && (
        <MediaPicker workspaceId={library.workspaceId} brandId={library.brandId} kinds={["image"]} title="Choose a logo"
          onPick={([a]) => { if (a) onOps([{ op: "set", path: def.path, value: a.id }]); setPicking(false); }} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}
