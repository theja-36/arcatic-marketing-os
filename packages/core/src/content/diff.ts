import type { BlockKind, ContentDoc } from "./doc.js";
import type { Layer, Scene } from "./visual.js";

/** What a reviewer sees when comparing two versions of a draft: block by block, then word by word. */
export type DiffSegment = { op: "same" | "add" | "del"; text: string };
export type BlockDiff = { id: string; kind: BlockKind; status: "same" | "changed" | "added" | "removed"; segments: DiffSegment[] };
export type DocDiff = { blocks: BlockDiff[]; changed: number; added: number; removed: number; moved: boolean };

/** Above this many token pairs a block is shown as wholly replaced instead of compared word by word. */
const MAX_PAIRS = 4_000_000;

/** Words and the white space between them, so the pieces join back into the exact text. */
const tokens = (s: string) => s.match(/\s+|\S+/g) ?? [];

/** Longest common subsequence of two token lists, as a run of operations. */
function lcs(a: string[], b: string[]): DiffSegment[] {
  const n = a.length, m = b.length, w = m + 1;
  const len = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) len[i * w + j] = a[i] === b[j] ? len[(i + 1) * w + j + 1]! + 1 : Math.max(len[(i + 1) * w + j]!, len[i * w + j + 1]!);
  }
  const out: DiffSegment[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push({ op: "same", text: a[i]! }); i++; j++; }
    else if (j >= m || (i < n && len[(i + 1) * w + j]! >= len[i * w + j + 1]!)) out.push({ op: "del", text: a[i++]! });
    else out.push({ op: "add", text: b[j++]! });
  }
  return out;
}

/**
 * One deletion then one insertion per changed stretch. A space that happens to match inside a rewritten
 * phrase joins both sides, so "old words" → "new text" doesn't read as alternating fragments.
 */
function tidy(ops: DiffSegment[]): DiffSegment[] {
  const out: DiffSegment[] = [];
  let del = "", add = "";
  const flush = () => {
    if (del) out.push({ op: "del", text: del });
    if (add) out.push({ op: "add", text: add });
    del = ""; add = "";
  };
  ops.forEach((s, k) => {
    if (s.op === "del") del += s.text;
    else if (s.op === "add") add += s.text;
    else if (del && add && !s.text.trim() && ops[k + 1] && ops[k + 1]!.op !== "same") { del += s.text; add += s.text; }
    else {
      flush();
      const last = out.at(-1);
      if (last?.op === "same") last.text += s.text;
      else out.push({ ...s });
    }
  });
  flush();
  return out;
}

export function diffWords(before: string, after: string): DiffSegment[] {
  if (before === after) return before ? [{ op: "same", text: before }] : [];
  const a = tokens(before), b = tokens(after);
  let start = 0, end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const midA = a.slice(start, a.length - end), midB = b.slice(start, b.length - end);
  const middle: DiffSegment[] = midA.length * midB.length > MAX_PAIRS
    ? [...midA.map((text) => ({ op: "del" as const, text })), ...midB.map((text) => ({ op: "add" as const, text }))]
    : lcs(midA, midB);
  return tidy([
    ...a.slice(0, start).map((text) => ({ op: "same" as const, text })),
    ...middle,
    ...a.slice(a.length - end).map((text) => ({ op: "same" as const, text })),
  ]);
}

