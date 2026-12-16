// Whether a new figure is the person's own doing (06-motion, principles 1
// and 2): movement answers what they did here; a sync cross-fades.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ownApi, ownChange, ownChangeNow, takeOwnChange } from "./own-change";

describe("own changes", () => {
  it("discards a local write when a sync advances the records before Home returns", async () => {
    let revision = 1;
    await ownChange(
      async () => {
        revision++;
      },
      () => revision,
    );
    revision++;
    expect(takeOwnChange()).toBe(false);
  });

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

describe("ownChangeNow: what is landing on the screen", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("from the write's start until just after it lands, read by any number of amounts", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    vi.advanceTimersByTime(10_000);
    expect(ownChangeNow()).toBe(false);
    let land = () => {};
    const write = ownChange(
      () =>
        new Promise<void>((resolve) => {
          land = resolve;
        }),
    );
    expect(ownChangeNow()).toBe(true);
    expect(ownChangeNow()).toBe(true);
    land();
    await write;
    expect(ownChangeNow()).toBe(true);
    // What a sync brings later is nobody's doing here.
    vi.advanceTimersByTime(101);
    expect(ownChangeNow()).toBe(false);
  });

  it("a refused write changes nothing", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    vi.advanceTimersByTime(20_000);
    await expect(
      ownChange(() => Promise.reject(new Error("refused"))),
    ).rejects.toThrow("refused");
    expect(ownChangeNow()).toBe(false);
  });
});
