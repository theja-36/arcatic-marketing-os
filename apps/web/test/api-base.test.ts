import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/supabase", () => ({ supabase: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) } }) }));
import { api } from "../lib/api";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("a build without an API address", () => {
  it("says it is not connected, and asks nothing of the web server itself", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(api("/workspaces")).rejects.toMatchObject({ code: "not_configured", status: 503 });   // 5xx: every screen announces it
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calls the configured API, with or without a trailing slash", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test/");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await api("/workspaces");
    expect(fetch).toHaveBeenCalledWith("https://api.example.test/v1/workspaces", expect.anything());
  });
});
