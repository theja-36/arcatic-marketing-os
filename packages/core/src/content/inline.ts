/**
 * Light formatting inside a block's text: `**bold**`, `*italic*` and `[label](https://…)`.
 * Blocks stay plain strings; this is the one reading of them, shared by the editor, the previews,
 * publishing and the brand checks, so what is typed is what is sent and what is checked.
 * Pairs never cross a line break, and an asterisk without a partner is just an asterisk.
 */
import type { Block, BlockKind, ContentDoc } from "./doc.js";

/** Long-form types, where the place it is published can show formatting. Social posts can't. */
export const RICH_TYPES: readonly string[] = ["blog", "email", "newsletter", "press_release", "case_study", "landing_page", "document"];
/** Running text. Titles, subject lines, buttons and meta descriptions stay plain. */
export const RICH_KINDS: readonly BlockKind[] = ["paragraph", "body", "list_item", "quote"];

export const isRichType = (type: string) => RICH_TYPES.includes(type);
export const isRichBlock = (type: string, kind: BlockKind) => isRichType(type) && RICH_KINDS.includes(kind);

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
}

// a link, a bare address (asterisks inside it are part of it; ones closing a pair after it are not), or asterisks
const TOKEN = /\[([^\]]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']*?[^\s<>"'*.,;:!?)](?=[*.,;:!?)]*(?:[\s<>"']|$)))|(\*+)/g;
type Delim = { size: 1 | 2; matched: boolean };
type Item = { run: Run } | { open: Delim } | { close: Delim };

const same = (a: Run, b: Run) => !a.bold === !b.bold && !a.italic === !b.italic && a.href === b.href;
function push(out: Run[], run: Run) {
  const last = out[out.length - 1];
  if (!run.text) return;
  if (last && same(last, run)) last.text += run.text;
  else out.push({ ...run });
}

function parseLine(line: string): Run[] {
  const items: Item[] = [];
  const stack: Delim[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const start = m.index!, end = start + m[0].length;
    if (start > last) items.push({ run: { text: line.slice(last, start) } });
    last = end;
    if (m[1] !== undefined) { for (const run of parseLine(m[1])) items.push({ run: { ...run, href: m[2]! } }); continue; }
    if (m[3] !== undefined) { items.push({ run: { text: m[3] } }); continue; }
    const before = line[start - 1] ?? "", after = line[end] ?? "";
    const arithmetic = /\d/.test(before) && /\d/.test(after);
    let n = m[4]!.length;
    if (!arithmetic && before && !/\s/.test(before)) {
      while (n > 0 && stack.length) {
        const top = stack[stack.length - 1]!;
        const want = n >= 3 ? top : [...stack].reverse().find((d) => d.size === n) ?? (top.size <= n ? top : undefined);
        if (!want) break;
        stack.length = stack.lastIndexOf(want);   // anything opened inside it and never closed stays literal
        want.matched = true;
        items.push({ close: want });
        n -= want.size;
      }
    }
    if (!arithmetic && after && !/\s/.test(after)) {
      while (n > 0) {
        const d: Delim = { size: n >= 2 ? 2 : 1, matched: false };
        stack.push(d);
        items.push({ open: d });
        n -= d.size;
      }
    }
    if (n > 0) items.push({ run: { text: "*".repeat(n) } });
  }
  if (last < line.length) items.push({ run: { text: line.slice(last) } });

  const out: Run[] = [];
  let bold = 0, italic = 0;
  for (const item of items) {
    if ("run" in item) { push(out, { ...item.run, ...(bold && { bold: true }), ...(italic && { italic: true }) }); continue; }
    const d = "open" in item ? item.open : item.close;
    const step = "open" in item ? 1 : -1;
    if (d.matched) { if (d.size === 2) bold += step; else italic += step; }
    else if ("open" in item) push(out, { text: "*".repeat(d.size), ...(bold && { bold: true }), ...(italic && { italic: true }) });
  }
  return out;
}

export function parseInline(source: string): Run[] {
  const out: Run[] = [];
  source.split("\n").forEach((line, i) => {
    if (i) push(out, { text: "\n" });
    for (const run of parseLine(line)) push(out, run);
  });
  return out;
}

type Mark = "bold" | "italic";

/** A mark can't start or end on a space (`**word **` is not bold), and never crosses a line. */
function tidy(runs: Run[]): Run[] {
  const chars = runs.flatMap((r) => r.text.split(/(\s+)/).filter(Boolean).map((text) => ({ ...r, text })));
  for (const mark of ["bold", "italic"] as Mark[]) {
    let i = 0;
    while (i < chars.length) {
      if (!chars[i]![mark]) { i++; continue; }
      let end = i;
      while (end < chars.length && chars[end]![mark] && !chars[end]!.text.includes("\n")) end++;
      let from = i, to = end;
      while (from < to && /^\s+$/.test(chars[from]!.text)) from++;
      while (to > from && /^\s+$/.test(chars[to - 1]!.text)) to--;
      const stop = Math.max(end, i + 1);
      for (let j = i; j < stop; j++) if (j < from || j >= to) chars[j] = { ...chars[j]!, [mark]: false };
      i = stop;
    }
  }
  const out: Run[] = [];
  for (const c of chars) push(out, c);
  return out;
}

/** A link we can write down and read back: the label has no `]` and the address no spaces or `)`. */
export const canLink = (label: string) => label.length > 0 && label.length <= 200 && !/[\]\n]/.test(label);
const address = (href: string) => href.replace(/\s/g, "%20").replace(/\)/g, "%29");
const SIGN: Record<Mark, string> = { bold: "**", italic: "*" };

