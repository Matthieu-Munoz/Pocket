// engine-close lane (Phase 5), reports.ts part. Figures from
// docs/design/screens/reports.md#example (Entrées, Dépenses, Épargné).
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { monthlyTotals, spendingByGroup } from "./reports";
import { NotImplementedError } from "./types";

const input = buildMonthInput(W, "2026-12" as MonthKey);

describe("reports (Phase 5)", () => {
  it.todo(
    "monthlyTotals juillet → novembre 2026: income 258000 each; spending 214000, 206283, 234383, 201983, 210643; saved 44000, 32917, 42417, 56017, 45557",
  );
  it.todo(
    "novembre's spending is its snapshot (2 094,43 €) plus the 12 € added after close: 2 106,43 € (210643)",
  );
  it.todo(
    "décembre so far: income 258000, spending 1 290,70 € (129070: Loyer, Prêt auto and the 294,70 € spent), saved 300 € (30000)",
  );

  it("is a stub until Phase 5", () => {
    const calls = [
      () => monthlyTotals(input, "2026-07" as MonthKey, "2026-12" as MonthKey),
      () => spendingByGroup(input),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
