import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "./example-world";
import { buildMonthInput } from "./month-input";

const DEC = "2026-12" as MonthKey;

describe("buildMonthInput", () => {
  const input = buildMonthInput(W, DEC);

  it("names the month and its range", () => {
    expect(input.month).toBe("2026-12");
    expect(input.range).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
    expect(input.rules).toEqual(W.rules);
  });

  it("drops the baseline-excluded lines (Ordinateur) and their transactions", () => {
    expect(input.lines.map((l) => l.id)).not.toContain(X.lines.ordinateur);
    expect(input.lines).toHaveLength(W.lines.length - 1);
    expect(
      input.transactions.filter((t) => t.lineId === X.lines.ordinateur),
    ).toEqual([]);
    expect(input.transactions.map((t) => t.id)).not.toContain(
      X.transactions.ordinateurNovembre,
    );
    expect(input.transactions).toHaveLength(W.transactions.length - 2);
  });

  it("keeps everything else of the world, unfiltered by month", () => {
    expect(input.accounts).toEqual(W.accounts);
    expect(
      input.pots.map(({ balance: _b, owedBack: _o, ...pot }) => pot),
    ).toEqual(W.pots);
    expect(input.overrides).toEqual(W.overrides);
    expect(input.carried).toEqual(W.carried);
    expect(input.pendingTransfers).toEqual(W.pendingTransfers);
    expect(input.closes).toEqual(W.closes);
    // The 1 December pot-paid train tickets fall in novembre: still there.
    expect(input.transactions.map((t) => t.id)).toContain(
      X.transactions.billetsDeTrain,
    );
  });

  it("gives each pot its balance and owed back over the whole world (Voyage 1 800 €, 180 € owed back)", () => {
    const voyage = input.pots.find((p) => p.id === X.pots.voyage);
    expect(voyage).toMatchObject({ balance: 180000, owedBack: 18000 });
  });

  it("drops overrides, carried entries and pending transfers tied to an excluded line", () => {
    const ordinateur = X.lines.ordinateur;
    const extra = buildMonthInput(
      {
        ...W,
        overrides: [
          {
            id: X.carried.resteAout,
            lineId: ordinateur,
            month: DEC,
            amount: 0,
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
        carried: [
          ...W.carried,
          {
            ...(W.carried[0] as (typeof W.carried)[number]),
            lineId: ordinateur,
          },
        ],
        pendingTransfers: [
          ...W.pendingTransfers,
          {
            ...(W.pendingTransfers[0] as (typeof W.pendingTransfers)[number]),
            sourceTransactionId: X.transactions.ordinateurDecembre,
          },
        ],
      },
      DEC,
    );
    expect(extra.overrides).toEqual([]);
    expect(extra.carried).toEqual(W.carried);
    expect(extra.pendingTransfers).toEqual(W.pendingTransfers);
  });

  it("does not touch the world it reads", () => {
    expect(W.lines.map((l) => l.id)).toContain(X.lines.ordinateur);
  });
});
