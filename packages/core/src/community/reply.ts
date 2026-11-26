import { CHANNEL_LIMITS, type Channel } from "../validation/platforms.js";
import { findTerm, graphemeLength, xWeightedLength } from "../validation/text.js";

export interface ReplyIssue { code: "empty" | "too_long" | "banned_word"; severity: "error"; message: string }
export interface ReplyCheck { passed: boolean; issues: ReplyIssue[]; length: number; limit: number }

/** Deterministic checks for a hand-written reply: not empty, within the channel's limit, none of the Brand Kit's blocked words. */
export function checkReply(text: string, channel: string, bannedWords: readonly string[]): ReplyCheck {
  const limits = CHANNEL_LIMITS[channel as Channel];
  const limit = limits?.maxChars ?? 1000;
  const length = limits?.counting === "x_weighted" ? xWeightedLength(text) : graphemeLength(text);
  const issues: ReplyIssue[] = [];
  if (!text.trim()) issues.push({ code: "empty", severity: "error", message: "Write a reply first." });
  if (length > limit) issues.push({ code: "too_long", severity: "error", message: `Too long for ${channel}: ${length} of ${limit} characters.` });
  for (const w of bannedWords) if (w.trim() && findTerm(text, w).length) issues.push({ code: "banned_word", severity: "error", message: `Uses a blocked word: "${w}".` });
  return { passed: issues.length === 0, issues, length, limit };
}
