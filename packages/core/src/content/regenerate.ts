/**
 * Which drafts can be rewritten together, and what that costs. The preview on screen and the
 * run itself both use this, so what a person is shown is what happens.
 */
import { contentCost } from "./cost.js";
import { regenerableIds, type ContentDoc } from "./doc.js";
import { CONTENT_TYPE_DEFS, isContentType } from "./types.js";
import type { Estimate } from "../credits.js";

export const NOTHING_TO_REWRITE = "Nothing to rewrite: every block is hand-written or locked.";

/** Approved and later drafts are left alone: rewriting one withdraws its approval and stops its queued post. */
const LEFT_ALONE: Record<string, string> = {
  generating: "Still being written.",
  approved: "Approved. Open it if you want to change it.",
  scheduled: "Scheduled. Open it if you want to change it.",
  published: "Already published.",
  archived: "Archived.",
};

export type BulkCheck = { cost: Estimate; note?: string; skipped?: undefined } | { skipped: string; cost?: undefined; note?: undefined };

export function bulkRegenerationCheck(item: { type: string; status: string }, doc: ContentDoc | undefined): BulkCheck {
  if (!isContentType(item.type) || !["text", "visual"].includes(CONTENT_TYPE_DEFS[item.type].category)) return { skipped: "Only text drafts can be rewritten." };
  const left = LEFT_ALONE[item.status];
  if (left) return { skipped: left };
  if (!doc) return { skipped: "It has no text yet." };
  if (!regenerableIds(doc).length) return { skipped: NOTHING_TO_REWRITE };
  return {
    cost: contentCost(item.type, { mode: "regenerate" }),
    ...(item.status === "in_review" && { note: "Its approval request will be withdrawn." }),
  };
}
