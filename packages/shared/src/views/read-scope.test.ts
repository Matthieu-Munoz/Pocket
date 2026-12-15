// The read scope (Phase 7, F1): kept within one read, gone after it, so a
// store whose state is one object answers each read with its records.
import { describe, expect, it } from "vitest";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import type { LocalState } from "../local/types";
import { homeBundle } from "./home";
import { inReadScope, scoped } from "./read-scope";
import { TestStore, txRow } from "./testing";

describe("inReadScope", () => {
  it("keeps an answer within the read, computes it again outside", () => {
    const state = {} as LocalState;
    let made = 0;
    const make = () => ++made;
    expect(scoped(state, "k", make)).toBe(1);
    expect(scoped(state, "k", make)).toBe(2);
    inReadScope(state, () => {
      expect(scoped(state, "k", make)).toBe(3);
      expect(scoped(state, "k", make)).toBe(3);
      inReadScope(state, () => expect(scoped(state, "k", make)).toBe(3));
    });
    expect(scoped(state, "k", make)).toBe(4);
  });

  it("drops the memo when the read throws", () => {
    const state = {} as LocalState;
    expect(() =>
      inReadScope(state, () => {
        scoped(state, "k", () => 1);
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(scoped(state, "k", () => 2)).toBe(2);
  });

  it("a store's one state object: the next bundle sees a late change written in between", () => {
    const today = "2026-12-10" as IsoDate;
    const s = new TestStore(W, today);
    const live: LocalState = {
      get: (k, id) => s.state.get(k, id),
      all: (k) => s.state.all(k),
      record: (k, id) => s.state.record(k, id),
      records: (k) => s.state.records(k),
    };
    const lateOf = () => {
      const b = homeBundle(live, { today });
      if (b.kind !== "month") throw new Error("no month");
      return b.months.find((m) => m.month === "2026-11")?.lateChange;
    };
    const before = lateOf();
    // A 30 € expense dated in novembre, closed: a late change.
    s.put(
      "transaction",
      txRow({
        id: "01939a00-0000-7000-8000-00000000aa01" as Id,
        accountId: X.accounts.compteCourant,
        amount: 3000,
        date: "2026-11-20" as IsoDate,
      }),
    );
    expect(lateOf()).toBe((before ?? 0) - 3000);
  });
});
