// engine-close lane (Phase 5), close.ts part. "Proven by", roadmap §4 Phase 5;
// figures from docs/design/screens/month-close.md#the-example (novembre).
import { describe, expect, it } from "vitest";
import type { Cents, IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  closePreview,
  closeSnapshot,
  closeSpendingRows,
  lateChange,
} from "./close";
import {
  DEC,
  inputOf,
  NOV,
  potRepay,
  tx,
  worldWithNovembre,
} from "./close.testkit";
import { leftToSpend } from "./month";
import type { ClosePreview, MonthInput } from "./types";

const L = X.lines;
const stored = W.closes.find((c) => c.month === NOV)?.snapshot;
if (!stored) throw new Error("no novembre");

const reopened = inputOf(worldWithNovembre({ reopened: true }), NOV);
const validated = [
  {
    lineId: L.electricite,
    resolution: "validated" as const,
    amount: 7120 as Cents,
  },
];
const row = (p: ClosePreview, lineId: string) =>
  p.lines.find((l) => l.lineId === lineId);

describe("closePreview: novembre reopened, Électricité still to validate", () => {
  const preview = closePreview(reopened, validated);

  it("gives the month-close example's figures once Électricité is validated at 71,20 €", () => {
    expect(preview).toMatchObject({
      month: NOV,
      range: { start: "2026-11-05", end: "2026-12-04", days: 30 },
      income: 258000,
      carriedIn: 0,
      bills: 119168,
      savings: 32917,
      spending: 39070,
      unplanned: 51205,
      unplannedCount: 6,
      leftToSpend: 15640,
      rolloverCarried: 3000,
      leftover: 12640,
      planned: {
        income: 258000,
        bills: 118848,
        savings: 32917,
        spending: 47500,
      },
      unresolved: [],
      closeFirst: null,
      lateChange: 0,
    });
    expect(row(preview, L.electricite)).toMatchObject({
      planned: 6800,
      actual: 7120,
      rolloverCarry: 0,
    });
  });

  it("a rollover line 30 € under plan carries +30 € (3000) into the next month and out of the leftover (Cadeaux 90 of 120)", () => {
    expect(row(preview, L.cadeaux)).toEqual({
      lineId: L.cadeaux,
      kind: "spending",
      planned: 12000,
      actual: 9000,
      rolloverCarry: 3000,
    });
    expect(preview.leftToSpend - preview.leftover).toBe(3000);
  });

  it("matches the stored snapshot line by line, in plan order", () => {
    expect(closeSnapshot(preview)).toEqual(stored);
  });

  it("the leftover already sent to Voyage before the reopen is alreadySent (126,40 €)", () => {
    expect(preview.alreadySent).toEqual({
      potId: X.pots.voyage,
      amount: 12640,
    });
  });

  it("with no resolution, Électricité counts as skipped (planned 0, actual 0) and is listed unresolved", () => {
    const p = closePreview(reopened, []);
    expect(row(p, L.electricite)).toMatchObject({ planned: 0, actual: 0 });
    expect(p.unresolved.map((d) => [d.lineId, d.status, d.planned])).toEqual([
      [L.electricite, "due", 6800],
    ]);
    expect(p.bills).toBe(119168 - 7120);
    expect(p.planned.bills).toBe(118848 - 6800);
    expect(p.leftover).toBe(12640 + 7120);
  });

  it("a skipped resolution is skipped without being listed", () => {
    const p = closePreview(reopened, [
      { lineId: L.electricite, resolution: "skipped", amount: null },
    ]);
    expect(p.unresolved).toEqual([]);
    expect(row(p, L.electricite)).toMatchObject({ planned: 0, actual: 0 });
  });

  it("validated with no amount takes the planned amount", () => {
    const p = closePreview(reopened, [
      { lineId: L.electricite, resolution: "validated", amount: null },
    ]);
    expect(row(p, L.electricite)).toMatchObject({
      planned: 6800,
      actual: 6800,
    });
    expect(p.bills).toBe(119168 - 320);
  });

  it("agrees with leftToSpend on the month's last day once every item is settled", () => {
    const closed = inputOf(worldWithNovembre({ reopened: true }), NOV);
    const withElec: MonthInput = {
      ...closed,
      transactions: [
        ...closed.transactions,
        tx({ lineId: L.electricite, amount: 7120 as Cents }),
      ],
    };
    expect(closePreview(withElec, []).leftToSpend).toBe(
      leftToSpend(withElec, "2026-12-04" as IsoDate).leftToSpend,
    );
  });
});

