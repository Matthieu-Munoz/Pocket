// _Sans date fixe_ (sans-date round): one purchase, planned in full until it is
// made. Every reader of what a line still plans has to agree.
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { breakdownView } from "../ui/home-forecast";
import { remainingPlan } from "./account-left";
import { assignDelta } from "./checkin";
import { closePreview, closeSnapshot } from "./close";
import { likelyLines } from "./logging";
import { leftToSpend, lineProgress, moveSources } from "./month";
import { plannedAmount } from "./schedule";
import type { MonthInput } from "./types";
import { whatSuggestions } from "./what";

const DEC = "2026-12" as MonthKey;
const today = W.today as IsoDate;
const ID = "01939a00-0000-7000-8000-0000000c01ff" as Id;
const courses = W.lines.find((l) => l.id === X.lines.courses) as Line;

const coiffeur = (over: Partial<Line> = {}): Line => ({
  ...courses,
  id: ID,
  name: "Coiffeur",
  amount: 2500,
  frequency: "once",
  weekDay: null,
  anchorMonth: DEC,
  startMonth: DEC,
  endMonth: null,
  rollover: false,
  sortOrder: 99,
  undated: true,
  ...over,
});

let seq = 0;
const tx = (over: Partial<Transaction>): Transaction =>
  ({
    ...(W.transactions[0] as Transaction),
    id: `01939a00-0000-7000-8000-${(++seq).toString(16).padStart(12, "d")}`,
    type: "expense",
    amount: 2200,
    date: today,
    countsFor: null,
    lineId: ID,
    name: null,
    paidFromPotId: null,
    potId: null,
    toAccountId: null,
    toPotId: null,
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    ...over,
  }) as Transaction;

const base = buildMonthInput(W, DEC);
const world = (rows: Transaction[] = [], line = coiffeur()): MonthInput => ({
  ...base,
  lines: [...base.lines, line],
  transactions: [...base.transactions, ...rows],
});
const forecast = (i: MonthInput) => leftToSpend(i, today).forecast;
const progress = (i: MonthInput) =>
  lineProgress(i, today).find((p) => p.lineId === ID);
const before = forecast(base);

