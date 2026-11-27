import { describe, expect, it } from "vitest";
import { SIZE_PRESETS, TEMPLATE_FIELDS, layoutScene, layoutsFor, validateScene, type SizePreset } from "../src/content/visual.js";

const brand = { colors: [{ hex: "#3b2a20", role: "primary" }, { hex: "#c8a27a", role: "secondary" }], fonts: [{ family: "Fraunces", role: "heading" }] };
const copy = { headline: "Roast day is Tuesday", subhead: "Fresh beans leave the roaster the same morning.", cta: "Order a bag" };
const all = (Object.keys(SIZE_PRESETS) as SizePreset[]).flatMap((preset) => layoutsFor(preset).map((template) => ({ template, preset })));

describe("a graphic started by hand", () => {
  it.each(all)("$template at $preset starts with no errors to fix", ({ template, preset }) => {
    const scene = layoutScene({ template, preset, copy, brand, imageAssetId: TEMPLATE_FIELDS[template].photo ? "00000000-0000-4000-8000-000000000001" : null });
    expect(validateScene(scene, brand).issues.filter((i) => i.severity === "error")).toEqual([]);
  });

  it("checks the words on the design against the brand's banned words", () => {
    const scene = layoutScene({ template: "bold-headline", preset: "instagram-square", copy: { headline: "The cheapest beans in town" }, brand });
    const r = validateScene(scene, brand, { bannedWords: ["cheapest"] });
    expect(r.passed).toBe(false);
    expect(r.issues).toContainEqual(expect.objectContaining({ code: "banned_word", severity: "error", layerId: "headline" }));
    expect(validateScene(scene, brand, { bannedWords: ["cheap"] }).passed).toBe(true);
  });
});

describe("a sticker", () => {
  it("is a round shape on a transparent canvas with all its words, whatever layout was asked for", () => {
    const scene = layoutScene({ template: "bold-headline", preset: "sticker", copy: { headline: "Fresh today" }, brand });
    expect(scene.template).toBe("profile-badge");
    expect(scene.background.transparent).toBe(true);
    expect(scene.layers[0]).toMatchObject({ type: "rect", radius: 1 });
    expect(scene.layers.find((l) => l.type === "text")).toMatchObject({ text: "Fresh today" });
    expect(validateScene(scene, brand).issues.filter((i) => i.severity === "error")).toEqual([]);
  });
});
