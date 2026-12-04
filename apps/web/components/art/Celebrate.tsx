"use client";
import { useEffect, useState, type CSSProperties } from "react";

/**
 * A short burst of marigold petals for the moments worth marking: something approved, scheduled or published.
 * Call `celebrate()` after the server confirmed it; <Celebrations /> (mounted once in the root layout) shows it.
 * Skipped entirely under reduced motion.
 */
const EVENT = "arcatic:celebrate";

export function celebrate(at?: { x: number; y: number }) {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: at ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.4 } }));
}

const COLORS = ["var(--art-marigold)", "var(--art-marigold-2)", "var(--accent)", "var(--art-leaf-2)"];

interface Burst { id: number; x: number; y: number }

export function Celebrations() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
      const id = ++n;
      setBursts((b) => [...b.slice(-2), { id, x, y }]);
      setTimeout(() => setBursts((b) => b.filter((p) => p.id !== id)), 1600);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  if (!bursts.length) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {bursts.map((b) => (
        <div key={b.id} className="absolute" style={{ left: b.x, top: b.y }}>
          {Array.from({ length: 22 }, (_, i) => {
            const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.2;
            const dist = 70 + (i * 37) % 90;
            const style = {
              "--dx": `${Math.cos(angle) * dist}px`, "--dy": `${Math.sin(angle) * dist - 40}px`, "--rot": `${(i * 47) % 360}deg`,
              background: COLORS[i % COLORS.length], animationDelay: `${(i % 5) * 18}ms`,
            } as CSSProperties;
            return <span key={i} className="petal" style={style} />;
          })}
        </div>
      ))}
      <style>{`
.petal{position:absolute;left:-5px;top:-7px;width:10px;height:14px;border-radius:60% 60% 50% 50% / 70% 70% 40% 40%;opacity:0;animation:petal 1.4s cubic-bezier(.22,1,.36,1) forwards}
@keyframes petal{0%{opacity:0;transform:translate(0,0) rotate(0) scale(.4)}12%{opacity:1}70%{opacity:1}100%{opacity:0;transform:translate(var(--dx),calc(var(--dy) + 90px)) rotate(var(--rot)) scale(1)}}`}</style>
    </div>
  );
}