/** Blocks are matched by id. The result follows the new order; removed blocks stay where they used to be. */
export function diffDocs(before: ContentDoc, after: ContentDoc): DocDiff {
  const old = new Map(before.blocks.map((b) => [b.id, b]));
  const kept = new Set(after.blocks.map((b) => b.id));
  const blocks: BlockDiff[] = after.blocks.map((b) => {
    const was = old.get(b.id);
    if (!was) return { id: b.id, kind: b.kind, status: "added", segments: [{ op: "add", text: b.text }] };
    const same = was.text === b.text && was.kind === b.kind;
    return { id: b.id, kind: b.kind, status: same ? "same" : "changed", segments: diffWords(was.text, b.text) };
  });
  before.blocks.forEach((b, i) => {
    if (kept.has(b.id)) return;
    const previous = before.blocks.slice(0, i).reverse().find((p) => blocks.some((x) => x.id === p.id));
    const at = previous ? blocks.findIndex((x) => x.id === previous.id) + 1 : 0;
    blocks.splice(at, 0, { id: b.id, kind: b.kind, status: "removed", segments: [{ op: "del", text: b.text }] });
  });
  const surviving = before.blocks.filter((b) => kept.has(b.id)).map((b) => b.id);
  const moved = after.blocks.filter((b) => old.has(b.id)).some((b, i) => b.id !== surviving[i]);
  const count = (s: BlockDiff["status"]) => blocks.filter((b) => b.status === s).length;
  return { blocks, changed: count("changed"), added: count("added"), removed: count("removed"), moved };
}

const ROLE: Record<string, string> = { headline: "Headline", subhead: "Subheading", cta: "Call to action", body: "Body text" };
const layerName = (l: Layer) => (l.type === "text" ? ROLE[l.role]! : l.type === "image" ? "Picture" : l.type === "logo" ? "Logo" : "Shape");
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pick = (o: object, keys: string[]) => keys.map((k) => (o as Record<string, unknown>)[k]);
const BOX = ["x", "y", "w", "h"];

/** What differs between two designs, one plain sentence each. Layers are matched by id. */
export function diffScenes(before: Scene, after: Scene): string[] {
  const out: string[] = [];
  if (before.width !== after.width || before.height !== after.height) out.push(`Size changed from ${before.width}×${before.height} to ${after.width}×${after.height}.`);
  if (before.template !== after.template) out.push("Layout template changed.");
  const bg = before.background, next = after.background;
  if (bg.color !== next.color) out.push(`Background colour changed from ${bg.color} to ${next.color}.`);
  if (bg.imageAssetId !== next.imageAssetId) out.push(!bg.imageAssetId ? "Background picture added." : !next.imageAssetId ? "Background picture removed." : "Background picture replaced.");
  if (!same(bg.overlay, next.overlay)) out.push("Background tint changed.");
  if (!!bg.transparent !== !!next.transparent) out.push(next.transparent ? "Background is now transparent." : "Background is no longer transparent.");

  const old = new Map(before.layers.map((l) => [l.id, l]));
  const kept = new Set(after.layers.map((l) => l.id));
  for (const l of after.layers) {
    const was = old.get(l.id);
    if (!was || was.type !== l.type) { out.push(`${layerName(l)} added.`); if (was) out.push(`${layerName(was)} removed.`); continue; }
    if (l.type === "text" && was.type === "text" && l.text !== was.text) out.push(`${layerName(l)} changed from “${was.text}” to “${l.text}”.`);
    if ((l.type === "image" || l.type === "logo") && !same(pick(was, ["assetId", "url"]), pick(l, ["assetId", "url"]))) out.push(`${layerName(l)} replaced.`);
    if (!same(pick(was, BOX), pick(l, BOX))) out.push(`${layerName(l)} moved or resized.`);
    if (!same(pick(was, ["fontFamily", "fontSize", "fontWeight", "color", "align", "fill", "radius", "opacity", "fit"]), pick(l, ["fontFamily", "fontSize", "fontWeight", "color", "align", "fill", "radius", "opacity", "fit"]))) out.push(`${layerName(l)} style changed.`);
  }
  for (const l of before.layers) if (!kept.has(l.id)) out.push(`${layerName(l)} removed.`);
  const order = before.layers.filter((l) => kept.has(l.id)).map((l) => l.id);
  if (after.layers.filter((l) => old.has(l.id)).some((l, i) => l.id !== order[i])) out.push("Stacking order changed.");
  return out;
}
