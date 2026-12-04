import { addBlocks, mergeRewrites, regenerableIds, type BrandContext, type ContentDoc } from "@arcatic/core";
import { refuseLeakedPrompt } from "./generate.js";
import { z } from "zod";
import { resolveModel } from "./models.js";
import type { GenerateUsage, LlmProvider, Served } from "./provider.js";
import { LANG_NAMES, renderSystem, renderUser, restoreDefused, untrusted, type KnowledgeSnippet } from "./templates.js";

/**
 * One rewrite path for regenerate / transform / translate. The model returns text per block id;
 * `mergeRewrites` decides what may change, so human/locked blocks are protected in code.
 */
export const RewriteSchema = z.object({ blocks: z.array(z.object({ id: z.string(), text: z.string() })) });

const AddingSchema = RewriteSchema.extend({ added: z.array(z.object({ after: z.string(), kind: z.enum(["heading", "paragraph", "list_item"]), text: z.string() })) });

/** An instruction on a whole sectioned draft ("add a section on…") may need new blocks; other edits never do. */
const mayAdd = (doc: ContentDoc, mode: RewriteMode, blockIds?: readonly string[]) =>
  mode.kind === "transform" && !!mode.instruction && !blockIds?.length && doc.blocks.some((b) => b.kind === "heading" || b.kind === "paragraph");

export type RewriteMode =
  | { kind: "regenerate"; focus?: string }
  | { kind: "transform"; transform: "improve" | "simplify" | "shorten" | "expand" | "rewrite" | "fix_grammar" | "tone"; tone?: string; instruction?: string }
  | { kind: "translate"; targetLanguage: string };

const TRANSFORM_TEXT: Record<string, string> = {
  improve: "Make it clearer, more specific and more engaging while keeping the meaning and facts.",
  simplify: "Use simpler words and shorter sentences (reading age ~12) without losing meaning.",
  shorten: "Cut the length by about 40% keeping the key message and call to action.",
  expand: "Add helpful detail drawn only from the brand context and knowledge (about 50% longer).",
  rewrite: "Write it fresh with a different angle, same facts and call to action.",
  fix_grammar: "Fix grammar, spelling and punctuation only. Change nothing else.",
};

export const rewriteTemplateKey = (m: RewriteMode) =>
  m.kind === "regenerate" ? "content.regenerate@2" : m.kind === "translate" ? `content.translate@2:${m.targetLanguage}` : `content.transform@2:${m.transform}${m.tone ? `:${m.tone}` : ""}`;

export function renderRewriteTask(doc: ContentDoc, allowed: readonly string[], mode: RewriteMode, contentLabel: string, adding = false): string {
  const ok = new Set(allowed);
  // block text can carry imported or crawled words: it must not close the <content> block
  const blocks = doc.blocks.map((b) => ({ id: b.id, kind: b.kind, text: untrusted(b.text), editable: ok.has(b.id) }));
  const what =
    mode.kind === "regenerate" ? `Write new text for every editable block of this ${contentLabel}. Keep non-editable blocks exactly as they are and make the new text fit with them.${mode.focus ? ` Direction from the editor: ${mode.focus}` : ""}`
    : mode.kind === "translate" ? `Transcreate the editable blocks into ${LANG_NAMES[mode.targetLanguage] ?? mode.targetLanguage}: natural, local phrasing (not word-for-word), same meaning, facts, prices and call to action. Keep hashtags that are brand names; translate descriptive hashtags. Use the native script.`
    // a person's own instruction: "write it fresh" would change far more than was asked
    : mode.transform === "rewrite" && mode.instruction ? `Edit this ${contentLabel} as the editor asks, changing only what the request needs. The editor asks: ${mode.instruction}`
    : mode.transform === "tone" ? `Rewrite the editable blocks in a ${mode.tone ?? "friendlier"} tone, same facts and call to action.`
    : TRANSFORM_TEXT[mode.transform]!;
  return [
    what,
    mode.kind === "transform" && mode.instruction && mode.transform !== "rewrite" ? `Extra instruction: ${mode.instruction}` : "",
    "A required disclaimer (compliance.disclaimers) that is already in an editable block stays in that block exactly as written: do not translate, reword or shorten it.",
    `Return one entry per editable block id, in the same order. ${adding ? "Do not remove blocks, and never overwrite what a block says with different material." : "Do not add or remove blocks."} Respect each block's kind (a subject line stays a subject line, a hashtag block stays hashtags).`,
    adding ? "New material goes in `added`, each with the id of the block it follows, its kind (heading, paragraph or list_item) and its text. If the request needs none, `added` is []." : "",
    "",
    "<content>",
    JSON.stringify(blocks, null, 1),
    "</content>",
  ].filter(Boolean).join("\n");
}

export async function runRewrite(
  provider: LlmProvider,
  args: { brand: BrandContext; doc: ContentDoc; mode: RewriteMode; contentLabel: string; blockIds?: string[]; knowledge?: KnowledgeSnippet[]; tier?: "economy" | "standard" | "premium" },
  meta: { workspaceId: string; jobId?: string; signal?: AbortSignal },
): Promise<{ doc: ContentDoc; rewritten: string[]; allowed: string[]; model: string; usage: GenerateUsage; template: string; prompt: { system: string; user: string }; served?: Served }> {
  // regenerate: unlocked AI blocks only. transform/translate: the user's selection (any unlocked block), default all unlocked.
  const allowed = args.mode.kind === "regenerate"
    ? regenerableIds(args.doc, args.blockIds)
    : args.doc.blocks.filter((b) => !b.locked && (!args.blockIds?.length || args.blockIds.includes(b.id))).map((b) => b.id);
  const template = rewriteTemplateKey(args.mode);
  const system = renderSystem(args.brand);
  const adding = mayAdd(args.doc, args.mode, args.blockIds);
  const user = renderUser(renderRewriteTask(args.doc, allowed, args.mode, args.contentLabel, adding), args.knowledge ?? []);
  if (!allowed.length) return { doc: args.doc, rewritten: [], allowed, model: "none", usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }, template, prompt: { system, user } };
  const choice = resolveModel(args.tier ?? (args.mode.kind === "transform" && args.mode.transform === "fix_grammar" ? "economy" : "standard"));
  const res = await provider.generateStructured({ model: choice.model, effort: choice.effort, system, user, schema: adding ? AddingSchema : RewriteSchema, maxTokens: 12000, metadata: { workspaceId: meta.workspaceId, jobId: meta.jobId, template }, signal: meta.signal });
  // the model saw sources with their tags defused, so a real tag in its answer is its own
  refuseLeakedPrompt(res.output, JSON.stringify([args.doc, args.mode, (args.knowledge ?? []).map((k) => untrusted(k.content))]));
  // a block whose own text had a tag the prompt defused gets it back as written, not as "‹"
  const hadTag = new Set(args.doc.blocks.filter((b) => untrusted(b.text) !== b.text).map((b) => b.id));
  const merged = mergeRewrites(args.doc, res.output.blocks.map((b) => (hadTag.has(b.id) ? { ...b, text: restoreDefused(b.text) } : b)), allowed);
  const more = addBlocks(merged.doc, (adding && (res.output as z.infer<typeof AddingSchema>).added) || []);
  return { doc: more.doc, rewritten: [...merged.rewritten, ...more.added], allowed, model: res.model, usage: res.usage, served: res.served, template, prompt: { system, user } };
}
