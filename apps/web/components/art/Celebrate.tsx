"use client";
import { useEffect, useState } from "react";

/**
 * A small comic "pow" for the moments worth marking: something approved, scheduled or published.
 * Call `celebrate()` after the server confirmed it; <Celebrations /> (mounted once in the root layout) shows an
 * ink star that pops at the spot and fades. Skipped entirely under reduced motion.
 */
const EVENT = "arcatic:celebrate";

export function celebrate(at?: { x: number; y: number }) {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: at ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.4 } }));
}

interface Burst { id: number; x: number; y: number }

export function Celebrations() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
      const id = ++n;
      setBursts((b) => [...b.slice(-2), { id, x, y }]);
      setTimeout(() => setBursts((b) => b.filter((p) => p.id !== id)), 900);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  if (!bursts.length) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {bursts.map((b) => (
        <svg key={b.id} className="pow" width="84" height="84" viewBox="0 0 30 30" style={{ left: b.x - 42, top: b.y - 42 }}>
          <path d="M15 1.5l3 7 7-3-3 7 7 3-7 3 3 7-7-3-3 7-3-7-7 3 3-7-7-3 7-3-3-7 7 3z" fill="var(--hl)" stroke="var(--ink)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M11 15.5l2.6 2.6 5.4-5.6" fill="none" stroke="#141414" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ))}
      <style>{`.pow{position:absolute;animation:pow .85s cubic-bezier(.22,1,.36,1) forwards}
@keyframes pow{0%{opacity:0;transform:scale(.3) rotate(-20deg)}25%{opacity:1;transform:scale(1.08) rotate(4deg)}45%{transform:scale(1) rotate(0)}80%{opacity:1}100%{opacity:0;transform:scale(1) translateY(-10px)}}`}</style>
    </div>
  );
}
