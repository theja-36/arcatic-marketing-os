import { describe, expect, it } from "vitest";
import { diffDocs, diffScenes, diffWords, docFrom, type Scene } from "../src/index.js";

const side = (ops: ReturnType<typeof diffWords>, drop: "add" | "del") => ops.filter((s) => s.op !== drop).map((s) => s.text).join("");

describe("word differences", () => {
  it("rebuilds both texts exactly, whatever the white space or script", () => {
    for (const [a, b] of [
      ["Fresh bread every morning.", "Fresh sourdough every Sunday morning."],
      ["line one\n\nline two", "line one\nline 2\n"],
      ["ప్రతి ఉదయం తాజా ఇడ్లీ", "ప్రతి సాయంత్రం తాజా దోశ"],
      ["", "new"],
      ["gone", ""],
    ] as const) {
      const ops = diffWords(a, b);
      expect(side(ops, "add")).toBe(a);
      expect(side(ops, "del")).toBe(b);
    }
  });

  it("marks only the words that changed", () => {
    expect(diffWords("Order the box today", "Order the hamper today")).toEqual([
      { op: "same", text: "Order the " }, { op: "del", text: "box" }, { op: "add", text: "hamper" }, { op: "same", text: " today" },
    ]);
  });

  it("shows a rewritten phrase as one removal and one addition", () => {
    expect(diffWords("We roast on Tuesday morning.", "We roast every other week.").map((s) => s.op)).toEqual(["same", "del", "add"]);
  });

  it("does not compare enormous rewrites word by word", () => {
    const long = (w: string) => Array.from({ length: 3000 }, (_, i) => `${w}${i}`).join(" ");
    const ops = diffWords(long("a"), long("b"));
    expect(side(ops, "add")).toBe(long("a"));
    expect(side(ops, "del")).toBe(long("b"));
  });
});

describe("document differences", () => {
  const before = docFrom([["hook", "Fresh bread"], ["body", "Baked at six."], ["cta", "Order now"]]);

  it("reports changed, added and removed blocks, with removed text where it was", () => {
    const after = { format: 1 as const, blocks: [before.blocks[0]!, { ...before.blocks[2]!, text: "Order today" }, { id: "b4", kind: "hashtags" as const, text: "#bread", origin: "human" as const }] };
    const d = diffDocs(before, after);
    expect(d.blocks.map((b) => [b.id, b.status])).toEqual([["b1", "same"], ["b2", "removed"], ["b3", "changed"], ["b4", "added"]]);
    expect([d.changed, d.added, d.removed, d.moved]).toEqual([1, 1, 1, false]);
  });

  it("says when nothing changed, and when blocks only moved", () => {
    const same = diffDocs(before, before);
    expect([same.changed, same.added, same.removed, same.moved]).toEqual([0, 0, 0, false]);
    expect(diffDocs(before, { format: 1, blocks: [before.blocks[1]!, before.blocks[0]!, before.blocks[2]!] }).moved).toBe(true);
  });
});

describe("design differences", () => {
  const box = { x: 0.1, y: 0.1, w: 0.8, h: 0.2 };
  const scene: Scene = {
    format: 1, preset: "square", width: 1080, height: 1080, template: "bold",
    background: { color: "#102030", imageAssetId: null, overlay: null },
    layers: [
      { id: "h", type: "text", role: "headline", text: "Open Sundays", ...box, fontFamily: "Inter", fontSize: 80, fontWeight: "700", color: "#ffffff", align: "left" },
      { id: "p", type: "image", assetId: "photo-1", ...box, fit: "cover" },
      { id: "r", type: "rect", ...box, fill: "#ff0000", opacity: 1 },
    ],
  };

  it("says nothing about identical designs", () => {
    expect(diffScenes(scene, structuredClone(scene))).toEqual([]);
  });

  it("names each change in words", () => {
    const next = structuredClone(scene);
    next.height = 1350;
    next.background = { color: "#000000", imageAssetId: "bg-1", overlay: null };
    next.layers = [
      { ...next.layers[1]!, assetId: "photo-2" } as Scene["layers"][number],
      { ...next.layers[0]!, text: "Open every Sunday", y: 0.3 } as Scene["layers"][number],
    ];
    expect(diffScenes(scene, next)).toEqual([
      "Size changed from 1080×1080 to 1080×1350.",
      "Background colour changed from #102030 to #000000.",
      "Background picture added.",
      "Picture replaced.",
      "Headline changed from “Open Sundays” to “Open every Sunday”.",
      "Headline moved or resized.",
      "Shape removed.",
      "Stacking order changed.",
    ]);
  });
});
