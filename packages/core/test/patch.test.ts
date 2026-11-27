import { describe, expect, it } from "vitest";
import { UpdateBrandSchema } from "../src/schemas.js";
import { UpdateTopicSchema } from "../src/strategy/campaign.js";
import { AdCampaignDraftSchema } from "../src/ads/schemas.js";
import { patchOf } from "../src/patch.js";

describe("changing part of something", () => {
  it("a brand rename leaves the languages alone", () => {
    expect(UpdateBrandSchema.parse({ name: "New name" })).toEqual({ name: "New name" });
  });
  it("moving or approving a topic keeps its content type", () => {
    expect(UpdateTopicSchema.parse({ plannedFor: "2026-12-01" })).toEqual({ plannedFor: "2026-12-01" });
    expect(UpdateTopicSchema.parse({ status: "approved" })).toEqual({ status: "approved" });
  });
  it("renaming an ad draft keeps its brief, audience and creative", () => {
    expect(patchOf(AdCampaignDraftSchema).parse({ name: "Diwali" })).toEqual({ name: "Diwali" });
  });
  it("still checks what is sent", () => {
    expect(() => UpdateTopicSchema.parse({ contentType: "nonsense" })).toThrow();
    expect(() => UpdateBrandSchema.parse({ name: "" })).toThrow();
  });
});
