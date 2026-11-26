"use client";
import { Moon, Sun, SunMoon } from "lucide-react";
import { useEffect, useState } from "react";

type Pref = "system" | "light" | "dark";
const ORDER: Pref[] = ["system", "light", "dark"];

function apply(p: Pref) {
  const el = document.documentElement;
  if (p === "system") el.removeAttribute("data-theme"); else el.setAttribute("data-theme", p);
}

export function ThemeToggle() {
  const [pref, setPref] = useState<Pref>("system");
  useEffect(() => { try { const s = localStorage.getItem("arcatic:theme") as Pref | null; if (s && ORDER.includes(s)) setPref(s); } catch { /* storage blocked */ } }, []);
  const next = () => {
    const n = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length]!;
    setPref(n); apply(n);
    try { localStorage.setItem("arcatic:theme", n); } catch { /* ignore */ }
  };
  const Icon = pref === "light" ? Sun : pref === "dark" ? Moon : SunMoon;
  return (
    <button type="button" onClick={next} aria-label={`Theme: ${pref}. Click to change.`} title={`Theme: ${pref}`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
      <Icon size={18} aria-hidden />
    </button>
  );
}
