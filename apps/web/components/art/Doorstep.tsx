/**
 * The mascot and the hero scene, "ink and paper" style (2026-12-04).
 * The mascot is a yellow speech bubble with a face: posts are speech, and it talks for the brand.
 * The file keeps its old name and `DoorstepScene` export so callers don't change.
 */

type Mood = "happy" | "calm" | "oops" | "sleepy" | "wow";

/** The mascot on its own, in a 140×110 box. Bobs and blinks (both stop under reduced motion). */
export function Mascot({ mood = "happy", lines = true, x = 0, y = 0, s = 1 }: { mood?: Mood; lines?: boolean; x?: number; y?: number; s?: number }) {
  const ink = "#141414";
  const mouth = {
    happy: <path d="M56 58q9 7 18 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />,
    calm: <path d="M58 59h14" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />,
    oops: <ellipse cx="65" cy="60" rx="4" ry="5" fill={ink} />,
    sleepy: <path d="M58 60q7-4 14 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />,
    wow: <ellipse cx="65" cy="60" rx="5.5" ry="6.5" fill={ink} />,
  }[mood];
  const eyes = mood === "sleepy"
    ? <path d="M47 45q5 3 10 0M73 45q5 3 10 0" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
    : <g className="art-blink"><ellipse cx="52" cy="44" rx="4" ry="5.5" fill={ink} /><ellipse cx="78" cy="44" rx="4" ry="5.5" fill={ink} /></g>;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="art-bob">
        <path d="M28 18h72a14 14 0 0 1 14 14v30a14 14 0 0 1-14 14H62l-18 16v-16H28a14 14 0 0 1-14-14V32a14 14 0 0 1 14-14z" fill="var(--hl)" stroke="var(--ink)" strokeWidth="2.4" strokeLinejoin="round" />
        {eyes}
        {mouth}
        {mood === "oops" && <path d="M104 22q6-8 4-16" fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" />}
        {lines && mood !== "sleepy" && mood !== "oops" && <path d="M120 38l12-8M122 50h14M120 62l11 8" fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" />}
        {mood === "sleepy" && <text x="112" y="22" fill="var(--ink)" fontSize="16" fontWeight="700" fontFamily="var(--font-display)">z</text>}
      </g>
    </g>
  );
}

/** Kept for old imports; the festival pieces are gone. */
export const Diya = (_: { x: number; y: number; s?: number; delay?: number }) => null;
export const Toran = (_: { x1: number; x2: number; y: number; sag?: number; flowers?: number }) => null;
export const GroundMuggu = (_: { x: number; y: number; s?: number }) => null;

/**
 * Hero scene: the mascot with a few posts floating around it in speech bubbles, in English and Telugu.
 * `tall` is the full-height sign-in panel; the default fits a card.
 */
export function DoorstepScene({ wide, tall, className, label = "The Arcatic mascot, a yellow speech bubble with a smiling face, surrounded by sample posts" }: { wide?: boolean; tall?: boolean; className?: string; label?: string }) {
  const W = tall ? 460 : wide ? 720 : 520;
  const H = tall ? 620 : 300;
  const cx = W / 2;
  const my = tall ? 250 : 92;
  const bubble = (x: number, y: number, w: number, text: string, tail: "l" | "r", accent?: boolean) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height="40" rx="12" fill={accent ? "var(--accent)" : "var(--surface)"} stroke="var(--ink)" strokeWidth="1.8" />
      <path d={tail === "l" ? "M18 39l-6 12 16-12" : `M${w - 18} 39l6 12-16-12`} fill={accent ? "var(--accent)" : "var(--surface)"} stroke="var(--ink)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d={tail === "l" ? "M14 38.5h14" : `M${w - 28} 38.5h14`} stroke={accent ? "var(--accent)" : "var(--surface)"} strokeWidth="3" />
      <text x="14" y="25" fontSize="13" fontWeight="600" fill={accent ? "#141414" : "var(--text)"} fontFamily="var(--font-sans)">{text}</text>
    </g>
  );
  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", background: "var(--surface-2)" }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        {/* faint halftone dots: the one comic texture */}
        <defs>
          <pattern id="halftone" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="var(--ink)" opacity=".09" /></pattern>
        </defs>
        <rect width={W} height={H} fill="url(#halftone)" />
        {tall ? (
          <>
            {bubble(36, 70, 214, "Freshly roasted. Shipped today.", "l")}
            {bubble(W - 236, 140, 200, "ఈ వారం కొత్త ఆఫర్", "r", true)}
            <Mascot x={cx - 140} y={my} s={2} />
            {bubble(48, 500, 190, "Approved by Priya", "l")}
            {bubble(W - 214, 456, 178, "Sat 10:00 · Instagram", "r")}
          </>
        ) : (
          <>
            <Mascot x={cx - 105} y={my - 40} s={1.5} />
            {bubble(cx - 230, 40, 150, "Posted on Instagram", "r")}
            {bubble(cx + 92, 206, 150, "3 drafts waiting", "l", true)}
          </>
        )}
      </svg>
    </div>
  );
}
