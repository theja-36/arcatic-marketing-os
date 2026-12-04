import { channelName } from "@arcatic/core";

/** One dot colour per channel, close to each network's own colour so people recognise it at a glance. */
const DOT: Record<string, string> = {
  instagram: "#c13584", facebook: "#1877f2", linkedin: "#0a66c2", x: "#5b5b5b", youtube: "#e62117", tiktok: "#25b5be",
  threads: "#5b5b5b", pinterest: "#bd081c", gbp: "#4285f4", whatsapp: "#25a35a", email: "var(--art-marigold)", blog: "var(--art-leaf)", website: "var(--art-door)",
};

export const channelDot = (key: string | null | undefined) => (key && DOT[key]) || "var(--text-subtle)";
export const channelLabel = (key: string | null | undefined) => (key ? channelName(key) : "No channel");
