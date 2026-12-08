// engine-pots lane (Phase 4). "Proven by", roadmap §4 Phase 4.
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { potTargetPace, setAsideMonthly, spendFromPot } from "./pots";
import { NotImplementedError } from "./types";

const voyage = W.pots.find((p) => p.id === X.pots.voyage);
if (!voyage) throw new Error("no Voyage");

describe("pots (Phase 4)", () => {
  it.todo(
    "spendFromPot(18000, 25000): 250 € from a 180 € pot is 180 € (18000) from the pot, 70 € (7000) from the budget",
  );
  it.todo(
    "Voyage (1 800 €, 180 € owed back) at 200 €/month reaches 2 820 € (282000) in June 2027",
  );
  it.todo("setAsideMonthly(35000, 12): 350 € ÷ 12 is 29,17 € (2917)");

  it("is a stub until Phase 4", () => {
    const calls = [
      () => spendFromPot(18000, 25000),
      () => setAsideMonthly(35000, 12),
      () =>
        potTargetPace(
          { ...voyage, balance: 180000, owedBack: 18000 },
          W.lines,
          W.today as IsoDate,
        ),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
