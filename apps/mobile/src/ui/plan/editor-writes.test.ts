import { describe, expect, it, vi } from "vitest";
import { makeRefreshBehind, writeThenLeave } from "./editor-writes";

/** A promise and its resolve/reject, to hold a step open. */
function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("writeThenLeave (after wave 3a: the editor closes on the write)", () => {
  it("leaves as soon as the write succeeds, while the refresh is still running", async () => {
    const steps: string[] = [];
    const refresh = deferred();
    await writeThenLeave(
      async () => {
        steps.push("write");
      },
      () => steps.push("leave"),
      () => {
        steps.push("refresh");
        return refresh.promise;
      },
    );
    // Returned with the refresh still open: the editor is already gone.
    expect(steps).toEqual(["write", "leave", "refresh"]);
    refresh.resolve();
  });

  it("a failed write stays: no leave, no refresh, the error goes to the caller", async () => {
    const leave = vi.fn();
    const refresh = vi.fn(async () => {});
    await expect(
      writeThenLeave(
        async () => {
          throw new Error("500");
        },
        leave,
        refresh,
      ),
    ).rejects.toThrow("500");
    expect(leave).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a failed refresh behind is swallowed (the cache stays, the save is done)", async () => {
    const leave = vi.fn();
    await writeThenLeave(
      async () => {},
      leave,
      () => Promise.reject(new Error("offline")),
    );
    await flush();
    expect(leave).toHaveBeenCalledOnce();
  });
});

describe("makeRefreshBehind (undo after a quick close)", () => {
  /** A store-like refresh: a call while one runs gets that one (refresh coalesces). */
  function coalescingRefresh() {
    const runs: ReturnType<typeof deferred>[] = [];
    let running: Promise<void> | null = null;
    const refresh = () => {
      if (running) return running;
      const run = deferred();
      runs.push(run);
      const p = run.promise.finally(() => {
        if (running === p) running = null;
      });
      running = p;
      return p;
    };
    return { refresh, runs };
  }

  it("a refresh asked while the editor's runs starts a new fetch after it, never sharing the stale one", async () => {
    const { refresh, runs } = coalescingRefresh();
    const behind = makeRefreshBehind(refresh);
    const first = behind(); // after the archive
    const second = behind(); // after its undo, before the first is back
    expect(runs).toHaveLength(1);
    runs[0]?.resolve();
    await first;
    await flush();
    // The undo's refresh went out after the archive's ended.
    expect(runs).toHaveLength(2);
    runs[1]?.resolve();
    await second;
  });

  it("goes again after a failed one", async () => {
    const { refresh, runs } = coalescingRefresh();
    const behind = makeRefreshBehind(refresh);
    const first = behind();
    const second = behind();
    runs[0]?.reject(new Error("offline"));
    await expect(first).rejects.toThrow("offline");
    await flush();
    expect(runs).toHaveLength(2);
    runs[1]?.resolve();
    await expect(second).resolves.toBeUndefined();
  });

  it("with nothing running, one fetch", async () => {
    const { refresh, runs } = coalescingRefresh();
    const behind = makeRefreshBehind(refresh);
    const one = behind();
    expect(runs).toHaveLength(1);
    runs[0]?.resolve();
    await one;
    const two = behind();
    await flush();
    expect(runs).toHaveLength(2);
    runs[1]?.resolve();
    await two;
  });
});