describe("a purchase with no date", () => {
  it("is planned in full, then settled by the first purchase", () => {
    expect(forecast(world())).toBe(before - 2500);
    expect(progress(world())?.done).toBe(false);
    const paid = world([tx({})]);
    expect(forecast(paid)).toBe(before - 2200);
    expect(progress(paid)).toMatchObject({ spent: 2200, done: true, over: 0 });
  });

  it("takes the difference from the month when it cost more, and adds a second one", () => {
    expect(forecast(world([tx({ amount: 3000 })]))).toBe(before - 3000);
    expect(forecast(world([tx({}), tx({ amount: 100 })]))).toBe(before - 2300);
  });

  it("is planned again once refunded, deleted or moved to another line", () => {
    const refunded = world([tx({}), tx({ type: "refund" })]);
    expect(forecast(refunded)).toBe(before - 2500);
    expect(progress(refunded)?.done).toBe(false);
    const part = world([tx({}), tx({ type: "refund", amount: 700 })]);
    expect(forecast(part)).toBe(before - 1500);
    const deleted = world([tx({ deletedAt: "2026-12-10T18:00:00.000Z" })]);
    expect(forecast(deleted)).toBe(before - 2500);
    expect(forecast(world([tx({ lineId: null })]))).toBe(before - 4700);
  });

  it("is made when a pot paid it, though it took nothing from the month", () => {
    const row = tx({ paidFromPotId: X.pots.voyage });
    const paid: MonthInput = {
      ...world([row]),
      pendingTransfers: [
        ...base.pendingTransfers,
        {
          ...(W.pendingTransfers[0] as (typeof W.pendingTransfers)[number]),
          id: "01939a00-0000-7000-8000-0000000c02ff" as Id,
          kind: "potRepay",
          sourceTransactionId: row.id,
          sourceMonth: null,
          fromPotId: X.pots.voyage,
          amount: 2200,
          doneAt: null,
          deletedAt: null,
        },
      ],
    };
    expect(progress(paid)).toMatchObject({ spent: 0, done: true });
    expect(forecast(paid)).toBe(before);
  });

  it("leaves an ordinary one-time line an envelope", () => {
    const line = coiffeur({ undated: undefined });
    expect(forecast(world([tx({})], line))).toBe(before - 2500);
    expect(progress(world([tx({})], line))).not.toHaveProperty("done");
  });

  it("ignores the flag beside values it doesn't go with", () => {
    for (const over of [
      { frequency: "weekly" },
      { rollover: true },
      { catchesUnplanned: true },
    ] as Partial<Line>[])
      expect(progress(world([], coiffeur(over)))).not.toHaveProperty("done");
  });

  it("gives and keeps nothing once made: accounts, moves, the breakdown", () => {
    const room = (i: MonthInput) =>
      moveSources(i, today, { lineId: null, amount: 1 }).spending.find(
        (s) => s.lineId === ID,
      )?.room;
    const kept = (i: MonthInput) =>
      remainingPlan(
        new Map(i.lines.map((l) => [l.id, l])),
        lineProgress(i, today),
      ).find((r) => r.line.id === ID)?.amount;
    const paid = world([tx({})]);
    expect([room(world()), kept(world())]).toEqual([2500, 2500]);
    expect([room(paid), kept(paid)]).toEqual([undefined, undefined]);
    for (const i of [world(), paid, world([tx({ amount: 3000 })])]) {
      const rest = breakdownView(i, leftToSpend(i, today));
      expect(rest.rows.reduce((sum, r) => sum + r.amount, 0)).toBe(forecast(i));
    }
    const saved = breakdownView(paid, leftToSpend(paid, today)).rows.find(
      (r) => r.key === "under",
    );
    expect(saved).toMatchObject({ label: "Moins cher que prévu", amount: 300 });
  });

  it("tells Point what choosing the line does", () => {
    const row = tx({ lineId: null });
    expect(assignDelta(world([row]), today, row.id, ID)).toBe(2500);
  });

  it("keeps its whole amount in a short first month", () => {
    const line = coiffeur({ frequency: "monthly", anchorMonth: null });
    const short: MonthInput = {
      ...world([], line),
      rules: base.rules.map((r, i) =>
        i === 0 ? { ...r, start: { day: "2026-12-20" as IsoDate } } : r,
      ) as MonthInput["rules"],
    };
    expect(plannedAmount(line, DEC, short)).toBe(2500);
  });
});

describe("Add, with a purchase with no date", () => {
  const likely = (i: MonthInput) =>
    likelyLines({ mode: "expense", month: DEC, today, ctx: i });
  it("puts it first, with its amount, until it is made", () => {
    const first = likely(world()).find((l) => l.line.kind === "spending");
    expect(first).toMatchObject({ line: { id: ID }, due: true, planned: 2500 });
    const what = whatSuggestions({
      mode: "expense",
      month: DEC,
      today,
      ctx: world(),
      query: "",
    });
    expect(what[0]).toMatchObject({ kind: "line", line: { id: ID } });
    const made = likely(world([tx({})]));
    expect(made.at(-1)).toMatchObject({ line: { id: ID }, due: false });
  });

  it("never fills the list: two at most come first", () => {
    const more = [1, 2, 3].map((n) =>
      coiffeur({
        id: `01939a00-0000-7000-8000-0000000c03f${n}` as Id,
        name: `Cadeau ${n}`,
      }),
    );
    const i = { ...base, lines: [...base.lines, ...more] };
    expect(likely(i).filter((l) => l.due && l.line.undated)).toHaveLength(2);
  });

  it("isn't due for a refund", () => {
    const refund = likelyLines({
      mode: "refund",
      month: DEC,
      today,
      ctx: world(),
    });
    expect(refund.find((l) => l.line.id === ID)?.due).toBe(false);
  });
});

describe("the close, with a purchase never made", () => {
  it("asks about it and counts it as skipped", () => {
    const preview = closePreview(world(), []);
    expect(preview.undone).toEqual([{ lineId: ID, planned: 2500 }]);
    expect(preview.lines.find((l) => l.lineId === ID)).toMatchObject({
      planned: 0,
      actual: 0,
    });
    expect(closeSnapshot(preview)).not.toHaveProperty("undone");
    expect(closePreview(world([tx({})]), []).undone).toBeUndefined();
  });
});
