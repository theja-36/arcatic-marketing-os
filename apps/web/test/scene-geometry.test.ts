import { describe, expect, it } from "vitest";
import { boxFromText, textFrame } from "../lib/scene-geometry";

const story = { width: 1080, height: 1920 };
const button = { x: 0.08, y: 0.76, w: 0.45, h: 0.05, fontSize: 40, fill: "#c0a080" };

describe("moving text on a design", () => {
  it("gets the same box back when nothing moved, with or without a button background", () => {
    for (const layer of [button, { ...button, fill: undefined }]) {
      const box = boxFromText(layer, textFrame(layer, story), story);
      expect(box.x).toBeCloseTo(layer.x, 10);
      expect(box.y).toBeCloseTo(layer.y, 10);
      expect(box.w).toBeCloseTo(layer.w, 10);
    }
  });
  it("moves the button by as much as its text moved", () => {
    const f = textFrame(button, story);
    const box = boxFromText(button, { ...f, top: f.top + 192 }, story);
    expect(box.y).toBeCloseTo(button.y + 0.1, 10);
    expect(box.x).toBeCloseTo(button.x, 10);
  });
  it("keeps a box dragged off the canvas inside what can be saved", () => {
    expect(boxFromText(button, { left: -500, top: 5000, width: 9000 }, story)).toEqual({ x: 0, y: 1, w: 1 });
  });
});
