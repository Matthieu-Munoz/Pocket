import type { Cents, Id, IsoDate, IsoDateTime } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { firstMonthWorld } from "@/ui/first-month/first-month.testing";
import {
  beginBody,
  beginFigure,
  beginStep,
  EMPTY_DRAFT,
  leaveDraft,
  lineSpoken,
  lineWhen,
  missingBalance,
  openingTotal,
  signedAmount,
} from "./first-month";

const { accounts: A, lines: L } = exampleIds;
const NOW = "2026-12-15T17:00:00.000Z" as IsoDateTime;
const day = (d: string) => d as IsoDate;
const cents = (n: number) => n as Cents;

describe("the last step's draft (design §1.3)", () => {
  const state = stateFromWorld(
    firstMonthWorld({ current: 115000, cash: 5000 }),
  );
  const step = beginStep(state, day("2026-12-15"), NOW);
  const figure = (draft = EMPTY_DRAFT) =>
    beginFigure(state, beginBody(step, draft), day("2026-12-15"), NOW);

  it("the worked example: 1 200 − 16 − 100 − 203 of Courses = 881 €, Salaire and Loyer not listed", () => {
    expect(step.lines.map((l) => [l.name, l.ticked])).toEqual([
      ["Téléphone", true],
      ["Épargne", true],
    ]);
    expect(openingTotal(step, EMPTY_DRAFT)).toBe(120000);
    expect(figure()).toBe(108400 - 20300);
  });

  it("follows a tick, an amount and a balance", () => {
    const phone = L.telephone as Id;
    const savings = L.epargneGenerale as Id;
    const unticked = { ...EMPTY_DRAFT, ticks: new Map([[phone, false]]) };
    expect(figure(unticked)).toBe(110000 - 20300);
    expect(beginBody(step, unticked).kept).toEqual([savings]);
    expect(
      figure({ ...EMPTY_DRAFT, amounts: new Map([[savings, cents(15000)]]) }),
    ).toBe(103400 - 20300);
    const cash = {
      ...EMPTY_DRAFT,
      balances: new Map([[A.especes as Id, cents(2000)]]),
    };
    expect(openingTotal(step, cash)).toBe(117000);
    expect(figure(cash)).toBe(105400 - 20300);
  });

  it("an emptied balance is asked for, and counts as it was until then", () => {
    const empty = {
      ...EMPTY_DRAFT,
      balances: new Map([[A.especes as Id, null]]),
    };
    expect(missingBalance(step, empty)).toBe(A.especes);
    expect(missingBalance(step, EMPTY_DRAFT)).toBeNull();
    expect(figure(empty)).toBe(108400 - 20300);
  });

  it("a balance typed before leaving holds until its account moves, for good", () => {
    const current = A.compteCourant as Id;
    const at = (balance: number) => ({
      ...step,
      accounts: step.accounts.map((a) =>
        a.id === current ? { ...a, balance: cents(balance) } : a,
      ),
    });
    const typed = {
      ...EMPTY_DRAFT,
      balances: new Map([[current, cents(125000)]]),
      ticks: new Map([[L.telephone as Id, false]]),
    };
    // While the step is open, what is typed wins over a synced row.
    expect(openingTotal(at(113000), typed)).toBe(130000);
    const left = leaveDraft(step, typed);
    expect(openingTotal(step, left)).toBe(130000);
    expect(openingTotal(at(113000), left)).toBe(118000);
    expect(beginBody(at(113000), left).balances[0]?.balance).toBe(113000);
    expect(left.ticks).toEqual(typed.ticks);
    // Left again, then the account back where it was: not brought back.
    const again = leaveDraft(at(113000), left);
    expect(openingTotal(step, again)).toBe(120000);
    // Emptied, then moved: nothing is asked for any more.
    const empty = leaveDraft(step, {
      ...EMPTY_DRAFT,
      balances: new Map([[current, null]]),
    });
    expect(missingBalance(step, empty)).toBe(current);
    expect(missingBalance(at(113000), empty)).toBeNull();
  });

  it("due today: unticked, until ticked", () => {
    const today = day("2026-12-20");
    const s = beginStep(state, today, NOW);
    expect(s.lines[0]).toMatchObject({ name: "Téléphone", dueToday: true });
    expect(beginBody(s, EMPTY_DRAFT).kept).toEqual([L.epargneGenerale]);
  });

  it("the last five days: the salary of janvier leaves the opening once ticked", () => {
    const today = day("2026-12-31");
    const s = beginStep(state, today, NOW);
    expect(s.lines).toEqual([]);
    expect(s.early.map((e) => e.name)).toEqual(["Salaire"]);
    expect(beginBody(s, EMPTY_DRAFT).early).toEqual([]);
    const body = beginBody(s, {
      ...EMPTY_DRAFT,
      early: new Set([L.salaire as Id]),
    });
    expect(body.early).toEqual([{ lineId: L.salaire, amount: 240000 }]);
    expect(beginFigure(state, body, today, NOW)).toBe(-120000 - 4800);
  });

  it("a row: its day, its sign, its spoken name", () => {
    const [phone] = step.lines;
    if (!phone) throw new Error("no line");
    expect(lineWhen(phone)).toBe("le 20");
    expect(lineWhen({ dueDate: day("2027-01-01") })).toBe("le 1er");
    expect(signedAmount("bill", cents(1600))).toBe(-1600);
    expect(signedAmount("income", cents(1600))).toBe(1600);
    expect(lineSpoken(phone, cents(1600))).toBe(
      "Téléphone, le 20, 16 euros prévus",
    );
  });
});
