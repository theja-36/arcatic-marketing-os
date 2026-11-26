import { describe, expect, it } from "vitest";
import { PostingTimesSchema, nextFreeSlots, readPostingTimes, zonedTime, type PostingTimes } from "../src/publishing/slots.js";

const iso = (list: Date[]) => list.map((d) => d.toISOString());
const WEEKDAYS = [1, 2, 3, 4, 5];
const india: PostingTimes = { timezone: "Asia/Kolkata", times: [{ time: "17:30", days: [1, 3] }, { time: "09:00", days: WEEKDAYS }] };
const wall = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m - 1, d, h, min);

describe("next free posting time", () => {
  // 2026-11-26 is a Thursday; 20:00Z is already Friday 01:30 in India
  const after = new Date("2026-11-26T20:00:00Z");

  it("reads days and times in the account's zone, earliest first", () => {
    expect(iso(nextFreeSlots(india, { after, count: 4 }))).toEqual([
      "2026-11-27T03:30:00.000Z", // Fri 09:00
      "2026-11-30T03:30:00.000Z", // Mon 09:00
      "2026-11-30T12:00:00.000Z", // Mon 17:30
      "2026-12-01T03:30:00.000Z", // Tue 09:00
    ]);
  });

  it("skips times that are taken, to the minute", () => {
    expect(iso(nextFreeSlots(india, { after, taken: ["2026-11-27T03:30:42+00:00", "2026-11-30T09:00:00+05:30"] }))).toEqual(["2026-11-30T12:00:00.000Z"]);
  });

  it("only gives times after the moment asked about", () => {
    expect(iso(nextFreeSlots(india, { after: new Date("2026-11-27T03:30:00Z") }))).toEqual(["2026-11-30T03:30:00.000Z"]);
  });

  it("does not hand out one moment twice when two rows name it", () => {
    const twice: PostingTimes = { timezone: "UTC", times: [{ time: "10:00", days: [5] }, { time: "10:00", days: [5] }] };
    expect(iso(nextFreeSlots(twice, { after, count: 2 }))).toEqual(["2026-11-27T10:00:00.000Z", "2026-12-04T10:00:00.000Z"]);
  });

  it("stops at the horizon", () => {
    expect(nextFreeSlots({ timezone: "UTC", times: [{ time: "10:00", days: [5] }] }, { after, count: 5, horizonDays: 14 })).toHaveLength(2);
    expect(nextFreeSlots({ timezone: "UTC", times: [] }, { after })).toEqual([]);
  });
});

describe("clock changes", () => {
  const zone = "America/New_York";

  it("keeps the local time across a change", () => {
    const sundays: PostingTimes = { timezone: zone, times: [{ time: "09:00", days: [0] }] };
    expect(iso(nextFreeSlots(sundays, { after: new Date("2027-03-01T00:00:00Z"), count: 2 }))).toEqual(["2027-03-07T14:00:00.000Z", "2027-03-14T13:00:00.000Z"]);
  });

  it("moves a time that never happens later, by the skipped hour", () => {
    expect(new Date(zonedTime(wall(2027, 3, 14, 2, 30), zone)).toISOString()).toBe("2027-03-14T07:30:00.000Z"); // 03:30 summer time
  });

  it("uses the first of a time that happens twice", () => {
    expect(new Date(zonedTime(wall(2027, 11, 7, 1, 30), zone)).toISOString()).toBe("2027-11-07T05:30:00.000Z");
  });
});

describe("stored posting times", () => {
  it("accepts a real zone and time", () => {
    expect(readPostingTimes(india)).toEqual(india);
  });

  it("treats anything unusable as none", () => {
    for (const v of [null, undefined, {}, { timezone: "UTC", times: [] }, { timezone: "Mars/Olympus", times: [{ time: "09:00", days: [1] }] }]) expect(readPostingTimes(v)).toBeNull();
  });

  it("refuses bad times and days", () => {
    const bad = (times: unknown) => PostingTimesSchema.safeParse({ timezone: "UTC", times }).success;
    expect(bad([{ time: "24:00", days: [1] }])).toBe(false);
    expect(bad([{ time: "9:00", days: [1] }])).toBe(false);
    expect(bad([{ time: "09:00", days: [] }])).toBe(false);
    expect(bad([{ time: "09:00", days: [7] }])).toBe(false);
  });
});
