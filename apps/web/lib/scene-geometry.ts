/**
 * Where a scene's text sits on the canvas, and back again. A text with a background pill (a button)
 * is inset inside its box, so the way back has to undo the inset or the box drifts on every save.
 */
type TextBox = { x: number; y: number; w: number; h: number; fontSize: number; fill?: string | undefined };
type Size = { width: number; height: number };

const inset = (l: TextBox, s: Size) => {
  const h = l.h * s.height;
  return l.fill ? { x: h * 0.3, y: (h - l.fontSize * 1.15) / 2 } : { x: 0, y: 0 };
};
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function textFrame(l: TextBox, s: Size) {
  const i = inset(l, s);
  return { left: l.x * s.width + i.x, top: l.y * s.height + i.y, width: l.w * s.width - 2 * i.x };
}

/** The layer's box after the text on the canvas was moved or its width changed. */
export function boxFromText(l: TextBox, o: { left: number; top: number; width: number }, s: Size) {
  const i = inset(l, s);
  return { x: clamp((o.left - i.x) / s.width), y: clamp((o.top - i.y) / s.height), w: clamp((o.width + 2 * i.x) / s.width) };
}
