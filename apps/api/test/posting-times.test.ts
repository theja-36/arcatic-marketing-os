import { randomBytes } from "node:crypto";
import { docFrom } from "@arcatic/core";
import { describe, expect, it, vi } from "vitest";
import { memDb } from "../../../packages/jobs/test/mem-db.js";
import { buildApp } from "../src/app.js";
import type { ApiDeps, Membership } from "../src/types.js";

const WS = "11111111-1111-4111-8111-111111111111";
const BRAND = "33333333-3333-4333-8333-333333333333";
const CI = "55555555-5555-4555-8555-555555555555";
const FB = "66666666-6666-4666-8666-666666666666";
const LI = "77777777-7777-4777-8777-777777777777";
const DAY = 86_400_000;

const daily = (time: string, timezone = "UTC") => ({ timezone, times: [{ time, days: [0, 1, 2, 3, 4, 5, 6] }] });
const account = (id: string, channel: string, posting_times: unknown = null) => ({
  id, workspace_id: WS, brand_id: null, channel, transport: "postiz", provider: `postiz:${channel}`, external_id: `pz-${channel}`, display_name: `@${channel}`,
  status: "active", enabled: true, min_role: "editor", secret_id: null, settings: {}, posting_times,
});
/** The next time of day `time` (UTC) that is more than a minute away. */
const nextAt = (time: string) => {
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T${time}:00Z`);
  return new Date(today > Date.now() + 60_000 ? today : today + DAY).toISOString();
};
const after = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();

function setup(role: Membership["role"], accounts: ReturnType<typeof account>[], schedules: Array<Record<string, unknown>> = [], opts: { refuseInserts?: number } = {}) {
  const m = memDb({
    brands: [{ id: BRAND, workspace_id: WS }],
    content_items: [{ id: CI, type: "social_post", title: "Opening", workspace_id: WS, brand_id: BRAND, status: "draft", approved_version_id: null, current_version_id: "v1" }],
    content_versions: [{ id: "v1", body: { format: 1, doc: docFrom([["body", "We open on Monday."]]) }, media_asset_ids: [] }],
    connected_accounts: accounts,
    schedules: schedules.map((s) => ({ workspace_id: WS, brand_id: BRAND, content_item_id: "another", status: "scheduled", enabled: true, revision: 0, channel_settings: {}, text_override: null, media_asset_ids: null, ...s })),
    media_assets: [],
    subscriptions: [{ workspace_id: WS, plan: { limits: { max_connected_accounts: 5 } } }],
  });
  // memDb has no unique indexes: stand in for the database refusing a queue time someone just took
  let refusals = opts.refuseInserts ?? 0;
  const db = {
    ...m.db,
    from: (table: string) => {
      const q = m.db.from(table);
      if (table !== "schedules") return q;
      const insert = q.insert;
      q.insert = (rows: Array<Record<string, unknown>>) => {
        if (refusals-- <= 0) return insert(rows);
        // the other person's post now holds the first time this insert asked for
        m.tables.schedules!.push({ workspace_id: WS, connected_account_id: rows[0]!.connected_account_id, publish_at: rows[0]!.publish_at, status: "scheduled", queued: true });
        const refused = { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "schedules_one_queued_per_slot"' } };
        return { select: () => Promise.resolve(refused) };
      };
      return q;
    },
  };
  const publishSchedule = vi.fn(async () => undefined);
  const deps: ApiDeps = {
    corsOrigins: [], verifyJwt: async () => ({ sub: "u1" }), resolveApiKey: async () => null, resolveMembership: async () => ({ role, brandRestricted: false }),
    userDb: () => db, serviceDb: () => db, jobs: (async () => ({ publishSchedule })) as never, encryptionKey: randomBytes(32).toString("base64"),
  };
  const app = buildApp(deps);
  const call = (method: string, path: string, payload?: unknown) =>
    app.request(`/v1/workspaces/${WS}${path}`, { method, body: payload === undefined ? undefined : JSON.stringify(payload), headers: { authorization: "Bearer t", "content-type": "application/json" } });
  const queue = (...ids: string[]) => call("POST", `/brands/${BRAND}/content/${CI}/publish`, { publishAt: "queue", targets: ids.map((accountId) => ({ accountId })) });
  const mine = () => m.tables.schedules!.filter((s) => s.content_item_id === CI);
  return { call, queue, mine, tables: m.tables, publishSchedule };
}

describe("posting times", () => {
  const path = `/connected-accounts/${FB}/posting-times`;

  it("are saved by an admin and cleared by an empty list", async () => {
    const { call, tables } = setup("admin", [account(FB, "facebook")]);
    expect((await call("PUT", path, daily("09:30", "Asia/Kolkata"))).status).toBe(200);
    expect(tables.connected_accounts![0]!.posting_times).toEqual(daily("09:30", "Asia/Kolkata"));
    expect((await call("PUT", path, { timezone: "UTC", times: [] })).status).toBe(200);
    expect(tables.connected_accounts![0]!.posting_times).toBeNull();
  });

  it("can't be changed by an editor, and refuse an unknown zone or time", async () => {
    const editor = setup("editor", [account(FB, "facebook")]);
    expect((await editor.call("PUT", path, daily("09:30"))).status).toBe(403);
    const admin = setup("admin", [account(FB, "facebook")]);
    expect((await admin.call("PUT", path, daily("09:30", "Mars/Olympus"))).status).toBe(422);
    expect((await admin.call("PUT", path, daily("25:00"))).status).toBe(422);
    expect(admin.tables.connected_accounts![0]!.posting_times).toBeNull();
  });
});

describe("adding to the queue", () => {
  const ten = nextAt("10:00");

  it("gives each account its own next free time, in its own zone", async () => {
    const { queue, mine, publishSchedule } = setup("editor", [account(FB, "facebook", daily("10:00")), account(LI, "linkedin", daily("18:00", "Asia/Kolkata"))]);
    const res = await queue(FB, LI);
    expect(res.status).toBe(201);
    const evening = nextAt("12:30"); // 18:00 in India
    expect((await res.json()).times).toEqual([{ accountId: FB, publishAt: ten }, { accountId: LI, publishAt: evening }]);
    expect(mine().map((s) => [s.publish_at, s.timezone, s.queued])).toEqual([[ten, "UTC", true], [evening, "Asia/Kolkata", true]]);
    expect(publishSchedule).toHaveBeenCalledTimes(2);
  });

  it("passes over times already used on that account, however they were set and whichever brand used them", async () => {
    const { queue, mine } = setup("editor", [account(FB, "facebook", daily("10:00"))], [
      { id: "a", connected_account_id: FB, publish_at: ten, brand_id: "another-brand", queued: false },
      { id: "b", connected_account_id: FB, publish_at: after(ten, 1), queued: true },
      { id: "c", connected_account_id: FB, publish_at: after(ten, 2), status: "cancelled" },
      { id: "d", connected_account_id: LI, publish_at: after(ten, 2) },
    ]);
    expect((await queue(FB)).status).toBe(201);
    expect(mine()[0]!.publish_at).toBe(after(ten, 2));
  });

  it("schedules nothing when an account has no posting times", async () => {
    const { queue, mine } = setup("editor", [account(FB, "facebook", daily("10:00")), account(LI, "linkedin")]);
    const res = await queue(FB, LI);
    expect(res.status).toBe(422);
    expect(JSON.stringify((await res.json()).error.details)).toMatch(/@linkedin: no posting times yet/);
    expect(mine()).toHaveLength(0);
  });

  it("picks again when someone else takes the time first", async () => {
    const { queue, mine } = setup("editor", [account(FB, "facebook", daily("10:00"))], [], { refuseInserts: 1 });
    expect((await queue(FB)).status).toBe(201);
    expect(mine().map((s) => s.publish_at)).toEqual([after(ten, 1)]);
  });

  it("gives up with a clear message if the queue keeps changing", async () => {
    const { queue, mine, publishSchedule } = setup("editor", [account(FB, "facebook", daily("10:00"))], [], { refuseInserts: 3 });
    const res = await queue(FB);
    expect(res.status).toBe(409);
    expect((await res.json()).error.message).toMatch(/queue changed/);
    expect(mine()).toHaveLength(0);
    expect(publishSchedule).not.toHaveBeenCalled();
  });

  it("shows each account's next free time before anything is added", async () => {
    const { call } = setup("editor", [account(FB, "facebook", daily("10:00")), account(LI, "linkedin")], [{ id: "a", connected_account_id: FB, publish_at: ten }]);
    const res = await call("GET", `/brands/${BRAND}/content/${CI}/publish-options`);
    expect((await res.json()).accounts.map((a: { id: string; next_slot: string | null }) => [a.id, a.next_slot])).toEqual([[FB, after(ten, 1)], [LI, null]]);
  });

  it("lets go of the queue time when the post is moved by hand", async () => {
    const S = "88888888-8888-4888-8888-888888888888";
    const { call, tables } = setup("editor", [account(FB, "facebook", daily("10:00"))], [{ id: S, content_item_id: CI, connected_account_id: FB, publish_at: ten, queued: true }]);
    expect((await call("PATCH", `/brands/${BRAND}/schedules/${S}`, { enabled: false })).status).toBe(200);
    expect(tables.schedules![0]!.queued).toBe(true);
    expect((await call("PATCH", `/brands/${BRAND}/schedules/${S}`, { publishAt: after(ten, 3) })).status).toBe(200);
    expect(tables.schedules![0]!.queued).toBe(false);
  });
});