describe("closePreview: other cases", () => {
  it("a rollover line 30 € over plan carries −30 € (−3000)", () => {
    const world = worldWithNovembre({
      reopened: true,
      extra: [tx({ lineId: L.cadeaux, amount: 6000 as Cents })],
    });
    const p = closePreview(inputOf(world, NOV), validated);
    expect(row(p, L.cadeaux)).toMatchObject({
      planned: 12000,
      actual: 15000,
      rolloverCarry: -3000,
    });
    expect(p.rolloverCarried).toBe(-3000);
    expect(p.leftover).toBe(p.leftToSpend + 3000);
  });

  it("a rollover carry in counts in the line's plan (décembre Cadeaux: 120 € + 30 € carried, 45 € spent)", () => {
    const p = closePreview(inputOf(W, DEC), []);
    expect(row(p, L.cadeaux)).toMatchObject({
      planned: 15000,
      actual: 4500,
      rolloverCarry: 10500,
    });
    // Cadeaux +30 € and novembre's late change −12 €
    expect(p.carriedIn).toBe(1800);
  });

  it("a pot-paid bill counts only its uncovered part in the bills total", () => {
    const assurance = tx({ lineId: L.assuranceAuto, amount: 35000 as Cents });
    const world = worldWithNovembre({ reopened: true, extra: [assurance] });
    const input = inputOf(world, NOV);
    const p = closePreview(
      {
        ...input,
        pendingTransfers: [
          ...input.pendingTransfers,
          potRepay(assurance, 11668, X.pots.provision),
        ],
      },
      validated,
    );
    expect(p.bills).toBe(119168 + 35000 - 11668);
    // Not planned in novembre: a row at planned 0 with what was paid.
    expect(row(p, L.assuranceAuto)).toMatchObject({
      planned: 0,
      actual: 35000,
    });
    expect(p.planned.bills).toBe(118848);
  });

  it("a validated pot-paid bill draws on its pot's available amount", () => {
    // Assurance auto planned in novembre instead of juillet.
    const world = worldWithNovembre({ reopened: true });
    const input = inputOf(world, NOV);
    const shifted: MonthInput = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.assuranceAuto ? { ...l, anchorMonth: NOV } : l,
      ),
    };
    const provision = input.pots.find((p) => p.id === X.pots.provision);
    const available = (provision?.balance ?? 0) - (provision?.owedBack ?? 0);
    expect(available).toBe(11668);
    const p = closePreview(shifted, [
      ...validated,
      { lineId: L.assuranceAuto, resolution: "validated", amount: null },
    ]);
    expect(p.bills).toBe(119168 + 35000 - 11668);
    expect(row(p, L.assuranceAuto)).toMatchObject({
      planned: 35000,
      actual: 35000,
    });
    // Planned bills leave out a bill paid from a pot (as Plan does).
    expect(p.planned.bills).toBe(118848);
  });

  it("before-Pocket entries count (first month)", () => {
    const world = worldWithNovembre({
      reopened: true,
      extra: [
        tx({ lineId: L.sorties, amount: 1500 as Cents, beforePocket: true }),
        tx({ amount: 2500 as Cents, beforePocket: true }),
      ],
    });
    const p = closePreview(inputOf(world, NOV), validated);
    expect(row(p, L.sorties)?.actual).toBe(4850 + 1500);
    expect(p.unplanned).toBe(51205 + 2500);
    expect(p.leftover).toBe(12640 - 4000);
  });

  it("a deleted row doesn't count; a refund comes off", () => {
    const world = worldWithNovembre({
      reopened: true,
      extra: [
        tx({ amount: 9999 as Cents, deletedAt: "2026-11-30T10:00:00.000Z" }),
        tx({ type: "refund", amount: 500 as Cents, lineId: L.sorties }),
        tx({ type: "refund", amount: 205 as Cents }),
      ],
    });
    const p = closePreview(inputOf(world, NOV), validated);
    expect(row(p, L.sorties)?.actual).toBe(4850 - 500);
    expect(p.unplanned).toBe(51205 - 205);
    expect(p.unplannedCount).toBe(6);
  });

  it("closeFirst is the server's: the engine returns null", () => {
    expect(closePreview(inputOf(W, DEC), []).closeFirst).toBeNull();
  });
});

