/**
 * Drawing text on a canvas with a brand font the device may not have: without a fallback list
 * the browser silently uses a Times-like serif, and that is what gets exported.
 */
export const fontStack = (family?: string) => `${family ? `"${family}", ` : ""}"Noto Sans Telugu", "Noto Sans", system-ui, sans-serif`;

/** Families that can't be drawn here (not installed and not loaded by the app). */
export function missingFonts(families: string[], measure: (font: string) => number): string[] {
  const width = (stack: string) => measure(`72px ${stack}`);
  return [...new Set(families.filter(Boolean))].filter((f) => ["monospace", "serif"].every((base) => width(`"${f}", ${base}`) === width(base)));
}

export function canvasMeasure(): (font: string) => number {
  const ctx = document.createElement("canvas").getContext("2d")!;
  return (font) => { ctx.font = font; return ctx.measureText("Order a bag mmmwww iiill 0123456789").width; };
}
