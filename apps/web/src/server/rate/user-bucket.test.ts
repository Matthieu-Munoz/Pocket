// The per-user API bucket (accounts plan, Task A4): 300 requests a minute,
// refilled continuously, in memory.
import { beforeEach, describe, expect, it } from "vitest";
import {
  resetUserBuckets,
  takeToken,
  USER_BUCKET_CAPACITY,
} from "./user-bucket";

const T0 = new Date("2026-12-12T09:00:00Z").getTime();

beforeEach(() => resetUserBuckets());

describe("takeToken", () => {
  it("lets 300 requests through in a minute, refuses the 301st, then one more a second later", () => {
    expect(USER_BUCKET_CAPACITY).toBe(300);
    for (let i = 0; i < 300; i++) expect(takeToken("u1", T0)).toBe(true);
    expect(takeToken("u1", T0)).toBe(false);
    expect(takeToken("u1", T0 + 100)).toBe(false);
    expect(takeToken("u1", T0 + 1000)).toBe(true);
  });

  it("refills continuously, up to the capacity only", () => {
    for (let i = 0; i < 300; i++) takeToken("u1", T0);
    // 5 a second: 2 seconds give back 10.
    let granted = 0;
    while (takeToken("u1", T0 + 2000)) granted++;
    expect(granted).toBe(10);
    // An hour idle refills to 300, not more.
    granted = 0;
    while (takeToken("u1", T0 + 3_600_000)) granted++;
    expect(granted).toBe(300);
  });

  it("keeps one bucket per user", () => {
    for (let i = 0; i < 300; i++) takeToken("u1", T0);
    expect(takeToken("u1", T0)).toBe(false);
    expect(takeToken("u2", T0)).toBe(true);
  });
});
