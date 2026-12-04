import type { CSSProperties, ReactNode } from "react";
import { Diya, GroundMuggu } from "./Doorstep";

/**
 * Spot illustrations for empty states and page headers, all from the same festival street, drawn flat in the
 * --art-* palette (so they turn into night scenes in the dark theme). Each one is 200×140 and says what the place
 * is for: kites for campaigns, a hanging calendar for the calendar, chai tumblers for community, and so on.
 */
const d = (s: number): CSSProperties => ({ "--delay": `${s}s` }) as CSSProperties;
const Ground = ({ rx = 72 }: { rx?: number }) => <ellipse cx="100" cy="128" rx={rx} ry="7" fill="var(--art-ground)" />;
const Flower = ({ x, y, r = 6 }: { x: number; y: number; r?: number }) => (
  <g><circle cx={x} cy={y} r={r} fill="var(--art-marigold)" /><circle cx={x} cy={y} r={r * 0.42} fill="var(--art-marigold-2)" /></g>
);
const Steam = ({ x, y }: { x: number; y: number }) => (
  <g stroke="var(--art-steel-2)" strokeWidth="2" fill="none" strokeLinecap="round">
    <path className="art-steam" d={`M${x - 4} ${y}c-4-6 4-10 0-16`} />
    <path className="art-steam" style={d(1.1)} d={`M${x + 5} ${y}c-4-6 4-10 0-16`} />
  </g>
);

