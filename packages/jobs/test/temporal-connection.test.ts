import { describe, expect, it, vi } from "vitest";

// Capture what the SDK would be called with, for both the API's client and the worker's connection.
const seen: Array<{ who: string; opts: Record<string, unknown> }> = [];
vi.mock("@temporalio/client", async (orig) => {
  const real = await orig<typeof import("@temporalio/client")>();
  return { ...real, Connection: { connect: async (o: Record<string, unknown>) => { seen.push({ who: "client", opts: o }); return {}; } }, Client: class { constructor(public o: unknown) {} } };
});

import { connectTemporal, temporalConfigFromEnv, temporalConnectionOptions } from "../src/client.js";

const CLOUD = { address: "prod-ns.a1b2c.tmprl.cloud:7233", namespace: "prod-ns.a1b2c", apiKey: "k-test" };

describe("Temporal connection options", () => {
  it("Cloud + API key: TLS on and the key sent, for the client and (same function) the worker", async () => {
    expect(temporalConnectionOptions(CLOUD)).toEqual({ address: CLOUD.address, tls: true, apiKey: "k-test" });
    await connectTemporal(CLOUD);
    expect(seen.at(-1)).toEqual({ who: "client", opts: { address: CLOUD.address, tls: true, apiKey: "k-test" } });
  });
  it("self-hosted private network: plaintext and no key", () => {
    expect(temporalConnectionOptions({ address: "temporal:7233", namespace: "default" })).toEqual({ address: "temporal:7233" });
  });
  it("a Temporal Cloud endpoint without an API key is refused at start-up", () => {
    expect(() => temporalConnectionOptions({ address: "x.y.tmprl.cloud:7233", namespace: "x.y" })).toThrow(/TEMPORAL_API_KEY/);
    expect(() => temporalConnectionOptions({ address: "us-east-1.aws.api.temporal.io:7233", namespace: "x.y" })).toThrow(/TEMPORAL_API_KEY/);
  });
  it("reads address, namespace and key from the environment", () => {
    expect(temporalConfigFromEnv({ TEMPORAL_ADDRESS: CLOUD.address, TEMPORAL_NAMESPACE: CLOUD.namespace, TEMPORAL_API_KEY: "k" })).toEqual({ address: CLOUD.address, namespace: CLOUD.namespace, apiKey: "k" });
    expect(temporalConfigFromEnv({}).apiKey).toBeUndefined();
  });
});
