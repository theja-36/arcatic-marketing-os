import { describe, expect, it } from "vitest";
import { fromEditorDoc, toEditorDoc } from "../lib/rich";

describe("block text in the editor", () => {
  it("comes back exactly as it went in", () => {
    for (const text of ["", "plain", "one\n\ntwo\nthree", "a\n\n\n\nb", "a\n\n\nb", "trailing\n", "**bold** and *italic* [link](https://a.example)", "**హైదరాబాద్**లో తాజా రొట్టెలు", "Price* and shipping*  with  two spaces"]) {
      expect(fromEditorDoc(toEditorDoc(text)), JSON.stringify(text)).toBe(text);
    }
  });

  it("turns marks into the editor's own", () => {
    expect(toEditorDoc("**a**").content![0]!.content).toEqual([{ type: "text", text: "a", marks: [{ type: "bold" }] }]);
  });
});
