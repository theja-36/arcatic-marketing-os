import type { CSSProperties } from "react";

/** A clay diya with a flickering flame and, at night, a soft glow. */
export function Diya({ x, y, s = 1, delay = 0 }: { x: number; y: number; s?: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <radialGradient id="diya-glow">
          <stop offset="0" stopColor="var(--art-marigold)" style={{ stopOpacity: "var(--art-glow-o)" } as CSSProperties} />
          <stop offset="1" stopColor="var(--art-marigold)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="0" cy="-8" rx="22" ry="18" fill="url(#diya-glow)" />
      <path d="M-9 0h18a9 6 0 0 1-18 0z" fill="var(--art-clay)" />
      <path d="M-9 0h18" stroke="var(--art-clay-2)" strokeWidth="1.4" />
      <path className="art-flame" style={{ "--delay": `${delay}s` } as CSSProperties} d="M0-13c4.5 5.5 4.5 10 0 12-4.5-2-4.5-6.5 0-12z" fill="var(--art-marigold)" />
      <path className="art-flame" style={{ "--delay": `${delay}s` } as CSSProperties} d="M0-8c2 2.5 2 5 0 6-2-1-2-3.5 0-6z" fill="var(--art-paper)" opacity=".85" />
    </g>
  );
}

/** A string of marigolds and mango leaves; sways gently. Spans x1..x2 and sags by `sag`. */
export function Toran({ x1, x2, y, sag = 18, flowers = 7 }: { x1: number; x2: number; y: number; sag?: number; flowers?: number }) {
  const at = (t: number) => ({ x: x1 + (x2 - x1) * t, y: y + 4 * sag * t * (1 - t) });
  const ts = Array.from({ length: flowers }, (_, i) => (i + 0.5) / flowers);
  return (
    <g className="art-sway">
      <path d={`M${x1} ${y}Q${(x1 + x2) / 2} ${y + 2 * sag} ${x2} ${y}`} fill="none" stroke="var(--art-leaf)" strokeWidth="2" />
      {ts.slice(0, -1).map((t, i) => {
        const p = at(t + 0.5 / flowers);
        return <path key={`l${i}`} d={`M${p.x - 3} ${p.y}l${i % 2 ? 2 : -2} 15 ${i % 2 ? 5 : 7}-12z`} fill="var(--art-leaf)" />;
      })}
      {ts.map((t, i) => {
        const p = at(t);
        return (
          <g key={`f${i}`}>
            <circle cx={p.x} cy={p.y} r="6" fill="var(--art-marigold)" />
            <circle cx={p.x} cy={p.y} r="2.6" fill="var(--art-marigold-2)" />
          </g>
        );
      })}
    </g>
  );
}

/** Rice-flour muggu on the ground: dots, then the line draws itself. */
export function GroundMuggu({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill="var(--art-rice)">
        {[[-60, 0], [-30, -10], [-30, 10], [0, -16], [0, 0], [0, 16], [30, -10], [30, 10], [60, 0]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="2.2" />)}
      </g>
      <path className="art-draw" style={{ "--len": 560 } as CSSProperties} d="M-78 0C-78-14-48-24-30-20-14-16-14 6 0 8 14 10 14-16 30-20 48-24 78-14 78 0 78 14 48 24 30 20 14 16 14-6 0-8-14-10-14 16-30 20-48 24-78 14-78 0Z" fill="none" stroke="var(--art-rice)" strokeWidth="2.6" strokeLinecap="round" />
      <path className="art-draw" style={{ "--len": 220, "--delay": "1.6s" } as CSSProperties} d="M-14-18C-6-30 6-30 14-18M-14 18C-6 30 6 30 14 18" fill="none" stroke="var(--art-marigold)" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

/** Sun by day; moon and stars by night. */
function Sky({ w, sunX, sunY, top = 0 }: { w: number; sunX: number; sunY: number; top?: number }) {
  // stars spread over whatever sky is visible, from `top` down to the roofline
  const base = [[0.08, 30], [0.18, 62], [0.3, 22], [0.62, 40], [0.7, 14], [0.92, 54], [0.04, 92]];
  const stars = top < 0 ? [...base, ...base.map(([x, y]) => [((x! * 7) % 1), top + 40 + y! * 2.2]), ...base.map(([x, y]) => [((x! * 3 + 0.4) % 1), top + 150 + y!])] : base;
  return (
    <>
      <g className="art-day transition-opacity duration-700">
        <circle cx={sunX} cy={sunY} r="70" fill="var(--art-sun)" opacity=".22" />
        <circle cx={sunX} cy={sunY} r="44" fill="var(--art-sun)" />
      </g>
      <g className="art-night transition-opacity duration-700">
        <circle cx={sunX} cy={sunY} r="30" fill="var(--art-sun)" />
        <circle cx={sunX + 12} cy={sunY - 8} r="26" fill="var(--art-sky)" />
        {stars.map(([fx, sy], i) => <circle key={i} className="art-twinkle" style={{ "--delay": `${i * 0.45}s` } as CSSProperties} cx={fx! * w} cy={sy} r="1.6" fill="var(--art-star)" />)}
      </g>
    </>
  );
}

/**
 * A shop doorway at festival time: terracotta wall, blue door, marigold toran, signboard, diyas on the steps,
 * a tulsi pot, a steel tumbler of filter coffee, and a muggu that draws itself on the ground.
 * `wide` fills a large hero (sign-in); the default fits a card.
 */
export function DoorstepScene({ wide, tall, className, label = "A shop doorway at festival time: a marigold garland over a blue door, lit diyas on the steps and a muggu drawn on the ground" }: { wide?: boolean; tall?: boolean; className?: string; label?: string }) {
  const W = tall ? 460 : wide ? 720 : 520;
  const cx = W / 2;
  const top = tall ? -300 : 0;   // a tall scene adds sky above the roofline: a toran across the top and kites
  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", background: "var(--art-sky)" }}>
    <svg viewBox={`0 ${top} ${W} ${300 - top}`} preserveAspectRatio="xMidYMax meet" role="img" aria-label={label} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
      <rect x={-W} y={top - 600} width={W * 3} height={1200} fill="var(--art-sky)" />
      <Sky w={W} sunX={W - 92} sunY={tall ? -150 : 70} top={top} />
      {tall && (
        <>
          <Toran x1={-W} x2={W * 2} y={top - 4} sag={44} flowers={30} />
          <g className="art-drift">
            <path d="M70 -170l22 22-22 22-22-22z" fill="var(--accent)" /><path d="M70 -170l22 22h-44z" fill="var(--art-marigold)" />
            <path d="M70 -126c-5 9 5 13 0 22" stroke="var(--accent)" strokeWidth="2" fill="none" />
            <path d="M70 -126C60 -60 30 20 -40 120" stroke="var(--text-subtle)" strokeOpacity=".5" strokeWidth="1.2" fill="none" />
          </g>
          <g className="art-drift" style={{ "--delay": "1.6s" } as CSSProperties}>
            <path d="M150 -96l15 15-15 15-15-15z" fill="var(--art-door)" /><path d="M150 -96l15 15h-30z" fill="var(--art-leaf)" />
            <path d="M150 -66C140 -20 110 40 60 120" stroke="var(--text-subtle)" strokeOpacity=".5" strokeWidth="1.2" fill="none" />
          </g>
        </>
      )}
      <path d={`M${-W} 214Q0 226 ${W * 0.27} 216T${cx} 216 ${W} 210 ${W * 2} 214V600H${-W}z`} fill="var(--art-ground)" />
      {/* wall, signboard, door */}
      <rect x={cx - 110} y="26" width="220" height="190" fill="var(--art-wall)" />
      <rect x={cx - 110} y="26" width="220" height="10" fill="var(--art-wall-2)" />
      <rect x={cx - 84} y="40" width="168" height="22" rx="4" fill="var(--art-paper)" />
      <path d={`M${cx - 62} 51h62M${cx + 10} 51h52`} stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
      <rect x={cx - 64} y="74" width="128" height="142" rx="3" fill="var(--art-wood)" />
      <rect x={cx - 56} y="82" width="54" height="134" fill="var(--art-door)" />
      <rect x={cx + 2} y="82" width="54" height="134" fill="var(--art-door)" />
      {[cx - 47, cx + 11].map((dx) => (
        <g key={dx} fill="none" stroke="var(--art-door-line)" strokeWidth="2">
          <rect x={dx} y="94" width="36" height="52" rx="18" />
          <rect x={dx} y="160" width="36" height="40" rx="3" />
        </g>
      ))}
      <circle cx={cx - 8} cy="152" r="3" fill="var(--art-marigold)" />
      <circle cx={cx + 8} cy="152" r="3" fill="var(--art-marigold)" />
      {/* night: warm light from the door gap */}
      <rect className="art-night transition-opacity duration-700" x={cx - 2} y="82" width="4" height="134" fill="var(--art-marigold)" opacity=".9" />
      <Toran x1={cx - 70} x2={cx + 70} y={74} sag={9} />
      {/* steps */}
      <rect x={cx - 128} y="216" width="256" height="10" fill="var(--art-step)" />
      <rect x={cx - 146} y="226" width="292" height="10" fill="var(--art-step-2)" />
      <Diya x={cx - 120} y={226} delay={0} />
      <Diya x={cx + 120} y={226} delay={0.5} />
      <Diya x={cx - 84} y={216} s={0.9} delay={0.9} />
      <Diya x={cx + 84} y={216} s={0.9} delay={0.3} />
      {/* tulsi pot */}
      <g transform={`translate(${cx - 168} 236)`}>
        <path d="M-14 0h28l-4-24h-20z" fill="var(--art-clay)" />
        <rect x="-16" y="-28" width="32" height="5" rx="2" fill="var(--art-clay-2)" />
        <path d="M0-28c-10-14-4-28 0-32 4 4 10 18 0 32" fill="var(--art-leaf)" />
        <path d="M0-28c-14-6-18-18-16-24 6 2 16 10 16 24" fill="var(--art-leaf-2)" />
        <path d="M0-28c14-6 18-18 16-24-6 2-16 10-16 24" fill="var(--art-leaf-2)" />
      </g>
      {/* filter coffee: tumbler in a dabara, steam rising */}
      <g transform={`translate(${cx + 186} 236)`}>
        <path d="M-12 0h24l-3-26h-18z" fill="var(--art-steel)" />
        <path d="M-12-26h24" stroke="var(--art-steel-2)" strokeWidth="2" />
        <path d="M-20 0h40a20 6 0 0 1-40 0z" fill="var(--art-steel-2)" />
        <path className="art-steam" d="M-4-32c-4-6 4-10 0-16" stroke="var(--art-paper)" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path className="art-steam" style={{ "--delay": "1.2s" } as CSSProperties} d="M6-32c-4-6 4-10 0-16" stroke="var(--art-paper)" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
      <GroundMuggu x={cx} y={268} />
    </svg>
    </div>
  );
}
