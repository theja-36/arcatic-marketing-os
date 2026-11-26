import type { BlockKind, ContentDoc } from "./doc.js";
import { CONTENT_TYPE_DEFS, isContentType } from "./types.js";

/**
 * Empty block layouts for writing a draft by hand (no AI involved). Blocks start with empty text, so the
 * validator keeps an unfinished draft from being submitted, and every block is marked as written by a person.
 */
const LAYOUT: Partial<Record<string, BlockKind[]>> = {
  social_post: ["hook", "body", "cta", "hashtags"],
  carousel: ["slide_headline", "slide_body", "slide_headline", "slide_body", "cta"],
  story: ["body", "cta"],
  caption: ["caption", "hashtags"],
  email: ["subject", "preheader", "paragraph", "cta"],
  newsletter: ["subject", "preheader", "paragraph", "paragraph", "cta"],
  blog: ["title", "meta_description", "paragraph", "paragraph"],
  x_thread: ["tweet", "tweet"],
  yt_script: ["title", "description", "paragraph"],
  short_video: ["hook", "voiceover", "cta"],
  ad: ["headline", "primary_text", "link_description"],
  press_release: ["title", "paragraph", "paragraph"],
  case_study: ["title", "paragraph", "paragraph"],
};

/** Types a person can start from a blank page (text categories only; images/video have their own editors). */
export const isHandWritable = (type: string) => isContentType(type) && CONTENT_TYPE_DEFS[type].category === "text";

export function starterDoc(type: string): ContentDoc {
  const kinds = LAYOUT[type] ?? ["body"];
  return { format: 1, blocks: kinds.map((kind, i) => ({ id: `b${i + 1}`, kind, text: "", origin: "human" as const })) };
}
