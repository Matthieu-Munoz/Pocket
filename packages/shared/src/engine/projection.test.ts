// engine-close lane (Phase 5), projection.ts part. "Proven by", roadmap §4
// Phase 5; figures from docs/design/screens/ahead.md#example (today 2026-12-10).
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { comingMonths, milestones, yearGrid } from "./projection";
import { NotImplementedError } from "./types";

const JAN = "2027-01" as MonthKey;
const ctx = buildMonthInput(W, "2026-12" as MonthKey);

describe("projection (Phase 5)", () => {
  it.todo(
    "Prêt étudiant ends in December 2027: a loanEnd milestone in 2027-12 for the Prêt étudiant account",
  );
  it.todo(
    "coming months' margins: janvier 582,35 € (58235), février 597,35 € (59735), mars 552,36 € (55236), avril 587,35 € (58735), juin 587,35 € (58735), juillet 782,35 € (78235)",
  );
  it.todo(
    "Voyage projects 1 820 € (182000) at the end of janvier, +200 € a month, 2 820 € (282000) in juin 2027",
  );
  it.todo(
    "Provision assurance auto projects 175,02 € (17502) in janvier, 320,87 € (32087) in juin, 0,04 € (4) in juillet after the 350 € bill, 29,21 € (2921) in août",
  );
  it.todo(
    "Assurance auto in juillet 2027 is a potPaysBill milestone and stays out of the margin",
  );
  it.todo(
    "loans: Prêt auto 3 024 € (302400) in janvier, −216 € a month; Prêt étudiant 1 045 € (104500) in janvier, 0 in décembre 2027",
  );
  it.todo(
    "year grid: novembre's Fin du mois stays the close-day leftover 126,40 € (12640), the late 12 € being in décembre",
  );

  it("is a stub until Phase 5", () => {
    const calls = [
      () => comingMonths(ctx, JAN, 12),
      () => milestones(ctx, JAN, 12),
      () => yearGrid(ctx, 2026, W.today as IsoDate),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
