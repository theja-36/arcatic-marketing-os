import { describe, expect, it } from "vitest";
import { CHANNEL_CAPABILITIES, METRIC_KEYS, metricState } from "../src/index.js";

const ok = { status: "active", enabled: true, last_synced_at: "2026-11-18T00:00:00Z" };

describe("channel capabilities", () => {
  it("never claims comment reading: no provider integration exists", () => {
    for (const c of Object.values(CHANNEL_CAPABILITIES)) expect(c.commentsRead).toBe("not_integrated");
  });
  it("only lists known metric keys", () => {
    for (const c of Object.values(CHANNEL_CAPABILITIES)) for (const m of c.metrics) expect(METRIC_KEYS).toContain(m);
  });
});

describe("metricState keeps the four 'empty' situations apart", () => {
  it("unsupported metric is not zero, even with a value of 0", () => {
    expect(metricState("instagram", "impressions", 0, [ok]).state).toBe("unsupported");
    expect(metricState("wordpress", "likes", null, [ok]).state).toBe("unsupported");
  });
  it("no connected account", () => {
    expect(metricState("x", "impressions", null, []).state).toBe("no_source");
    expect(metricState("x", "impressions", 5, [{ ...ok, enabled: false }]).state).toBe("no_source");
  });
  it("account needs reconnecting", () => {
    expect(metricState("x", "impressions", null, [{ ...ok, status: "refresh_needed" }]).state).toBe("needs_reconnect");
  });
  it("supported + connected + never synced is 'no data yet', not zero", () => {
    expect(metricState("x", "impressions", null, [ok]).state).toBe("no_data_yet");
    expect(metricState("x", "impressions", 0, [{ ...ok, last_synced_at: null }]).state).toBe("no_data_yet");
  });
  it("a synced zero is a real zero; a number is a value", () => {
    expect(metricState("x", "impressions", 0, [ok]).state).toBe("zero");
    expect(metricState("x", "impressions", 12, [ok])).toEqual({ state: "value", value: 12 });
  });
  it("sample data is allowed without a real account but is still checked against support", () => {
    expect(metricState("instagram", "saves", 40, [], { sample: true })).toEqual({ state: "value", value: 40 });
    expect(metricState("instagram", "impressions", 40, [], { sample: true }).state).toBe("unsupported");
  });
});

import { checkReply } from "../src/index.js";
describe("checkReply", () => {
  it("passes a short clean reply", () => expect(checkReply("Thank you!", "instagram", ["cheap"]).passed).toBe(true));
  it("flags empty, blocked words and over-length", () => {
    expect(checkReply("  ", "instagram", []).issues[0]?.code).toBe("empty");
    expect(checkReply("This is Cheap", "instagram", ["cheap"]).issues.map((i) => i.code)).toContain("banned_word");
    expect(checkReply("a".repeat(300), "x", []).issues.map((i) => i.code)).toContain("too_long");
  });
});