describe("closeSnapshot", () => {
  it("drops unresolved, closeFirst, alreadySent and lateChange", () => {
    const p = closePreview(reopened, []);
    const s = closeSnapshot(p);
    expect(Object.keys(s).sort()).toEqual(Object.keys(stored).sort());
    expect(s).not.toHaveProperty("unresolved");
    expect(s).not.toHaveProperty("closeFirst");
    expect(s).not.toHaveProperty("alreadySent");
    expect(s).not.toHaveProperty("lateChange");
  });
});

describe("lateChange: novembre closed, recomputed from data", () => {
  const recompute = (opts: Parameters<typeof worldWithNovembre>[0]) =>
    closeSnapshot(closePreview(inputOf(worldWithNovembre(opts), NOV), []));

  it("the recompute before the 12 € was added equals the stored snapshot", () => {
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
    });
    expect(s).toEqual(stored);
    expect(lateChange(stored, s)).toBe(0);
  });

  it("a 12 € expense dated 3 Dec added after close: lateChange is −12 € (−1200), carried into December", () => {
    const s = recompute({ reopened: false });
    expect(s.leftToSpend).toBe(15640 - 1200);
    expect(lateChange(stored, s)).toBe(-1200);
    // The stored close is live: the preview carries the same figure.
    const p = closePreview(
      inputOf(worldWithNovembre({ reopened: false }), NOV),
      [],
    );
    expect(p.lateChange).toBe(-1200);
    expect(p.alreadySent).toBeNull();
  });

  it("the expense moved to décembre: 0 for novembre", () => {
    const moved = tx({
      amount: 1200 as Cents,
      date: "2026-12-06" as IsoDate,
    });
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
      extra: [moved],
    });
    expect(lateChange(stored, s)).toBe(0);
  });

  it("counted for décembre with countsFor: 0 for novembre", () => {
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
      extra: [
        tx({
          amount: 1200 as Cents,
          date: "2026-12-03" as IsoDate,
          countsFor: DEC,
        }),
      ],
    });
    expect(lateChange(stored, s)).toBe(0);
  });

  it("edited to 20 €: −2000", () => {
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
      extra: [tx({ amount: 2000 as Cents, date: "2026-12-03" as IsoDate })],
    });
    expect(lateChange(stored, s)).toBe(-2000);
  });

  it("a refund in a closed month: positive", () => {
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
      extra: [tx({ type: "refund", amount: 1500 as Cents })],
    });
    expect(lateChange(stored, s)).toBe(1500);
  });

  it("an expense on Cadeaux after close changes leftToSpend; the carry already made is not redone", () => {
    const s = recompute({
      reopened: false,
      drop: [X.transactions.horsPlanApresCloture],
      extra: [tx({ lineId: L.cadeaux, amount: 1000 as Cents })],
    });
    // The recompute's leftover doesn't move (the rollover carry absorbs it)…
    expect(s.leftover).toBe(stored.leftover);
    // …but the late change reads left to spend.
    expect(lateChange(stored, s)).toBe(-1000);
  });
});