const spots = {
  /** Campaigns: two Sankranti kites on long strings */
  kites: (
    <>
      <Ground rx={50} />
      <path d="M40 126C60 100 70 90 84 62" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.2" fill="none" />
      <path d="M44 126C80 110 110 96 136 52" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.2" fill="none" />
      <g className="art-drift">
        <path d="M84 30l22 22-22 22-22-22z" fill="var(--accent)" />
        <path d="M84 30l22 22H62z" fill="var(--art-marigold)" />
        <path d="M84 30v44M62 52h44" stroke="var(--art-paper)" strokeWidth="1.2" opacity=".7" />
        <path d="M84 74c-4 8 4 12 0 20" stroke="var(--accent)" strokeWidth="2" fill="none" />
        <path d="M80 82l4 2 4-2-4-2z M80 90l4 2 4-2-4-2z" fill="var(--art-marigold)" />
      </g>
      <g className="art-drift" style={d(1.4)}>
        <path d="M136 14l18 18-18 18-18-18z" fill="var(--art-door)" />
        <path d="M136 14l18 18h-36z" fill="var(--art-leaf)" />
        <path d="M136 50c-3 6 3 10 0 16" stroke="var(--art-door)" strokeWidth="2" fill="none" />
      </g>
      <path d="M36 118h12l-2 8h-8z" fill="var(--art-clay)" />
    </>
  ),
  /** Knowledge: an open notebook with a marigold ribbon and a pencil */
  notebook: (
    <>
      <Ground />
      <path d="M100 40c-22-8-44-8-62-2v80c18-6 40-6 62 2z" fill="var(--art-paper)" />
      <path d="M100 40c22-8 44-8 62-2v80c-18-6-40-6-62 2z" fill="var(--art-paper)" />
      <path d="M100 40v80" stroke="var(--art-step-2)" strokeWidth="2" />
      <path d="M38 118c18-6 40-6 62 2 22-8 44-8 62-2v4c-18-6-40-6-62 2-22-8-44-8-62-2z" fill="var(--art-step-2)" />
      <g stroke="var(--art-door-line)" strokeWidth="2.4" strokeLinecap="round" opacity=".7">
        <path d="M50 56h36M50 68h40M50 80h30M50 92h38" />
        <path d="M114 56h34M114 68h26" />
      </g>
      <path d="M114 82c6-6 12 6 18 0s12 6 18 0" stroke="var(--accent)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M140 38v34l6-6 6 6V38z" fill="var(--art-marigold)" />
      <g transform="rotate(-28 150 104)"><rect x="118" y="100" width="54" height="8" rx="2" fill="var(--art-marigold)" /><path d="M172 100l10 4-10 4z" fill="var(--art-step-2)" /><rect x="112" y="100" width="8" height="8" rx="2" fill="var(--accent)" /></g>
    </>
  ),
  /** Studio: a hand-painted signboard on an easel, a brush and paint pots */
  signboard: (
    <>
      <Ground />
      <path d="M64 126l22-96M136 126l-22-96" stroke="var(--art-wood)" strokeWidth="5" strokeLinecap="round" />
      <rect x="46" y="34" width="108" height="66" rx="6" fill="var(--art-paper)" />
      <rect x="46" y="34" width="108" height="66" rx="6" fill="none" stroke="var(--art-wood)" strokeWidth="3" />
      <path className="art-draw" style={{ "--len": 120, "--delay": ".4s" } as CSSProperties} d="M62 56c10-8 20 8 30 0s20 8 30 0" stroke="var(--accent)" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M62 78h44" stroke="var(--art-door)" strokeWidth="5" strokeLinecap="round" />
      <path d="M114 78h22" stroke="var(--art-leaf)" strokeWidth="5" strokeLinecap="round" />
      <Flower x={140} y={50} r={7} />
      <g transform="translate(150 112)"><path d="M-10 0h20l-2 14h-16z" fill="var(--art-door)" /><ellipse cx="0" cy="0" rx="10" ry="3" fill="var(--art-door-line)" /></g>
      <g transform="translate(40 116)"><path d="M-9 0h18l-2 10h-14z" fill="var(--accent)" /><ellipse cx="0" cy="0" rx="9" ry="3" fill="var(--art-marigold-2)" /></g>
      <g transform="rotate(30 166 96)"><rect x="160" y="70" width="5" height="36" rx="2" fill="var(--art-wood)" /><path d="M160 70h5l2-10h-9z" fill="var(--accent)" /></g>
    </>
  ),
  /** Calendar: a wall calendar on a nail, one day circled in marigold */
  calendar: (
    <>
      <circle cx="100" cy="16" r="3" fill="var(--art-ink)" opacity=".5" />
      <g className="art-sway" style={{ transformOrigin: "100px 16px" } as CSSProperties}>
        <path d="M100 16L70 34M100 16l30 18" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.4" />
        <rect x="50" y="30" width="100" height="94" rx="6" fill="var(--art-paper)" />
        <rect x="50" y="30" width="100" height="24" rx="6" fill="var(--accent)" />
        <rect x="50" y="46" width="100" height="8" fill="var(--accent)" />
        <circle cx="74" cy="34" r="3" fill="var(--art-paper)" /><circle cx="126" cy="34" r="3" fill="var(--art-paper)" />
        <g fill="var(--art-step-2)">
          {[0, 1, 2, 3, 4].flatMap((c) => [0, 1, 2, 3].map((r) => <rect key={`${c}${r}`} x={60 + c * 17} y={62 + r * 14} width="11" height="8" rx="2" />))}
        </g>
        <circle className="art-draw" style={{ "--len": 70, "--delay": ".6s" } as CSSProperties} cx="99.5" cy="80" r="10" fill="none" stroke="var(--art-marigold)" strokeWidth="2.6" />
      </g>
    </>
  ),
  /** Review: a page of copy with an approval stamp */
  stamp: (
    <>
      <Ground />
      <rect x="50" y="22" width="90" height="104" rx="6" fill="var(--art-paper)" transform="rotate(-4 95 74)" />
      <g stroke="var(--art-step-2)" strokeWidth="3" strokeLinecap="round" transform="rotate(-4 95 74)">
        <path d="M64 42h50M64 54h60M64 66h44M64 78h56" />
      </g>
      <g className="pop" style={{ animationDelay: ".5s" }}>
        <circle cx="116" cy="96" r="20" fill="none" stroke="var(--art-leaf)" strokeWidth="3" />
        <circle cx="116" cy="96" r="15" fill="none" stroke="var(--art-leaf)" strokeWidth="1.4" />
        <path d="M107 96l6 6 11-12" stroke="var(--art-leaf)" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="rotate(18 160 60)"><rect x="150" y="56" width="20" height="10" rx="2" fill="var(--art-wood)" /><rect x="156" y="36" width="8" height="22" rx="4" fill="var(--art-wood)" /><circle cx="160" cy="34" r="8" fill="var(--accent)" /></g>
    </>
  ),
  /** Community: two tumblers of chai and a conversation */
  chai: (
    <>
      <Ground />
      <rect x="28" y="16" width="70" height="34" rx="12" fill="var(--art-paper)" />
      <path d="M44 50l-6 12 16-12z" fill="var(--art-paper)" />
      <g fill="var(--art-step-2)"><circle cx="50" cy="33" r="3.5" className="art-twinkle" /><circle cx="63" cy="33" r="3.5" className="art-twinkle" style={d(.4)} /><circle cx="76" cy="33" r="3.5" className="art-twinkle" style={d(.8)} /></g>
      <rect x="110" y="30" width="62" height="28" rx="11" fill="var(--accent)" />
      <path d="M156 58l6 10-16-10z" fill="var(--accent)" />
      <path d="M124 44h34" stroke="var(--art-paper)" strokeWidth="3" strokeLinecap="round" />
      {[78, 122].map((x, i) => (
        <g key={x} transform={`translate(${x} 126)`}>
          <path d="M-12 0h24l-3-30h-18z" fill="var(--art-steel)" />
          <path d="M-12-30h24" stroke="var(--art-steel-2)" strokeWidth="2" />
          <path d="M-11-22h22l-1-6h-20z" fill="var(--art-clay)" opacity=".75" />
          <Steam x={i ? 2 : -2} y={-36} />
        </g>
      ))}
    </>
  ),
  /** Insights: a plant whose leaves climb like a rising line */
  plant: (
    <>
      <Ground />
      <g fill="var(--art-step-2)"><rect x="128" y="96" width="12" height="28" rx="3" /><rect x="146" y="80" width="12" height="44" rx="3" /><rect x="164" y="60" width="12" height="64" rx="3" fill="var(--accent)" /></g>
      <path d="M70 124h40l-5-34H75z" fill="var(--art-clay)" />
      <rect x="70" y="86" width="40" height="7" rx="3" fill="var(--art-clay-2)" />
      <path className="art-draw" style={{ "--len": 90, "--delay": ".2s" } as CSSProperties} d="M90 86C90 70 86 56 96 30" stroke="var(--art-leaf)" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M89 74c-14 0-22-8-22-16 12 0 22 6 22 16z" fill="var(--art-leaf-2)" />
      <path d="M91 60c12-2 20-10 20-18-12 0-20 8-20 18z" fill="var(--art-leaf)" />
      <path d="M94 42c-10-4-14-12-12-18 8 2 14 8 12 18z" fill="var(--art-leaf-2)" />
      <Flower x={96} y={28} r={6} />
    </>
  ),
  /** Media: photos pegged on a string between two posts */
  photos: (
    <>
      <Ground />
      <path d="M24 124V26M176 124V26" stroke="var(--art-wood)" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 32Q100 58 176 32" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.4" fill="none" />
      {[[52, 40, -6, "var(--accent)"], [100, 48, 2, "var(--art-door)"], [148, 40, 7, "var(--art-leaf)"]].map(([x, y, r, c], i) => (
        <g key={i} className="art-sway" style={{ ...d(i * 0.7), transformOrigin: `${x}px ${y}px` } as CSSProperties}>
          <g transform={`rotate(${r} ${x} ${y})`}>
            <rect x={(x as number) - 20} y={(y as number) + 4} width="40" height="46" rx="3" fill="var(--art-paper)" />
            <rect x={(x as number) - 16} y={(y as number) + 8} width="32" height="28" rx="2" fill={c as string} />
            <circle cx={(x as number) + 6} cy={(y as number) + 16} r="4" fill="var(--art-marigold)" />
            <path d={`M${(x as number) - 16} ${(y as number) + 36}l10-10 8 6 6-5 8 9z`} fill="var(--art-paper)" opacity=".55" />
            <rect x={(x as number) - 3} y={(y as number) - 2} width="6" height="12" rx="1.5" fill="var(--art-wood)" />
          </g>
        </g>
      ))}
    </>
  ),
  /** Services: a steel tiffin carrier, packed and warm */
  tiffin: (
    <>
      <Ground rx={56} />
      <path d="M78 26c0-14 44-14 44 0" stroke="var(--art-steel-2)" strokeWidth="5" fill="none" />
      <path d="M76 28v94M124 28v94" stroke="var(--art-steel-2)" strokeWidth="4" />
      {[34, 62, 90].map((y, i) => (
        <g key={y}>
          <rect x="72" y={y} width="56" height="26" rx="5" fill="var(--art-steel)" />
          <rect x="72" y={y + 20} width="56" height="6" rx="3" fill="var(--art-steel-2)" />
          {i === 1 && <rect x="72" y={y + 9} width="56" height="5" fill="var(--accent)" opacity=".85" />}
        </g>
      ))}
      <ellipse cx="100" cy="34" rx="28" ry="4" fill="var(--art-steel-2)" />
      <Steam x={100} y={22} />
      <Flower x={140} y={116} r={5} /><Flower x={152} y={122} r={4} />
    </>
  ),
  /** Brand: a painter's palette of the brand's colours */
  palette: (
    <>
      <Ground />
      <path d="M100 30c40 0 66 22 66 46 0 18-16 24-28 22-10-2-14 4-12 12 2 10-6 16-24 16-40 0-68-22-68-50s26-46 66-46z" fill="var(--art-paper)" />
      <circle cx="120" cy="104" r="8" fill="var(--art-sky)" />
      <circle cx="70" cy="58" r="11" fill="var(--accent)" />
      <circle cx="102" cy="48" r="11" fill="var(--art-marigold)" />
      <circle cx="136" cy="58" r="11" fill="var(--art-door)" />
      <circle cx="62" cy="90" r="11" fill="var(--art-leaf)" />
      <circle cx="92" cy="98" r="9" fill="var(--art-clay)" />
      <g transform="rotate(-38 150 40)"><rect x="146" y="10" width="7" height="64" rx="3" fill="var(--art-wood)" /><path d="M146 10h7l3-14h-13z" fill="var(--art-marigold)" /></g>
    </>
  ),
  /** Videos: a clapperboard and a reel */
  clapper: (
    <>
      <Ground />
      <rect x="46" y="58" width="92" height="64" rx="6" fill="var(--art-ink)" />
      <g className="art-sway" style={{ transformOrigin: "46px 56px", animationDuration: "3s" } as CSSProperties}>
        <rect x="46" y="38" width="92" height="18" rx="3" fill="var(--art-paper)" transform="rotate(-8 46 56)" />
        <g fill="var(--accent)" transform="rotate(-8 46 56)">{[52, 74, 96, 118].map((x) => <path key={x} d={`M${x} 38h12l-10 18h-12z`} />)}</g>
      </g>
      <path d="M60 78h56M60 92h40" stroke="var(--art-paper)" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" />
      <path d="M118 96l14 9-14 9z" fill="var(--art-marigold)" />
      <circle cx="160" cy="104" r="18" fill="var(--art-door)" />
      <g fill="var(--art-sky)">{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={160 + 9 * Math.cos((a * Math.PI) / 180)} cy={104 + 9 * Math.sin((a * Math.PI) / 180)} r="3.4" />)}</g>
    </>
  ),
  /** Projects: folders tied with red thread */
  folders: (
    <>
      <Ground />
      <path d="M44 50h40l8 8h64v62H44z" fill="var(--art-marigold-2)" />
      <path d="M50 42h40l8 8h58v62H50z" fill="var(--art-marigold)" />
      <rect x="56" y="58" width="96" height="58" rx="3" fill="var(--art-paper)" />
      <path d="M68 74h56M68 86h40" stroke="var(--art-step-2)" strokeWidth="3" strokeLinecap="round" />
      <path d="M44 96h112" stroke="var(--accent)" strokeWidth="3" />
      <path d="M100 96c-10-10-18-2-10 4M100 96c10-10 18-2 10 4M100 96l-8 14M100 96l8 14" stroke="var(--accent)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>
  ),
  /** Ads: a cone loudspeaker on a pole, sound going out */
  speaker: (
    <>
      <Ground rx={40} />
      <path d="M70 126V44" stroke="var(--art-steel-2)" strokeWidth="5" strokeLinecap="round" />
      <path d="M70 54l50-24v52z" fill="var(--art-steel)" />
      <path d="M60 46h14v16H60z" fill="var(--art-steel-2)" />
      <ellipse cx="120" cy="56" rx="6" ry="26" fill="var(--accent)" />
      <g stroke="var(--art-marigold)" strokeWidth="3" fill="none" strokeLinecap="round">
        <path className="art-twinkle" d="M136 44c6 8 6 16 0 24" />
        <path className="art-twinkle" style={d(.4)} d="M148 36c10 12 10 28 0 40" />
        <path className="art-twinkle" style={d(.8)} d="M160 28c14 16 14 40 0 56" />
      </g>
      <Flower x={70} y={40} r={6} />
    </>
  ),
  /** SEO: a magnifying glass over a muggu */
  magnifier: (
    <>
      <Ground />
      <g transform="translate(-10 -6)"><GroundMuggu x={100} y={92} s={0.62} /></g>
      <circle cx="112" cy="70" r="30" fill="var(--art-sky)" opacity=".55" />
      <circle cx="112" cy="70" r="30" fill="none" stroke="var(--art-wood)" strokeWidth="7" />
      <path d="M134 92l26 26" stroke="var(--art-wood)" strokeWidth="11" strokeLinecap="round" />
      <path d="M98 56c4-6 12-8 18-6" stroke="var(--art-paper)" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>
  ),
  /** Channels and integrations: two tin-can phones on a string */
  tincans: (
    <>
      <Ground />
      <path d="M62 70Q100 104 138 70" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.6" fill="none" />
      <g transform="rotate(-14 48 80)"><rect x="30" y="56" width="34" height="48" rx="4" fill="var(--art-steel)" /><path d="M30 64h34M30 96h34" stroke="var(--art-steel-2)" strokeWidth="2" /><rect x="30" y="72" width="34" height="14" fill="var(--accent)" /></g>
      <g transform="rotate(14 152 80)"><rect x="136" y="56" width="34" height="48" rx="4" fill="var(--art-steel)" /><path d="M136 64h34M136 96h34" stroke="var(--art-steel-2)" strokeWidth="2" /><rect x="136" y="72" width="34" height="14" fill="var(--art-door)" /></g>
      <g fill="var(--art-marigold)"><circle className="art-twinkle" cx="88" cy="74" r="3" /><circle className="art-twinkle" style={d(.5)} cx="100" cy="80" r="3" /><circle className="art-twinkle" style={d(1)} cx="112" cy="74" r="3" /></g>
    </>
  ),
  /** Activity: a kettle on the stove, work underway */
  kettle: (
    <>
      <Ground />
      <rect x="54" y="104" width="92" height="20" rx="4" fill="var(--art-steel-2)" />
      <g fill="var(--art-marigold)"><path className="art-flame" d="M84 104c3-6 6-6 6 0z" /><path className="art-flame" style={d(.3)} d="M96 104c3-7 7-7 7 0z" /><path className="art-flame" style={d(.6)} d="M110 104c3-6 6-6 6 0z" /></g>
      <path d="M68 98c0-26 16-38 32-38s32 12 32 38z" fill="var(--art-steel)" />
      <path d="M132 80l20-12-4 10-14 10z" fill="var(--art-steel)" />
      <path d="M82 62c0-16 36-16 36 0" stroke="var(--art-wood)" strokeWidth="5" fill="none" />
      <rect x="94" y="52" width="12" height="8" rx="3" fill="var(--accent)" />
      <path d="M72 88h56" stroke="var(--accent)" strokeWidth="4" />
      <Steam x={150} y={62} />
    </>
  ),
  /** Billing and credits: a clay hundi with coins */
  hundi: (
    <>
      <Ground />
      <path d="M100 34c34 0 50 24 50 50s-20 40-50 40-50-14-50-40 16-50 50-50z" fill="var(--art-clay)" />
      <path d="M78 36h44v-8a22 6 0 0 0-44 0z" fill="var(--art-clay-2)" />
      <rect x="86" y="44" width="28" height="5" rx="2.5" fill="var(--art-wood)" />
      <path d="M58 82c20 8 64 8 84 0" stroke="var(--art-marigold)" strokeWidth="3" fill="none" />
      <path d="M64 94c18 6 54 6 72 0" stroke="var(--art-paper)" strokeOpacity=".5" strokeWidth="2" fill="none" />
      <g className="art-drift"><circle cx="100" cy="18" r="9" fill="var(--art-marigold)" /><circle cx="100" cy="18" r="5" fill="none" stroke="var(--art-marigold-2)" strokeWidth="1.6" /></g>
      {[[150, 120], [162, 114], [158, 124]].map(([x, y]) => <g key={`${x}${y}`}><ellipse cx={x} cy={y} rx="9" ry="4" fill="var(--art-marigold-2)" /><ellipse cx={x} cy={y! - 2} rx="9" ry="4" fill="var(--art-marigold)" /></g>)}
    </>
  ),
  /** Team: chappals left at the door, so people are inside */
  chappals: (
    <>
      <rect x="44" y="98" width="112" height="28" rx="5" fill="var(--accent)" opacity=".85" />
      <path d="M50 104h100M50 120h100" stroke="var(--art-marigold)" strokeWidth="2" strokeDasharray="4 4" />
      {[[62, "var(--art-wood)"], [96, "var(--art-door)"], [130, "var(--art-leaf)"]].map(([x, c], i) => (
        <g key={i} transform={`translate(${x} 62) rotate(${i === 1 ? 4 : -6})`}>
          {[0, 15].map((dx) => (
            <g key={dx}><rect x={dx - 6} y="0" width="12" height="30" rx="6" fill={c as string} /><path d={`M${dx - 5} 10c3 4 7 4 10 0`} stroke="var(--art-marigold)" strokeWidth="2.4" fill="none" /></g>
          ))}
        </g>
      ))}
      <Flower x={100} y={42} r={7} />
    </>
  ),
  /** API keys: a brass key with a paper tag */
  key: (
    <>
      <Ground rx={58} />
      <g className="art-sway" style={{ transformOrigin: "70px 30px" } as CSSProperties}>
        <circle cx="70" cy="30" r="8" fill="none" stroke="var(--art-steel-2)" strokeWidth="3" />
        <circle cx="70" cy="56" r="18" fill="var(--art-marigold)" />
        <circle cx="70" cy="56" r="7" fill="var(--art-sky)" />
        <rect x="66" y="72" width="8" height="46" rx="3" fill="var(--art-marigold)" />
        <path d="M74 98h10v6h-10zM74 110h14v6H74z" fill="var(--art-marigold)" />
      </g>
      <g transform="rotate(10 128 70)"><path d="M108 52h44v40h-44l-10-20z" fill="var(--art-paper)" /><circle cx="108" cy="72" r="3" fill="var(--art-ground-2)" /><path d="M118 66h26M118 78h18" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" /></g>
    </>
  ),
  /** Audit log: a red khata ledger and a pen */
  ledger: (
    <>
      <Ground />
      <rect x="54" y="26" width="84" height="98" rx="6" fill="var(--accent)" />
      <rect x="54" y="26" width="12" height="98" rx="4" fill="var(--art-clay-2)" />
      <rect x="80" y="44" width="44" height="20" rx="3" fill="var(--art-paper)" />
      <path d="M88 54h28" stroke="var(--art-wood)" strokeWidth="3" strokeLinecap="round" />
      <path d="M66 104h72" stroke="var(--art-marigold)" strokeWidth="3" />
      <path d="M66 112h72" stroke="var(--art-marigold)" strokeWidth="1.4" />
      <g transform="rotate(-36 150 80)"><rect x="146" y="40" width="8" height="70" rx="3" fill="var(--art-door)" /><path d="M146 110h8l-4 10z" fill="var(--art-ink)" /></g>
    </>
  ),
  /** Repurpose: one diya lighting many */
  lamps: (
    <>
      <Ground rx={84} />
      <path className="art-draw" style={{ "--len": 220, "--delay": ".2s" } as CSSProperties} d="M44 96C70 70 90 70 100 96 110 70 130 70 156 96" stroke="var(--art-marigold)" strokeWidth="1.6" strokeDasharray="3 4" fill="none" opacity=".7" />
      <Diya x={100} y={112} s={1.6} />
      <Diya x={44} y={118} s={1.1} delay={0.4} />
      <Diya x={72} y={122} s={1.1} delay={0.8} />
      <Diya x={128} y={122} s={1.1} delay={0.2} />
      <Diya x={156} y={118} s={1.1} delay={0.6} />
    </>
  ),
  /** Welcome / set-up: an open door with light falling out and a toran above */
  door: (
    <>
      <path d="M58 126l-26 4h136l-26-4z" fill="var(--art-marigold)" opacity=".28" />
      <rect x="58" y="20" width="84" height="106" fill="var(--art-wood)" />
      <rect x="64" y="26" width="72" height="100" fill="var(--art-marigold)" opacity=".85" />
      <path d="M64 26l-26 10v96l26-6z" fill="var(--art-door)" />
      <path d="M48 46v66" stroke="var(--art-door-line)" strokeWidth="2" />
      <path d="M58 22Q100 36 142 22" stroke="var(--art-leaf)" strokeWidth="2" fill="none" />
      {[66, 82, 100, 118, 134].map((x, i) => <Flower key={x} x={x} y={24 + (i === 2 ? 7 : i % 4 ? 5 : 2)} r={5} />)}
      <Ground rx={80} />
    </>
  ),
  /** Strategy: a folded map with a dotted route and a flag */
  map: (
    <>
      <Ground />
      <path d="M36 34l40-10 48 10 40-10v92l-40 10-48-10-40 10z" fill="var(--art-paper)" />
      <path d="M76 24v92M124 34v92" stroke="var(--art-step-2)" strokeWidth="2" />
      <path d="M36 34l40-10v92l-40 10z" fill="var(--art-step)" opacity=".6" />
      <path d="M124 34l40-10v92l-40 10z" fill="var(--art-step)" opacity=".6" />
      <path className="art-draw" style={{ "--len": 200, "--delay": ".3s" } as CSSProperties} d="M50 110c14-10 10-30 30-34s30 18 46 8 14-30 26-40" stroke="var(--accent)" strokeWidth="3" strokeDasharray="5 6" fill="none" strokeLinecap="round" />
      <circle cx="50" cy="110" r="5" fill="var(--art-door)" />
      <path d="M152 44V18" stroke="var(--art-wood)" strokeWidth="3" strokeLinecap="round" />
      <path d="M152 18h18l-5 6 5 6h-18z" fill="var(--art-marigold)" className="art-sway" />
    </>
  ),
  /** Not found: a kite caught in a tree */
  "kite-tree": (
    <>
      <Ground />
      <path d="M70 126V70" stroke="var(--art-wood)" strokeWidth="8" strokeLinecap="round" />
      <path d="M70 92l22-18M70 82l-18-12" stroke="var(--art-wood)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="70" cy="50" r="28" fill="var(--art-leaf)" /><circle cx="94" cy="64" r="18" fill="var(--art-leaf-2)" /><circle cx="48" cy="68" r="16" fill="var(--art-leaf-2)" />
      <g transform="rotate(24 120 40)"><path d="M120 22l16 16-16 16-16-16z" fill="var(--accent)" /><path d="M120 22l16 16h-32z" fill="var(--art-marigold)" /></g>
      <path d="M112 54c10 20 30 30 54 62" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.2" fill="none" className="art-sway" />
    </>
  ),
  /** Something went wrong: a kite whose string has snapped, drifting away */
  "kite-loose": (
    <>
      <Ground rx={40} />
      <path d="M60 126c4-20-6-30 4-46" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.2" fill="none" />
      <g className="art-drift"><g transform="rotate(-20 130 46)">
        <path d="M130 22l22 22-22 22-22-22z" fill="var(--accent)" />
        <path d="M130 22l22 22h-44z" fill="var(--art-marigold)" />
        <path d="M130 66c-6 8 4 14-2 22" stroke="var(--accent)" strokeWidth="2" fill="none" />
        <path d="M128 88c-6 6-16 4-22 12" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.2" fill="none" strokeDasharray="3 4" />
      </g></g>
      <path d="M54 118h12l-2 8h-8z" fill="var(--art-clay)" />
    </>
  ),
  /** Offline: a cat asleep on the step under the moon */
  cat: (
    <>
      <rect x="30" y="108" width="140" height="18" rx="3" fill="var(--art-step-2)" />
      <circle cx="160" cy="34" r="16" fill="var(--art-sun)" /><circle cx="168" cy="29" r="14" fill="var(--surface)" />
      <path d="M70 108c0-22 18-32 40-32s34 12 34 32z" fill="var(--art-clay)" />
      <path d="M128 92c14-6 22 4 14 12" stroke="var(--art-clay)" strokeWidth="9" fill="none" strokeLinecap="round" />
      <circle cx="80" cy="96" r="15" fill="var(--art-clay)" />
      <path d="M68 86l2-12 8 8zM86 82l6-10 2 12z" fill="var(--art-clay)" />
      <path d="M74 98c2 2 4 2 6 0M84 98c2 2 4 2 6 0" stroke="var(--art-ink)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <g fill="var(--text-subtle)" fontFamily="var(--font-display)" fontSize="12"><text className="art-twinkle" x="98" y="70">z</text><text className="art-twinkle" style={d(.6)} x="108" y="58" fontSize="15">z</text></g>
    </>
  ),
  /** AI settings: a fortune-teller's parrot picking a card */
  parrot: (
    <>
      <Ground />
      <rect x="40" y="96" width="70" height="30" rx="4" fill="var(--art-wood)" />
      <g>{[0, 1, 2, 3].map((i) => <rect key={i} x={48 + i * 14} y={84 - (i === 2 ? 10 : 0)} width="12" height="22" rx="2" fill={i === 2 ? "var(--art-marigold)" : "var(--art-paper)"} />)}</g>
      <path d="M150 124c-4-10-4-20 0-28" stroke="var(--art-wood)" strokeWidth="4" strokeLinecap="round" />
      <g className="art-drift">
        <path d="M128 92c-10-6-14-24-4-36 8-10 26-10 32 2 6 12 0 30-12 36z" fill="var(--art-leaf-2)" />
        <path d="M144 94c-4 10-12 16-22 18 4-8 10-14 22-18z" fill="var(--art-leaf)" />
        <path d="M132 64c-6-4-6-14 2-18 8-2 14 4 12 12z" fill="var(--art-leaf)" />
        <path d="M128 52c-6 0-10 4-8 10 4-2 8-4 8-10z" fill="var(--accent)" />
        <circle cx="137" cy="52" r="3" fill="var(--art-paper)" /><circle cx="137.5" cy="52" r="1.6" fill="var(--art-ink)" />
        <path d="M130 70c10 0 18 4 22 12" stroke="var(--art-marigold)" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    </>
  ),
  /** Notifications: a brass temple bell */
  bell: (
    <>
      <path d="M100 6v20" stroke="var(--text-subtle)" strokeOpacity=".7" strokeWidth="1.6" />
      <g className="art-sway" style={{ transformOrigin: "100px 26px" } as CSSProperties}>
        <circle cx="100" cy="28" r="5" fill="none" stroke="var(--art-marigold-2)" strokeWidth="3" />
        <path d="M100 32c-20 0-28 18-28 40 0 14-6 22-12 26h80c-6-4-12-12-12-26 0-22-8-40-28-40z" fill="var(--art-marigold)" />
        <path d="M60 98h80" stroke="var(--art-marigold-2)" strokeWidth="4" strokeLinecap="round" />
        <path d="M82 60c2-10 8-14 14-14" stroke="var(--art-paper)" strokeOpacity=".6" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="100" cy="108" r="7" fill="var(--art-marigold-2)" />
      </g>
      <Ground rx={36} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type SpotName = keyof typeof spots;
export const SPOT_NAMES = Object.keys(spots) as SpotName[];

/** A spot illustration. Decorative by default; pass `label` when it carries meaning. */
export function Spot({ name, className, label }: { name: SpotName; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {spots[name]}
    </svg>
  );
}
