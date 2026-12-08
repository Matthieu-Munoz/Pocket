// engine-schedule lane (Phase 1). "Proven by", roadmap §4 Phase 1.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  dueDate,
  instalmentSchedule,
  occursIn,
  planFor,
  plannedAmount,
  planSummary,
} from "./schedule";
import { NotImplementedError } from "./types";

const DEC = "2026-12" as MonthKey;
const ctx = buildMonthInput(W, DEC);
const loyer = W.lines.find((l) => l.id === X.lines.loyer);
if (!loyer) throw new Error("no Loyer");

describe("schedule (Phase 1)", () => {
  it.todo("example world: Courses plans 155,00 € in 2026-12 (15500)");
  it.todo(
    "Stockage en ligne plans 29,99 € (2999) only in March: occursIn 2027-03 true, every other month false",
  );
  it.todo("an every-3 line anchored 2026-11 occurs in 2027-02, not in 2027-01");
  it.todo("weekly 40 € in a 31-day month plans 177,14 € (17714)");
  it.todo("an override of 0 on Loyer for 2027-01 plans 0");
  it.todo("instalmentSchedule(89999, 4) is [22500, 22500, 22500, 22499]");
  it.todo(
    "planSummary of décembre: income 258000, expenses 202765, margin 55235 (Cadeaux carry +30 € counts, Assurance auto paid from a pot does not)",
  );

  it("is a stub until Phase 1", () => {
    const calls = [
      () => occursIn(loyer, DEC),
      () => plannedAmount(loyer, DEC, ctx),
      () => dueDate(loyer, DEC, W.rules),
      () => instalmentSchedule(89999, 4),
      () => planFor(DEC, ctx),
      () => planSummary([]),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
