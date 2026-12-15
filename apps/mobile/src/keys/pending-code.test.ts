// The code a link brought, between the link and the confirmation.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPendingCode, PENDING_CODE_MS } from "./pending-code";

let now = 1_000_000;
beforeEach(() => {
  now = 1_000_000;
});
const make = () => createPendingCode(() => now);

describe("the pending code", () => {
  it("is taken once", () => {
    const pending = make();
    expect(pending.take()).toBeNull();
    pending.put("a");
    expect(pending.waiting()).toBe(true);
    expect(pending.take()).toBe("a");
    expect(pending.waiting()).toBe(false);
    expect(pending.take()).toBeNull();
  });

  it("one at a time, the latest wins", () => {
    const pending = make();
    pending.put("a");
    pending.put("b");
    expect(pending.take()).toBe("b");
    expect(pending.take()).toBeNull();
  });

  it("is forgotten after 5 minutes, or if the clock went back", () => {
    expect(PENDING_CODE_MS).toBe(300_000);
    const pending = make();
    pending.put("a");
    now += PENDING_CODE_MS - 1;
    expect(pending.waiting()).toBe(true);
    now += 1;
    expect(pending.waiting()).toBe(false);
    expect(pending.take()).toBeNull();
    pending.put("b");
    now -= 1;
    expect(pending.take()).toBeNull();
  });

  it("tells its listeners of a put and a take", () => {
    const pending = make();
    const told = vi.fn();
    const stop = pending.subscribe(told);
    pending.put("a");
    pending.take();
    expect(told).toHaveBeenCalledTimes(2);
    stop();
    pending.put("b");
    expect(told).toHaveBeenCalledTimes(2);
  });
});
