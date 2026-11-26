import { describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { ApiDeps } from "../src/types.js";
import { fakeDb } from "./fake-db.js";

const WS = "11111111-1111-4111-8111-111111111111";

function invite(mailer: ApiDeps["mailer"]) {
  const svc = fakeDb({ workspaces: [{ name: "Click http://evil.test now" }], users: [{ email: "owner@example.test" }], workspace_members: [], workspace_invites: [{ id: "i1", email: "new@example.test", role: "editor" }] });
  const app = buildApp({
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null,
    resolveMembership: async () => ({ role: "owner", brandRestricted: false }),
    userDb: () => svc.db, serviceDb: () => svc.db, jobs: (async () => ({})) as never, appUrl: "https://app.example.test/", mailer,
  });
  return app.request(`/v1/workspaces/${WS}/invites`, { method: "POST", body: JSON.stringify({ email: "new@example.test", role: "editor" }), headers: { authorization: "Bearer t", "content-type": "application/json" } });
}

describe("invitation email", () => {
  it("sends the accept link, with no text the workspace chose", async () => {
    const send = vi.fn(async (_m: { to: string; subject: string; text: string }) => ({ sent: true as const, id: "m1" }));
    const res = await invite({ send } as never);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { token: string; emailed: boolean };
    expect(body.emailed).toBe(true);
    const mail = send.mock.calls[0]![0];
    expect(mail.to).toBe("new@example.test");
    expect(mail.text).toContain(`https://app.example.test/invite/${body.token}`);
    expect(mail.text).toContain("owner@example.test");
    expect(mail.subject + mail.text).not.toContain("evil.test");
  });
  it("still creates the invitation, and says no email went, when sending is off or fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const mailer of [null, { send: async () => ({ sent: false, reason: "email disabled" }) }, { send: async () => { throw new Error("smtp down"); } }]) {
      const res = await invite(mailer as never);
      expect(res.status).toBe(201);
      expect(await res.json()).toMatchObject({ emailed: false });
    }
  });
});
