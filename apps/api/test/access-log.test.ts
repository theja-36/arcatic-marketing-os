import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";

describe("access log (audit D-11)", () => {
  it("records the route pattern and status without ids, query strings or tokens", async () => {
    const lines: unknown[] = [];
    const app = buildApp({ corsOrigins: [], jobs: (async () => ({})) as never, verifyJwt: async () => ({ sub: "u1" }), resolveMembership: async () => ({ role: "owner", brandRestricted: false }), resolveApiKey: async () => null, userDb: () => fakeDb({ workspaces: [{ id: WS }] }).db, serviceDb: () => fakeDb().db, accessLog: (l) => lines.push(l) });
    await app.request(`/v1/workspaces/${WS}?token=hunter2`, { headers: { authorization: "Bearer secret-token" } });
    await app.request("/v1/nothing/secret-path", { headers: { authorization: "Bearer secret-token" } });
    await app.request("/health");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ method: "GET", status: 200 });
    expect((lines[0] as { route: string }).route).toContain(":workspaceId");
    expect(JSON.stringify(lines)).not.toMatch(/hunter2|secret-token|secret-path|11111111/);
  });
});
