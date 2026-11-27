import type { Estimate } from "@arcatic/core";

const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

/** What is shown before work starts: the expected charge, and what is held while it runs. */
export const costLabel = (e: Estimate) => `≈${credits(e.estimate)} (up to ${credits(e.max)} held)`;
export const shortCost = (e: Estimate) => `≈${credits(e.estimate)}`;