describe("the rows under the Hors plan subtotal", () => {
  const cutoff = "2026-12-05T09:00:00.000Z";

  it("counts net cents and refunds, at the budget boundaries and overrides", () => {
    const part = tx({ date: "2026-11-05", paidFromPotId: X.pots.voyage });
    const refund = tx({
      type: "refund",
      amount: 159 as Cents,
      date: "2026-12-04",
    });
    const movedIn = tx({
      date: "2026-11-04",
      countsFor: NOV,
      createdAt: cutoff,
    });
    const input = {
      ...reopened,
      transactions: [
        part,
        refund,
        movedIn,
        tx({ date: "2026-12-05" }),
        tx({ countsFor: DEC }),
        tx({ lineId: L.courses }),
        tx({ deletedAt: cutoff }),
        tx({ type: "income" }),
      ],
      pendingTransfers: [potRepay(part, 333, X.pots.voyage)],
    };
    const snapshot = closeSnapshot(closePreview(input, []));
    expect(snapshot).toMatchObject({ unplanned: 1508, unplannedCount: 2 });
    const rows = closeSpendingRows(input, cutoff, snapshot);
    expect(rows.unplanned.map((r) => r.amount)).toEqual([667, -159, 1000]);
    expect(rows.late).toEqual([]);
  });

  it("follows the paying account calendar and includes late entries only on reopening", () => {
    const late = tx({ date: "2026-12-09" });
    const input = {
      ...reopened,
      accounts: reopened.accounts.map((a) =>
        a.id === late.accountId
          ? { ...a, monthStart: [{ fromMonth: NOV, startDay: 10 }] }
          : a,
      ),
      transactions: [
        tx({ date: "2026-11-09" }),
        late,
        tx({ date: "2026-12-10" }),
      ],
    };
    const frozen = closeSpendingRows(input, cutoff, {
      ...stored,
      unplanned: 0,
      unplannedCount: 0,
    });
    expect(frozen.unplanned).toEqual([]);
    expect(frozen.late).toEqual([{ tx: late, amount: 1000 }]);
    expect(closeSpendingRows(input, null)).toEqual({
      unplanned: frozen.late,
      late: [],
    });
  });

  it("withholds revised purchases even when offsetting edits preserve the total and count", () => {
    const first = tx({ amount: 1043 as Cents });
    const second = tx({ amount: 667 as Cents });
    const input = { ...reopened, transactions: [first, second] };
    const snapshot = closeSnapshot(closePreview(input, []));
    const updatedAt = "2026-12-08T10:00:00.000Z";
    const revised = {
      ...input,
      transactions: [
        { ...first, amount: 893 as Cents, updatedAt },
        { ...second, amount: 817 as Cents, updatedAt },
      ],
    };
    expect(snapshot).toMatchObject({ unplanned: 1710, unplannedCount: 2 });
    expect(closeSpendingRows(input, cutoff, snapshot).unplanned).toHaveLength(
      2,
    );
    expect(closeSpendingRows(revised, cutoff, snapshot).unplanned).toEqual([]);
    expect(
      closeSpendingRows(revised, null).unplanned.map((row) => row.amount),
    ).toEqual([893, 817]);
  });

  it("keeps the late note but never itemises an incomplete or edited snapshot", () => {
    const input = inputOf(worldWithNovembre(), NOV);
    const purchase = input.transactions.find((t) => t.amount === 3205);
    if (!purchase) throw new Error("no purchase");
    for (const transactions of [
      input.transactions.filter((t) => t !== purchase),
      input.transactions.map((t) =>
        t === purchase
          ? {
              ...t,
              amount: 3206 as Cents,
              updatedAt: "2026-12-08T10:00:00.000Z",
            }
          : t,
      ),
      [
        ...input.transactions.filter((t) => t !== purchase),
        tx({ amount: 2000 as Cents }),
        tx({ amount: 1205 as Cents }),
      ],
    ]) {
      const rows = closeSpendingRows({ ...input, transactions }, cutoff);
      expect(rows.unplanned).toEqual([]);
      expect(rows.late.map((r) => r.amount)).toEqual([1200]);
    }
  });
});

it("itemises before-Pocket rows when the budget input counts them", () => {
  const entry = tx({ beforePocket: true });
  const input = { ...reopened, transactions: [entry] };
  expect(closePreview(input, []).unplanned).toBe(1000);
  expect(closeSpendingRows(input, null).unplanned).toEqual([
    { tx: entry, amount: 1000 },
  ]);
});
