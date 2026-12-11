// Ported from the service's setup.test.ts.
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { TestStore } from "../views/testing";

const TODAY = "2026-12-10" as IsoDate;

describe("setup.patch", () => {
  it("moves to a step, then finishes", () => {
    const s = new TestStore(null, TODAY);
    expect(s.ok({ type: "setup.patch", body: { step: "pots" } })).toEqual({
      step: "pots",
      doneAt: null,
    });
    expect(s.all("settings")[0]?.setupStep).toBe("pots");
    const done = s.ok({ type: "setup.patch", body: { done: true } });
    expect(done).toEqual({ step: null, doneAt: s.ctx.now });
    expect(s.all("settings")[0]).toMatchObject({
      setupStep: null,
      setupDoneAt: s.ctx.now,
    });
  });

  it("once done, finishing again keeps the first date and a step is ignored", () => {
    const s = new TestStore(null, TODAY);
    const done = s.ok({ type: "setup.patch", body: { done: true } });
    s.at("2026-12-11" as IsoDate);
    expect(s.run({ type: "setup.patch", body: { done: true } })).toEqual({
      writes: [],
      result: done,
      notes: [],
    });
    expect(s.ok({ type: "setup.patch", body: { step: "accounts" } })).toEqual(
      done,
    );
  });

  it("done wins over a step in the same patch", () => {
    const s = new TestStore(null, TODAY);
    const res = s.ok({
      type: "setup.patch",
      body: { step: "lines", done: true },
    });
    expect(res.step).toBeNull();
    expect(res.doneAt).not.toBeNull();
  });

  it("an empty patch on an empty store answers start-day and writes nothing", () => {
    const s = new TestStore(null, TODAY);
    expect(s.run({ type: "setup.patch", body: {} })).toEqual({
      writes: [],
      result: { step: "start-day", doneAt: null },
      notes: [],
    });
  });
});
