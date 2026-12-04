"use client";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Check, Pencil, Plus, Sparkles, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, Input, Select, Textarea, cn } from "@arcatic/ui";
import type { AnyFact, KitOp } from "@arcatic/core";
import { Spot } from "@/components/art/Spots";
import { Sources } from "./FactCard";

type Audience = { name: string; description?: string; pains: string[]; desires: string[]; objections: string[] };
type Offer = { name: string; kind: string; description?: string; price?: string; benefit?: string };
const OFFER_KINDS = ["product", "service", "bundle", "subscription", "event", "other"];
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const AUDIENCE_PARTS = [["pains", "Pains"], ["desires", "Desires"], ["objections", "Objections"]] as const;

function Editor({ list, initial, onSave, onCancel }: { list: "audiences" | "offers"; initial?: Record<string, unknown>; onSave: (v: unknown) => void; onCancel: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => {
    if (!initial) return {};
    return Object.fromEntries(Object.entries(initial).map(([k, x]) => [k, Array.isArray(x) ? x.join("\n") : String(x ?? "")]));
  });
  const field = (k: string, label: string, multi = false) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-[var(--text)]">{label}</span>
      {multi ? (
        <Textarea className="min-h-20 text-sm" value={v[k] ?? ""} placeholder="One per line" onChange={(e) => setV({ ...v, [k]: e.target.value })} />
      ) : (
        <Input value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
      )}
    </label>
  );
  const save = () => {
    if (!v.name?.trim()) return;
    if (list === "audiences") onSave({ name: v.name.trim(), description: v.description?.trim() || undefined, pains: lines(v.pains ?? ""), desires: lines(v.desires ?? ""), objections: lines(v.objections ?? "") });
    else onSave({ name: v.name.trim(), kind: v.kind || "service", description: v.description?.trim() || undefined, price: v.price?.trim() || undefined, benefit: v.benefit?.trim() || undefined });
  };
  return (
    <Card className="rise grid gap-4 sm:grid-cols-2 lg:col-span-2">
      {field("name", "Name")}
      {list === "offers" ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-[var(--text)]">Type</span>
          <Select value={v.kind ?? "service"} onChange={(e) => setV({ ...v, kind: e.target.value })}>
            {OFFER_KINDS.map((k) => <option key={k}>{k}</option>)}
          </Select>
        </label>
      ) : <div className="hidden sm:block" />}
      <div className="sm:col-span-2">{field("description", "Description", true)}</div>
      {list === "audiences" ? (<>{field("pains", "Pains", true)}{field("desires", "Desires", true)}<div className="sm:col-span-2">{field("objections", "Objections", true)}</div></>)
        : (<>{field("price", "Price (as you'd write it)")}{field("benefit", "Main benefit")}</>)}
      <div className="flex gap-2 sm:col-span-2"><Button onClick={save}><Check size={16} aria-hidden />Done</Button><Button variant="ghost" onClick={onCancel}>Cancel</Button></div>
    </Card>
  );
}

export function ListSection({ list, facts, canEdit, onOps }: { list: "audiences" | "offers"; facts: AnyFact[]; canEdit: boolean; onOps: (ops: KitOp[]) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const noun = list === "audiences" ? "audience" : "offer";
  const addButton = <Button variant={facts.length ? "secondary" : "primary"} onClick={() => setEditing("new")}><Plus size={16} aria-hidden />Add {noun}</Button>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {facts.length === 0 && editing !== "new" && (
        <div className="lg:col-span-2">
          <EmptyState art={<Spot name={list === "audiences" ? "chai" : "tiffin"} />} title={`No ${list} yet`}
            body={list === "audiences" ? "Describe who you sell to: their problems, what they want, and what stops them buying." : "List what you sell, with prices exactly as customers see them."}
            action={canEdit ? addButton : undefined} />
        </div>
      )}
      {facts.map((f, i) => {
        const a = f.value as Audience;
        const o = f.value as Offer;
        return editing === f.id ? (
          <Editor key={f.id} list={list} initial={f.value as Record<string, unknown>} onCancel={() => setEditing(null)} onSave={(value) => { onOps([{ op: "update", id: f.id, value }]); setEditing(null); }} />
        ) : (
          <div key={f.id} className={cn("flex flex-col rounded-[16px] p-5 sm:p-6", i < 6 && "rise",
            f.status === "suggested" ? "bg-[color-mix(in_srgb,var(--accent)_5%,var(--surface))] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--accent)_45%,transparent)]" : "bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--border),var(--shadow-1)]")}
            style={i < 6 ? ({ "--i": i } as CSSProperties) : undefined}>
            <div className="flex flex-wrap items-start gap-2">
              <h3 className={cn("mr-auto font-display text-[17px] font-medium leading-tight text-[var(--text)]", f.status === "rejected" && "line-through opacity-60")}>{a.name}</h3>
              {list === "offers" && <Badge>{o.kind}</Badge>}
              {f.status === "suggested" && <Badge tone="accent">AI suggestion</Badge>}
              {f.status === "rejected" && <Badge tone="danger">rejected</Badge>}
            </div>
            {o.price && <p className="tabular mt-2 font-display text-[22px] font-medium leading-none text-[var(--accent-ink)]">{o.price}</p>}
            {a.description && <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{a.description}</p>}
            {list === "audiences" && AUDIENCE_PARTS.some(([k]) => a[k]?.length) && (
              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                {AUDIENCE_PARTS.map(([k, label]) => a[k]?.length ? (
                  <div key={k} className="min-w-0 rounded-[12px] bg-[var(--bg)] p-3">
                    <dt className="mb-1.5 text-xs font-medium text-[var(--text-subtle)]">{label}</dt>
                    <dd><ul className="flex flex-col gap-1 text-[13px] leading-snug text-[var(--text)]">{a[k].map((x) => <li key={x}>{x}</li>)}</ul></dd>
                  </div>
                ) : null)}
              </dl>
            )}
            {list === "offers" && o.benefit && <p className="mt-2 text-sm text-[var(--text)]">{o.benefit}</p>}
            <Sources fact={f} />
            {f.suggestion && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--bg)] px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--border)]">
                <p className="mr-auto flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-ink)]"><Sparkles size={14} aria-hidden />The website shows different details</p>
                <Button size="sm" variant="soft" onClick={() => onOps([{ op: "accept_suggestion", id: f.id }])}>Use them</Button>
                <Button size="sm" variant="ghost" onClick={() => onOps([{ op: "dismiss_suggestion", id: f.id }])}>Keep yours</Button>
              </div>
            )}
            {canEdit && (
              <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                {f.status === "suggested" && <><Button size="sm" variant="secondary" onClick={() => onOps([{ op: "approve", id: f.id }])}><Check size={14} aria-hidden />Approve</Button><Button size="sm" variant="ghost" onClick={() => onOps([{ op: "reject", id: f.id }])}>Reject</Button></>}
                <Button size="sm" variant="ghost" onClick={() => setEditing(f.id)}><Pencil size={14} aria-hidden />Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => onOps([{ op: "remove", id: f.id }])}><X size={14} aria-hidden />Remove</Button>
              </div>
            )}
          </div>
        );
      })}
      {editing === "new" && <Editor list={list} onCancel={() => setEditing(null)} onSave={(value) => { onOps([{ op: "add", list, value }]); setEditing(null); }} />}
      {canEdit && editing !== "new" && facts.length > 0 && <div className="lg:col-span-2">{addButton}</div>}
    </div>
  );
}
