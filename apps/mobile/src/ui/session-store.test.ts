import { describe, expect, it, vi } from "vitest";
import { sessionSet } from "./session-store";

describe("sessionSet (rows hidden for the session)", () => {
  it("adds and removes ids, telling every subscriber", () => {
    const set = sessionSet<string>();
    const heard = vi.fn();
    const stop = set.subscribe(heard);
    set.add("a");
    expect(set.get().has("a")).toBe(true);
    set.add("a"); // already there: nothing changes
    expect(heard).toHaveBeenCalledOnce();
    set.remove("a");
    expect(set.get().has("a")).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
  });
});
