import { describe, expect, it } from "vitest";
import { realDeps } from "../src/deps.js";

// Production deps must carry a real resolver: publishing (WordPress/Mautic) and analytics (Matomo)
// otherwise fall back to "no addresses" and reject every hostname as unresolvable.
describe("realDeps resolveHost", () => {
  const env = {
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    SUPABASE_SECRET_KEY: "sb_secret_test",
  } as NodeJS.ProcessEnv;

  it("is wired and resolves a hostname to addresses", async () => {
    const deps = realDeps(env);
    expect(deps.resolveHost).toBeTypeOf("function");
    // localhost resolves from the hosts file, so this needs no network
    const addrs = await deps.resolveHost!("localhost");
    expect(addrs.length).toBeGreaterThan(0);
    expect(addrs.some((a) => a === "127.0.0.1" || a === "::1")).toBe(true);
  });
});
