import { describe, expect, it } from "vitest";
import { providerFlags, providerRows, requiredProvider } from "../src/providers.js";

describe("provider status", () => {
  it("reports nothing configured on an empty environment", () => {
    const f = providerFlags({});
    expect(f.ai).toBe(false);
    expect(f.postiz).toBe(false);
    expect(f.billing).toBe(false);
  });
  it("maps job kinds to the provider they cannot run without", () => {
    expect(requiredProvider("strategy.generate")).toBe("ai");
    expect(requiredProvider("generate.social_post")).toBe("ai");
    expect(requiredProvider("generate.image")).toBe("comfyui");
    expect(requiredProvider("ingest.url")).toBe("firecrawl");
    expect(requiredProvider("ingest.text")).toBeNull();
    expect(requiredProvider("system.self_test")).toBeNull();
  });
  it("labels a local mail catcher as local-only and an unreachable Temporal as not configured", () => {
    const rows = providerRows({ SMTP_HOST: "127.0.0.1", TEMPORAL_ADDRESS: "127.0.0.1:7233" }, false);
    expect(rows.find((r) => r.key === "email")?.status).toBe("local_only");
    expect(rows.find((r) => r.key === "temporal")?.status).toBe("not_configured");
    expect(providerRows({ TEMPORAL_ADDRESS: "127.0.0.1:7233" }, true).find((r) => r.key === "temporal")?.status).toBe("local_only");
  });
});
