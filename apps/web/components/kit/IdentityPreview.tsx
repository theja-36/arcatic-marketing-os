"use client";
import { Ban, Check, Quote, X } from "lucide-react";
import { Badge, Card, EmptyState } from "@arcatic/ui";
import type { AnyFact } from "@arcatic/core";
import { Spot } from "@/components/art/Spots";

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
  const brandName = name.replace(/\s*\[DEMO\]/, "");
  const traits = [...new Map([...personality, ...tone].map((t) => [t.toLowerCase(), t])).values()];

  if (!colors.length && !personality.length && !tone.length && !oneLiner) {
    return (
      <Card>
        <EmptyState compact art={<Spot name="palette" />} title={`${brandName}'s look and voice show here`}
          body="Add colours in Visuals and tone or personality in Voice, or read them from your website. This preview fills in as you go." />
      </Card>
    );
  }

  return (
    <section aria-label="Brand identity preview" className="rise">
      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
          {/* voice */}
          <div className="flex flex-col gap-5 p-5 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-[20px] font-medium leading-tight text-[var(--text)]">How {brandName} sounds</h2>
              <span className="text-xs text-[var(--text-subtle)]">from your Brand Kit facts</span>
            </div>

            {positioning && (
              <blockquote className="relative pl-8">
                <Quote size={22} aria-hidden className="absolute left-0 top-0.5 text-[var(--accent)]" />
                <p className="font-display text-[19px] leading-snug text-[var(--text)] sm:text-[21px]">{positioning}</p>
              </blockquote>
            )}

            <div className="flex flex-wrap gap-2">
              {traits.map((t) => <span key={t} className="rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-[13px] font-medium capitalize text-[var(--accent-ink)]">{t}</span>)}
              {!traits.length && <span className="text-sm text-[var(--text-muted)]">No voice traits yet. Add tone and personality in the Voice tab.</span>}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[14px] bg-[color-mix(in_srgb,var(--success)_7%,var(--surface))] p-4">
                <p className="mb-2.5 flex items-center gap-2 text-[13px] font-medium text-[var(--success)]"><Check size={15} aria-hidden />Do</p>
                <ul className="flex flex-col gap-1.5 text-sm text-[var(--text)]">
                  {doL.length ? doL.map((d) => <li key={d} className="leading-snug">{d}</li>) : <li className="text-[var(--text-subtle)]">Nothing listed yet</li>}
                </ul>
              </div>
              <div className="rounded-[14px] bg-[color-mix(in_srgb,var(--danger)_6%,var(--surface))] p-4">
                <p className="mb-2.5 flex items-center gap-2 text-[13px] font-medium text-[var(--danger)]"><X size={15} aria-hidden />Avoid</p>
                <ul className="flex flex-col gap-1.5 text-sm text-[var(--text)]">
                  {dontL.length ? dontL.map((d) => <li key={d} className="leading-snug">{d}</li>) : <li className="text-[var(--text-subtle)]">Nothing listed yet</li>}
                </ul>
              </div>
            </div>

            {(preferred.length > 0 || banned.length > 0) && (
              <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {preferred.map((w) => <Badge key={w} tone="success">{w}</Badge>)}
                  {banned.map((w) => <Badge key={w} tone="danger"><s>{w}</s> blocked</Badge>)}
                </div>
                <p className="flex items-start gap-1.5 text-xs text-[var(--text-subtle)]"><Ban size={13} aria-hidden className="mt-px shrink-0" />Preferred words are encouraged; blocked words fail validation before anything can be submitted.</p>
              </div>
            )}
          </div>

          {/* look */}
          <div className="flex flex-col gap-5 border-t border-[var(--border)] bg-[var(--bg)] p-5 sm:p-7 lg:border-l lg:border-t-0">
            <h2 className="font-display text-[20px] font-medium leading-tight text-[var(--text)]">How it looks</h2>

            {colors.length ? (
              <ul aria-label="Colours" className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3">
                {colors.map((c) => (
                  <li key={c.hex + c.role} className="min-w-0">
                    <div className="grid h-16 items-end rounded-[12px] p-2 shadow-[inset_0_0_0_1px_rgb(0_0_0/8%)]" style={{ background: c.hex, color: readable(c.hex) }}>
                      <span aria-hidden className="tabular text-xs font-medium opacity-90">{c.hex}</span>
                    </div>
                    <p className="mt-1.5 truncate text-xs font-medium capitalize text-[var(--text)]">{c.role}</p>
                    <p className="sr-only">{c.hex}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-[var(--text-muted)]">No colours yet.</p>}

            {(heading || body) && (
              <div className="grid grid-cols-2 gap-2.5">
                {heading && (
                  <div className="min-w-0 rounded-[12px] bg-[var(--surface)] p-3 shadow-[inset_0_0_0_1px_var(--border)]">
                    <p aria-hidden className="text-[34px] leading-none text-[var(--text)]" style={{ fontFamily: `"${heading}", var(--font-display)` }}>Aa</p>
                    <p className="mt-2 truncate text-[13px] font-medium text-[var(--text)]">{heading}</p>
                    <p className="text-xs text-[var(--text-subtle)]">for headings</p>
                  </div>
                )}
                {body && (
                  <div className="min-w-0 rounded-[12px] bg-[var(--surface)] p-3 shadow-[inset_0_0_0_1px_var(--border)]">
                    <p aria-hidden className="text-[34px] leading-none text-[var(--text)]" style={{ fontFamily: `"${body}", var(--font-sans)` }}>Aa</p>
                    <p className="mt-2 truncate text-[13px] font-medium text-[var(--text)]">{body}</p>
                    <p className="text-xs text-[var(--text-subtle)]">for body</p>
                  </div>
                )}
              </div>
            )}
            {imagery && <p className="text-[13px] leading-relaxed text-[var(--text-muted)]"><span className="font-medium text-[var(--text)]">Imagery:</span> {imagery}</p>}

            {/* layout preview with the brand's own colours; text is the brand's one-liner, not generated copy */}
            <div className="overflow-hidden rounded-[16px] shadow-[inset_0_0_0_1px_rgb(0_0_0/8%),var(--shadow-2)]" style={{ background: bg }}>
              <div aria-hidden className="h-1.5" style={{ background: accent }} />
              <div className="px-5 py-6">
                <p className="text-xs font-medium" style={{ color: accent }}>{brandName}</p>
                <p className="mt-2 text-[22px] font-medium leading-tight" style={{ color: primary, fontFamily: heading ? `"${heading}", Georgia, serif` : undefined }}>{oneLiner ?? "Your one-line promise appears here"}</p>
                <span className="mt-4 inline-block rounded-full px-4 py-1.5 text-xs font-medium" style={{ background: primary, color: readable(primary), fontFamily: body ? `"${body}", system-ui, sans-serif` : undefined }}>Learn more</span>
              </div>
            </div>
            <p className="-mt-2 text-xs text-[var(--text-subtle)]">Layout preview in your colours. Fonts show only if installed on this device.</p>
          </div>
        </div>
      </Card>
    </section>
  );
}
