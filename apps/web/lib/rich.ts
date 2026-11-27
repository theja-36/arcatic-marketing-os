/** Between a block's stored text and the editor's document. Paragraphs are separated by a blank line. */
import { parseInline, serializeInline, type Run } from "@arcatic/core";

export type Node = { type: string; text?: string; marks?: Array<{ type: string; attrs?: Record<string, unknown> }>; content?: Node[] };

const textNode = (r: Run): Node => {
  const marks = [r.bold && { type: "bold" }, r.italic && { type: "italic" }, r.href && { type: "link", attrs: { href: r.href } }].filter(Boolean) as NonNullable<Node["marks"]>;
  return { type: "text", text: r.text, ...(marks.length && { marks }) };
};

export function toEditorDoc(text: string): Node {
  return {
    type: "doc",
    content: text.split("\n\n").map((paragraph) => {
      const content = paragraph.split("\n").flatMap((line, i) => [...(i ? [{ type: "hardBreak" }] : []), ...parseInline(line).map(textNode)]);
      return { type: "paragraph", ...(content.length && { content }) };
    }),
  };
}

const run = (n: Node): Run => {
  if (n.type === "hardBreak") return { text: "\n" };
  const has = (type: string) => n.marks?.find((m) => m.type === type);
  const href = has("link")?.attrs?.href;
  return { text: n.text ?? "", ...(has("bold") && { bold: true }), ...(has("italic") && { italic: true }), ...(typeof href === "string" && { href }) };
};

export const fromEditorDoc = (doc: Node): string =>
  serializeInline((doc.content ?? []).flatMap((p, i) => [...(i ? [{ text: "\n\n" }] : []), ...(p.content ?? []).map(run)]));
