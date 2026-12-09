import type { Id, LineOverride, MonthKey } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  leaveGate,
  makeRefreshBehind,
  type OverrideEdit,
  overridesWithEdits,
  writeThenLeave,
} from "./editor-writes";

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
  it("leaves as soon as the write succeeds; the refresh waits until the editor is gone", async () => {
    const steps: string[] = [];
    const refresh = deferred();
    let gone: (() => void) | null = null;
    await writeThenLeave(
      async () => {
        steps.push("write");
      },
      (afterGone) => {
        steps.push("leave");
        gone = afterGone;
      },
      () => {
        steps.push("refresh");
        return refresh.promise;
      },
    );
    // Returned on the write: nothing competes with the close for the JS
    // thread (the refresh's bootstrap, emit and saveCache took 1 to 1.5 s).
    expect(steps).toEqual(["write", "leave"]);
    expect(gone).not.toBeNull();
    (gone as unknown as () => void)();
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
    const refresh = vi.fn(() => Promise.reject(new Error("offline")));
    await writeThenLeave(
      async () => {},
      (gone) => {
        leave();
        gone();
      },
      refresh,
    );
    await flush();
    expect(leave).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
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

describe("leaveGate (the refresh starts once the editor has gone)", () => {
  it("runs what was armed when the editor goes, on a later task, once", () => {
    const later: (() => void)[] = [];
    const gate = leaveGate((run) => later.push(run));
    const refresh = vi.fn();
    gate.arm(refresh);
    expect(refresh).not.toHaveBeenCalled();
    gate.gone();
    // Not inside the unmount's commit: after it, so the close goes first.
    expect(refresh).not.toHaveBeenCalled();
    expect(later).toHaveLength(1);
    later[0]?.();
    expect(refresh).toHaveBeenCalledOnce();
    gate.gone();
    expect(later).toHaveLength(1);
  });

  it("leaving with nothing armed (a close with no write) runs nothing", () => {
    const defer = vi.fn();
    const gate = leaveGate(defer);
    gate.gone();
    expect(defer).not.toHaveBeenCalled();
  });
});

describe("overridesWithEdits (Montants différents is right while the refresh runs)", () => {
  const LINE = "11111111-1111-4111-8111-111111111111" as Id;
  const row = (month: string, amount: number): LineOverride =>
    ({ lineId: LINE, month: month as MonthKey, amount }) as LineOverride;
  const JAN = "2027-01" as MonthKey;
  const FEB = "2027-02" as MonthKey;
  const cached = [row("2027-01", 0)];

  it("a deleted month leaves the list at once, though the cache still holds it", () => {
    const edits: OverrideEdit[] = [{ month: JAN, override: null }];
    expect(overridesWithEdits(LINE, cached, edits)).toEqual([]);
  });

  it("a month set with Changer pour un mois shows at once, in month order", () => {
    const edits: OverrideEdit[] = [
      { month: FEB, override: row("2027-02", 82000) },
    ];
    expect(
      overridesWithEdits(LINE, cached, edits).map((o) => [o.month, o.amount]),
    ).toEqual([
      ["2027-01", 0],
      ["2027-02", 82000],
    ]);
  });

  it("the latest write for a month wins: deleted, then put back by Annuler", () => {
    const edits: OverrideEdit[] = [
      { month: JAN, override: null },
      { month: JAN, override: row("2027-01", 0) },
    ];
    expect(overridesWithEdits(LINE, [], edits)).toEqual([row("2027-01", 0)]);
  });

  it("with no edit it is the line's cached overrides, other lines left out", () => {
    const other = { ...row("2027-03", 5), lineId: "other" } as LineOverride;
    expect(overridesWithEdits(LINE, [...cached, other], [])).toEqual(cached);
  });
});
