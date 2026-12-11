import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { leftToSpend } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { stateFromWorld } from "../fixtures/state-from-world";
import { monthInputFor } from "./month-input";
import { TestStore, txRow } from "./testing";

const DEC = "2026-12" as MonthKey;

describe("monthInputFor", () => {
  it("the golden figure: 78565 left to spend in décembre", () => {
    const input = monthInputFor(stateFromWorld(W), DEC);
    expect(leftToSpend(input, W.today).leftToSpend).toBe(78565);
  });

  it("gives every month the engine figures the world's own input gives", () => {
    const state = stateFromWorld(W);
    for (const m of ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]) {
      const month = m as MonthKey;
      const mine = leftToSpend(monthInputFor(state, month), W.today);
      const world = leftToSpend(buildMonthInput(W, month), W.today);
      expect(mine, m).toEqual(world);
    }
  });

  it("pots carry their balances over the whole history", () => {
    const input = monthInputFor(stateFromWorld(W), DEC);
    expect(input.pots.find((p) => p.id === X.pots.voyage)?.balance).toBe(
      buildMonthInput(W, DEC).pots.find((p) => p.id === X.pots.voyage)?.balance,
    );
  });

  it("a transaction whose line was deleted reads as hors plan (design §7.3)", () => {
    const s = new TestStore(W, "2026-12-10" as IsoDate);
    const id = "0193a5b2-7c00-7000-8000-00000000beef" as Id;
    s.put(
      "transaction",
      txRow({
        id,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.sorties,
      }),
    );
    s.ok({ type: "line.delete", id: X.lines.sorties });
    const tx = monthInputFor(s.state, DEC).transactions.find(
      (t) => t.id === id,
    );
    expect(tx?.lineId).toBeNull();
    // The record itself keeps its line id: a merge may bring the line back.
    expect(s.get("transaction", id)?.lineId).toBe(X.lines.sorties);
  });

  it("tags read as names", () => {
    const input = monthInputFor(stateFromWorld(W), DEC);
    const tagged = W.transactions.find((t) => t.tags.length > 0);
    expect(input.transactions.find((t) => t.id === tagged?.id)?.tags).toEqual(
      tagged?.tags,
    );
  });
});
