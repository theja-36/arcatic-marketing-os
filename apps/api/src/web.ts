import { botUserAgent, createHostPacer, createWebGuard, type Resolver } from "@arcatic/core";
import type { ApiDeps } from "./types.js";

/** Shared by every request, so two people reading the same site still take turns. */
const pacer = createHostPacer();

/** A reader for one piece of work on someone else's website: named, robots.txt first, paced. */
export const webGuard = (deps: ApiDeps, resolve: Resolver) =>
  createWebGuard({ resolve, fetchImpl: deps.fetchImpl, userAgent: botUserAgent(process.env.PUBLIC_SITE_URL), pacer: deps.pacer ?? pacer });
