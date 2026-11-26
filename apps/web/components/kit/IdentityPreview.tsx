"use client";
import { Badge, Card } from "@arcatic/ui";
import type { AnyFact } from "@arcatic/core";

type Facts = Record<string, AnyFact | undefined>;
const val = <T,>(f: Facts, k: string): T | undefined => (f[k] && f[k]!.status !== "rejected" ? (f[k]!.value as T) : undefined);
const readable = (hex: string) => { const n = parseInt(hex.slice(1), 16); const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1a1a1a" : "#ffffff"; };

/**
 * "How the brand reads and looks", built only from the approved/pending facts in the kit.
 * The sample card is a layout preview with the brand's own colours and one-liner. It is not generated copy.
 */
export function IdentityPreview({ facts, name }: { facts: Facts; name: string }) {
  const colors = val<Array<{ hex: string; role: string }>>(facts, "visual.colors") ?? [];
  const fonts = val<Array<{ family: string; role: string }>>(facts, "visual.fonts") ?? [];
  const personality = val<string[]>(facts, "voice.personality") ?? [];
  const tone = val<string[]>(facts, "voice.tone") ?? [];
  const doL = val<string[]>(facts, "voice.do") ?? [];
  const dontL = val<string[]>(facts, "voice.dont") ?? [];
  const preferred = val<string[]>(facts, "vocabulary.preferred") ?? [];
  const banned = val<string[]>(facts, "vocabulary.banned") ?? [];
  const oneLiner = val<string>(facts, "oneLiner");
  const positioning = val<string>(facts, "positioning");
  const imagery = val<string>(facts, "visual.imageryStyle");
  const by = (role: string) => colors.find((c) => c.role === role)?.hex;
  const primary = by("primary") ?? colors[0]?.hex ?? "#3b2a20";
  const bg = by("background") ?? "#f6efe7";
  const accent = by("accent") ?? colors[1]?.hex ?? "#d9572b";
  const heading = fonts.find((f) => f.role === "heading")?.family ?? fonts[0]?.family;
  const body = fonts.find((f) => f.role === "body")?.family ?? fonts[1]?.family;
  if (!colors.length && !personality.length && !tone.length && !oneLiner) return null;

  return (
    <section aria-label="Brand identity preview" className="grid gap-4 lg:grid-cols-5">
      <Card className="flex flex-col gap-4 lg:col-span-3">
        <div className="flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Voice</h2><span className="text-xs text-[var(--text-subtle)]">from your Brand Kit facts</span></div>
        {positioning && <p className="font-display text-xl leading-snug">{positioning}</p>}
        <div className="flex flex-wrap gap-1.5">
          {[...new Map([...personality, ...tone].map((t) => [t.toLowerCase(), t])).values()].map((t) => <span key={t} className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-sm font-medium capitalize text-[var(--accent)]">{t}</span>)}
          {!personality.length && !tone.length && <span className="text-sm text-[var(--text-muted)]">No voice traits yet. Add tone and personality in the Voice tab.</span>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><p className="eyebrow mb-1.5">Do</p><ul className="flex flex-col gap-1 text-sm">{doL.length ? doL.map((d) => <li key={d} className="flex gap-2"><span aria-hidden className="text-[var(--success)]">✓</span>{d}</li>) : <li className="text-[var(--text-muted)]">—</li>}</ul></div>
          <div><p className="eyebrow mb-1.5">Avoid</p><ul className="flex flex-col gap-1 text-sm">{dontL.length ? dontL.map((d) => <li key={d} className="flex gap-2"><span aria-hidden className="text-[var(--danger)]">✕</span>{d}</li>) : <li className="text-[var(--text-muted)]">—</li>}</ul></div>
        </div>
        {(preferred.length > 0 || banned.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-3 text-sm">
            {preferred.map((w) => <Badge key={w} tone="success">{w}</Badge>)}
            {banned.map((w) => <Badge key={w} tone="danger"><s>{w}</s> blocked</Badge>)}
            <span className="ml-1 text-xs text-[var(--text-subtle)]">Preferred words are encouraged; blocked words fail validation before anything can be submitted.</span>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-4 lg:col-span-2">
        <h2 className="font-display text-lg font-semibold">Visual identity</h2>
        <div className="flex flex-wrap gap-3">
          {colors.map((c) => (
            <div key={c.hex} className="w-[72px]"><div className="h-12 rounded-[var(--radius-sm)] border border-[var(--border)]" style={{ background: c.hex }} aria-hidden /><p className="mt-1 text-[11px] font-medium capitalize">{c.role}</p><p className="tabular text-[11px] text-[var(--text-subtle)]">{c.hex}</p></div>
          ))}
          {!colors.length && <p className="text-sm text-[var(--text-muted)]">No colours yet.</p>}
        </div>
        {(heading || body) && <p className="text-xs text-[var(--text-muted)]">Type: {heading && <strong>{heading}</strong>} {heading && body && "for headings, "}{body && <strong>{body}</strong>} {body && "for body"}{imagery ? ` · Imagery: ${imagery}` : ""}</p>}
        {/* layout preview with the brand's own colours; text is the brand's one-liner, not generated copy */}
        <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)]" style={{ background: bg }}>
          <div className="px-5 py-6">
            <p className="text-[11px] font-semibold uppercase tracking-[.12em]" style={{ color: accent }}>{name.replace(/\s*\[DEMO\]/, "")}</p>
            <p className="mt-2 text-[22px] font-semibold leading-tight" style={{ color: primary, fontFamily: heading ? `"${heading}", Georgia, serif` : undefined }}>{oneLiner ?? "Your one-line promise appears here"}</p>
            <span className="mt-4 inline-block rounded-full px-4 py-1.5 text-xs font-semibold" style={{ background: primary, color: readable(primary), fontFamily: body ? `"${body}", system-ui, sans-serif` : undefined }}>Learn more</span>
          </div>
        </div>
        <p className="text-[11px] text-[var(--text-subtle)]">Layout preview in your colours. Fonts show only if installed on this device.</p>
      </Card>
    </section>
  );
}
