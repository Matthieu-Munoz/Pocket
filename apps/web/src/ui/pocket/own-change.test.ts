// Whether a new figure is the person's own doing (06-motion, principles 1
// and 2): movement answers what they did here; a sync cross-fades.
import { describe, expect, it } from "vitest";
import { ownApi, ownChange, takeOwnChange } from "./own-change";

describe("own changes", () => {
  it("waits for the next figure, once", async () => {
    await ownChange(async () => "saved");
    expect(takeOwnChange()).toBe(true);
    expect(takeOwnChange()).toBe(false);
  });

  it("counts from before the write lands: the figures may change first", async () => {
    let land = () => {};
    const write = ownChange(
      () =>
        new Promise<void>((resolve) => {
          land = resolve;
        }),
    );
    expect(takeOwnChange()).toBe(true);
    land();
    await write;
    expect(takeOwnChange()).toBe(false);
  });

  it("a refused write changed nothing", async () => {
    await expect(
      ownChange(() => Promise.reject(new Error("refused"))),
    ).rejects.toThrow("refused");
    expect(takeOwnChange()).toBe(false);
  });

  it("every write of a screen's API counts", async () => {
    const api = ownApi({ dueSkip: async (n: number) => n + 1 });
    expect(await api.dueSkip(1)).toBe(2);
    expect(takeOwnChange()).toBe(true);
  });
});
