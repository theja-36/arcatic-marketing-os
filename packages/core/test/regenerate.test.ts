import { describe, expect, it } from "vitest";
import { NOTHING_TO_REWRITE, bulkRegenerationCheck, docFrom } from "../src/index.js";

const ai = docFrom([["hook", "Fresh idli"], ["cta", "Order now"]]);
const item = (status: string, type = "social_post") => ({ type, status });

describe("bulk rewrite check", () => {
  it("prices a draft by its type", () => {
    expect(bulkRegenerationCheck(item("draft"), ai).cost).toEqual({ estimate: 1, max: 1.5 });
    expect(bulkRegenerationCheck(item("draft", "blog"), ai).cost).toEqual({ estimate: 8, max: 12 });
  });

  it("warns that a draft in review loses its approval request", () => {
    expect(bulkRegenerationCheck(item("in_review"), ai).note).toMatch(/withdrawn/);
    expect(bulkRegenerationCheck(item("changes_requested"), ai).note).toBeUndefined();
  });

  it("leaves approved, sent and archived drafts alone", () => {
    for (const s of ["approved", "scheduled", "published", "archived", "generating"]) expect(bulkRegenerationCheck(item(s), ai).skipped, s).toBeTruthy();
  });

  it("skips work that would change nothing, and things without text", () => {
    expect(bulkRegenerationCheck(item("draft"), docFrom([["hook", "By hand"]], "human")).skipped).toBe(NOTHING_TO_REWRITE);
    expect(bulkRegenerationCheck(item("draft"), { format: 1, blocks: ai.blocks.map((b) => ({ ...b, locked: true })) }).skipped).toBe(NOTHING_TO_REWRITE);
    expect(bulkRegenerationCheck(item("draft", "image"), ai).skipped).toMatch(/text drafts/);
    expect(bulkRegenerationCheck(item("draft"), undefined).skipped).toMatch(/no text/);
  });
});
