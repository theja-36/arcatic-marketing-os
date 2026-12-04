"use client";
import { Moon, Sun, SunMoon } from "lucide-react";
import { useEffect, useState } from "react";
import { Segmented } from "@arcatic/ui";

export type ThemePref = "system" | "light" | "dark";
const ORDER: ThemePref[] = ["system", "light", "dark"];

function apply(p: ThemePref) {
  const el = document.documentElement;
  if (p === "system") el.removeAttribute("data-theme"); else el.setAttribute("data-theme", p);
}

/** The saved theme choice, and a setter that applies and remembers it. */
export function useTheme(): [ThemePref, (p: ThemePref) => void] {
  const [pref, setPref] = useState<ThemePref>("system");
  useEffect(() => { try { const s = localStorage.getItem("arcatic:theme") as ThemePref | null; if (s && ORDER.includes(s)) setPref(s); } catch { /* storage blocked */ } }, []);
  const set = (p: ThemePref) => {
    setPref(p); apply(p);
    try { localStorage.setItem("arcatic:theme", p); } catch { /* ignore */ }
  };
  return [pref, set];
}

/** One button that steps through system → light → dark. */
export function ThemeToggle() {
  const [pref, set] = useTheme();
  const Icon = pref === "light" ? Sun : pref === "dark" ? Moon : SunMoon;
  return (
    <button type="button" onClick={() => set(ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length]!)} aria-label={`Theme: ${pref}. Click to change.`} title={`Theme: ${pref}`}
      className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] transition-colors duration-[var(--dur)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
      <Icon size={18} aria-hidden />
    </button>
  );
}

/** Day, night or follow the device, as three choices (used in the account menu). */
export function ThemeChoice() {
  const [pref, set] = useTheme();
  return (
    <Segmented label="Theme" value={pref} onChange={set} className="w-full [&>button]:flex-1 [&>button]:justify-center"
      options={[{ value: "system", label: <><SunMoon aria-hidden />Auto</> }, { value: "light", label: <><Sun aria-hidden />Day</> }, { value: "dark", label: <><Moon aria-hidden />Night</> }]} />
  );
}
