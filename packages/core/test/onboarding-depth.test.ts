import { describe, expect, it } from "vitest";
import { OnboardingAnswersSchema, competitorRows, emptyKit, onboardingDepth, onboardingStepsFor, seedKitFromOnboarding } from "../src/index.js";

let n = 0;
const ctx = { now: "2026-12-04T00:00:00Z", newId: () => `id${++n}` };
const kit = () => emptyKit("b1", "Cafe", ["en"]);

describe("size-adaptive onboarding", () => {
  it("asks a solo owner fewer steps than a business with branches", () => {
    expect(onboardingStepsFor("solo")).not.toContain("places");
    expect(onboardingStepsFor(undefined)).not.toContain("places");
    for (const s of ["small", "medium", "large"] as const) expect(onboardingStepsFor(s)).toContain("places");
    expect(onboardingStepsFor("solo")).toEqual(["business", "size", "goals", "offers", "voice", "channels"]);
  });
  it("asks for customer groups and departments only where they make sense", () => {
    expect(onboardingDepth("solo")).toMatchObject({ segments: false, departments: false, team: false });
    expect(onboardingDepth("small")).toMatchObject({ segments: false, team: true });
    expect(onboardingDepth("medium")).toMatchObject({ segments: true, departments: false, locationsRequired: true });
    expect(onboardingDepth("large")).toMatchObject({ segments: true, departments: true });
  });
  it("accepts the new answers and rejects nonsense", () => {
    expect(OnboardingAnswersSchema.safeParse({ size: "medium", teamSize: 40, marketingBudget: "50k_2l", locations: [{ name: "Madhapur" }], segments: [{ name: "Families" }], usps: ["Fresh daily"] }).success).toBe(true);
    expect(OnboardingAnswersSchema.safeParse({ size: "huge" }).success).toBe(false);
    expect(OnboardingAnswersSchema.safeParse({ teamSize: 0 }).success).toBe(false);
    expect(OnboardingAnswersSchema.safeParse({ segments: Array.from({ length: 9 }, (_, i) => ({ name: `g${i}` })) }).success).toBe(false);
  });
  it("seeds the Brand Kit with size, budget, USPs, areas and customer groups, once", () => {
    const a = OnboardingAnswersSchema.parse({
      size: "medium", teamSize: 40, marketingBudget: "50k_2l", usps: ["Fresh daily", "Free delivery"], challenges: ["no_time"],
      locations: [{ name: "Madhapur", address: "Plot 4, Madhapur", serviceArea: "Hitech City" }, { name: "Gachibowli" }],
      segments: [{ name: "Office teams", description: "IT staff", needs: "Quick lunch", hesitations: "Price" }],
    });
    const once = seedKitFromOnboarding(kit(), a, ctx).kit;
    const twice = seedKitFromOnboarding(once, a, ctx).kit;
    expect(once.facts["profile.size"]?.value).toMatch(/Medium.*40 people/);
    expect(once.facts["marketing.budget"]?.value).toBe("₹50,000 to ₹2 lakh a month");
    expect(once.facts["differentiators"]?.value).toEqual(["Fresh daily", "Free delivery"]);
    expect(once.facts["profile.serviceArea"]?.value).toBe("Madhapur (Hitech City); Gachibowli");
    expect(once.facts["profile.location"]?.value).toBe("Plot 4, Madhapur");
    expect(once.audiences).toHaveLength(1);
    expect(once.audiences[0]?.value).toMatchObject({ name: "Office teams", desires: ["Quick lunch"], objections: ["Price"] });
    expect(twice.audiences).toHaveLength(1);
  });
  it("turns competitors with a usable address into rows and leaves the rest as text", () => {
    const rows = competitorRows({ competitors: [{ name: "A", url: "a.in" }, { name: "B", url: "https://b.in/x" }, { name: "C" }, { name: "D", url: "javascript:alert(1)" }, { name: "E", url: "ftp://e.in" }] });
    expect(rows).toEqual([{ name: "A", url: "https://a.in/" }, { name: "B", url: "https://b.in/x" }]);
  });
});