function marked(runs: Run[]): string {
  let out = "";
  const open: Mark[] = [];
  const closeTo = (depth: number) => { while (open.length > depth) out += SIGN[open.pop()!]; };
  runs.forEach((run, i) => {
    const keep = open.findIndex((m) => !run[m]);
    if (keep >= 0) closeTo(keep);
    const opening = (["bold", "italic"] as Mark[]).filter((m) => run[m] && !open.includes(m));
    // the one that lasts longest goes outside, so it isn't closed and reopened half way
    const length = (m: Mark) => { let j = i; while (runs[j]?.[m]) j++; return j - i; };
    for (const m of opening.sort((a, b) => length(b) - length(a))) { out += SIGN[m]; open.push(m); }
    out += run.text;
  });
  closeTo(0);
  return out;
}

export function serializeInline(runs: Run[]): string {
  // group by link first: marks that cover a whole link go outside it, marks inside it go in the label
  const groups: Array<{ href?: string; runs: Run[] }> = [];
  for (const run of tidy(runs)) {
    const g = groups[groups.length - 1];
    if (g && g.href === run.href) g.runs.push(run);
    else groups.push({ href: run.href, runs: [run] });
  }
  const flat: Run[] = [];
  for (const g of groups) {
    const label = g.runs.map((r) => r.text).join("");
    if (!g.href || !/^https?:\/\//i.test(g.href) || !canLink(label)) { flat.push(...g.runs.map(({ href: _, ...r }) => r)); continue; }
    const all = { bold: g.runs.every((r) => r.bold), italic: g.runs.every((r) => r.italic) };
    const inner = g.runs.map((r) => ({ text: r.text, bold: !all.bold && r.bold, italic: !all.italic && r.italic }));
    flat.push({ text: `[${marked(inner)}](${address(g.href)})`, ...all });
  }
  return marked(flat);
}

/** The words without bold and italic signs; links stay written as links. */
export const stripMarks = (source: string) => serializeInline(parseInline(source).map(({ bold: _, italic: __, ...run }) => run));

/** For checks, search and plain-text places: formatting signs removed from the blocks that can carry them. */
export function withoutMarks(type: string, doc: ContentDoc): ContentDoc {
  if (!isRichType(type)) return doc;
  return { ...doc, blocks: doc.blocks.map((b: Block) => (RICH_KINDS.includes(b.kind) && b.text.includes("*") ? { ...b, text: stripMarks(b.text) } : b)) };
}
