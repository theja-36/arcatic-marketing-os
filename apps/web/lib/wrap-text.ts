/** The pieces a word too wide for its box may be cut into: whole characters as a reader sees them. */
function graphemes(word: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: new () => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  return Segmenter ? Array.from(new Segmenter().segment(word), (x) => x.segment) : Array.from(word);
}

/** Lines no wider than `maxWidth`, broken between words; a longer word (or a script written without spaces) is cut inside. */
export function wrap(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, maxWidth: number): string[] {
  const fits = (s: string) => ctx.measureText(s).width <= maxWidth;
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) { line = next; continue; }
      if (line) lines.push(line);
      line = "";
      if (fits(word)) { line = word; continue; }
      for (const g of graphemes(word)) {
        if (line && !fits(line + g)) { lines.push(line); line = g; }
        else line += g;
      }
    }
    lines.push(line);
  }
  return lines;
}
