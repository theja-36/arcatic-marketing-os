import type { LucideIcon } from "lucide-react";
import {
  Bell, BookOpen, CalendarDays, Clapperboard, Coins, Copy, DoorOpen, FolderOpen, Hourglass, Images, KeyRound, Map,
  Megaphone, MessagesSquare, Package, Palette, Search, ScrollText, Sparkles, Sprout, Stamp, Store, Users, Volume2,
  WifiOff, Wind, Coffee, NotebookPen,
} from "lucide-react";
import { Mascot } from "./Doorstep";

/**
 * Spot illustrations for empty states, "ink and paper" style (2026-12-04): the mascot plus one ink icon in a
 * round badge that says what the place is for. Names are the old ones, so callers don't change.
 * Each is drawn in a 200×140 box; the mascot's mood changes for errors and quiet places.
 */
type Mood = "happy" | "calm" | "oops" | "sleepy" | "wow";
const spots = {
  kites: [Megaphone, "happy"],           // campaigns
  notebook: [NotebookPen, "happy"],      // content
  signboard: [Store, "happy"],           // brands
  calendar: [CalendarDays, "happy"],
  stamp: [Stamp, "calm"],                // review, history
  chai: [Coffee, "calm"],
  plant: [Sprout, "happy"],              // insights
  photos: [Images, "happy"],             // media
  tiffin: [Package, "happy"],            // projects
  palette: [Palette, "happy"],           // brand kit
  clapper: [Clapperboard, "happy"],      // videos
  folders: [FolderOpen, "calm"],
  speaker: [Volume2, "happy"],           // ads
  magnifier: [Search, "calm"],           // seo, search
  tincans: [MessagesSquare, "happy"],    // community, channels
  kettle: [Hourglass, "sleepy"],         // jobs
  hundi: [Coins, "happy"],               // billing
  chappals: [Users, "happy"],            // team
  key: [KeyRound, "calm"],               // api keys
  ledger: [ScrollText, "calm"],          // audit
  lamps: [Copy, "happy"],                // repurpose
  door: [DoorOpen, "happy"],             // welcome, onboarding
  map: [Map, "happy"],                   // strategy
  "kite-tree": [Wind, "oops"],           // not found
  "kite-loose": [Wind, "oops"],          // something went wrong
  cat: [WifiOff, "sleepy"],              // offline
  parrot: [Sparkles, "wow"],             // AI
  bell: [Bell, "calm"],                  // notifications
  book: [BookOpen, "happy"],             // knowledge
} satisfies Record<string, [LucideIcon, Mood]>;

export type SpotName = keyof typeof spots;
export const SPOT_NAMES = Object.keys(spots) as SpotName[];

/** A spot illustration. Decorative by default; pass `label` when it carries meaning. */
export function Spot({ name, className, label }: { name: SpotName; className?: string; label?: string }) {
  const [Icon, mood] = spots[name];
  return (
    <svg viewBox="0 0 200 140" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <ellipse cx="92" cy="128" rx="58" ry="5" fill="var(--ink)" opacity=".08" />
      <Mascot mood={mood} lines={false} x={14} y={10} s={1.02} />
      <g>
        <circle cx="156" cy="94" r="27" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.2" />
        <Icon x={142} y={80} width={28} height={28} strokeWidth={2} color="var(--ink)" absoluteStrokeWidth />
      </g>
    </svg>
  );
}
