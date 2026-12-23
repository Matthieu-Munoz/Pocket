// Clôture's sharing, as the lock's prototype draws it (cloture-point/app.js:
// November's 126,40 €, Voyage 1 673,60 €, Épargne générale 4 080 €,
// Assurance auto 116,68 €, December's 31 days).
import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import {
  CLOSE_SHARE_START,
  type CloseShareInput,
  closeShareChoose,
  closeShareSet,
  closeShareStep,
  closeShareView,
} from "./close-share";

const V = "v" as Id;
const A = "a" as Id;
const pots = [
  { id: V, balance: 167360, available: 167360 },
  { id: "e" as Id, balance: 408000, available: 408000 },
  { id: A, balance: 11668, available: 11668 },
];
const left: CloseShareInput = { leftover: 12640, pots, nextMonthDays: 31 };

describe("closeShareView", () => {
  it("nothing chosen in advance: Clôturer says so; December adds 4 € a day", () => {
    const v = closeShareView(left, CLOSE_SHARE_START);
    expect(v).toMatchObject({
      kind: "left",
      amount: 12640,
      choice: null,
      needsChoice: true,
      step: null,
      nextMonth: { selected: false, perDay: 407, rest: 0 },
    });
    expect(v.pots.map((p) => p.after)).toEqual([167360, 408000, 11668]);
  });

  it("Voyage: all of it at first, its later balance; − by 10 € leaves the rest to December", () => {
    let s = closeShareChoose(left, V);
    expect(s).toEqual({ to: V, put: 12640 });
    expect(closeShareView(left, s)).toMatchObject({
      choice: { kind: "pot", potId: V, amount: 12640 },
      needsChoice: false,
      step: { put: 12640, canLess: true, canMore: false },
      nextMonth: { rest: 0 },
    });
    expect(closeShareView(left, s).pots[0]?.after).toBe(180000);
    s = closeShareStep(left, s, "less");
    expect(s.put).toBe(12000);
    s = closeShareStep(left, s, "less");
    expect(s.put).toBe(11000);
    expect(closeShareView(left, s)).toMatchObject({
      choice: { kind: "pot", potId: V, amount: 11000 },
      nextMonth: { rest: 1640 },
    });
    s = closeShareStep(left, closeShareStep(left, s, "more"), "more");
    expect(s.put).toBe(12640);
    let low = { ...s, put: 1000 };
    low = closeShareStep(left, low, "less");
    expect(low.put).toBe(1000);
    expect(closeShareView(left, low).step?.canLess).toBe(false);
  });

  it("a typed share: to the cent, held between nothing and its most", () => {
    const s = closeShareChoose(left, V);
    expect(closeShareSet(left, s, 4375)).toEqual({ to: V, put: 4375 });
    expect(closeShareView(left, closeShareSet(left, s, 4375))).toMatchObject({
      choice: { kind: "pot", potId: V, amount: 4375 },
      nextMonth: { rest: 8265 },
      step: { put: 4375, canLess: true, canMore: true },
    });
    expect(closeShareSet(left, s, 99999).put).toBe(12640);
    // − and + go on from it, on the step.
    const typed = closeShareSet(left, s, 4375);
    expect(closeShareStep(left, typed, "less").put).toBe(4000);
    expect(closeShareStep(left, typed, "more").put).toBe(5000);
    // Nothing for the pot is no choice yet.
    expect(closeShareView(left, closeShareSet(left, s, 0))).toMatchObject({
      choice: null,
      needsChoice: true,
    });
  });

  it("a typed share changes nothing without a pot, or when it isn't an amount", () => {
    expect(closeShareSet(left, CLOSE_SHARE_START, 4375)).toEqual(
      CLOSE_SHARE_START,
    );
    const next = closeShareChoose(left, "nextMonth");
    expect(closeShareSet(left, next, 4375)).toEqual(next);
    const s = closeShareChoose(left, V);
    for (const put of [-100, 12.5, Number.NaN])
      expect(closeShareSet(left, s, put)).toEqual(s);
  });

  it("a typed share on a month that went over: at most what the pot has", () => {
    const over: CloseShareInput = { ...left, leftover: -15000 };
    const s = closeShareSet(over, closeShareChoose(over, A), 15000);
    expect(s.put).toBe(11668);
    expect(closeShareView(over, closeShareSet(over, s, 5050))).toMatchObject({
      choice: { kind: "pot", potId: A, amount: -5050 },
      nextMonth: { rest: -9950 },
    });
  });

  it("December: the whole amount kept", () => {
    const v = closeShareView(left, closeShareChoose(left, "nextMonth"));
    expect(v).toMatchObject({
      choice: { kind: "carry" },
      nextMonth: { selected: true },
      step: null,
    });
  });

  it("a month that went over (−150 €): a pot gives what it has, the rest comes off December", () => {
    const over: CloseShareInput = { ...left, leftover: -15000 };
    expect(closeShareView(over, CLOSE_SHARE_START)).toMatchObject({
      kind: "short",
      amount: 15000,
      nextMonth: { perDay: -483 },
    });
    const s = closeShareChoose(over, A);
    expect(s.put).toBe(11668);
    const v = closeShareView(over, s);
    expect(v).toMatchObject({
      choice: { kind: "pot", potId: A, amount: -11668 },
      nextMonth: { rest: -3332 },
      step: { put: 11668, canMore: false },
    });
    expect(v.pots.find((p) => p.id === A)?.after).toBe(0);
    expect(closeShareStep(over, s, "less").put).toBe(11000);
  });

  it("nothing left: no choice to make", () => {
    expect(
      closeShareView({ ...left, leftover: 0 }, CLOSE_SHARE_START),
    ).toMatchObject({ kind: "none", choice: null, needsChoice: false });
  });
});
