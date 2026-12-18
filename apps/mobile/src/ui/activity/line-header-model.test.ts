import type { MonthInput } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { monthInputFor } from "@/data/month-input";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids, month } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { lineHeaderModel } from "./line-header-model";

// activity.md § Filtered by a line: the header's week and actions, on
// Thursday 10 December 2026.
const DEC = month("2026-12");
const TODAY = date("2026-12-10");

function input(): MonthInput {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  return monthInputFor(data, DEC, TODAY) as MonthInput;
}

describe("lineHeaderModel", () => {
  it("a weekly line shows this week", () => {
    const h = lineHeaderModel(input(), ids.lines.courses, TODAY);
    expect(h?.name).toBe("Courses");
    expect(h?.week?.label).toBe("Cette semaine");
    expect(h?.week?.text).toBe("22,00 € sur 35 €");
    expect(h?.move).toBeNull();
  });

  it("an over monthly line offers to take from another line", () => {
    const h = lineHeaderModel(input(), ids.lines.sorties, TODAY);
    expect(h?.week).toBeNull();
    expect(h?.move).toBe(2000);
  });

  it("repeats Home's overspend sentence under the summary (round 2, item 7)", () => {
    const h = lineHeaderModel(input(), ids.lines.sorties, TODAY);
    expect(h?.over).toBe("20\u00a0€ de plus que prévu");
    expect(lineHeaderModel(input(), ids.lines.courses, TODAY)?.over).toBeNull();
  });

  it("is null for a line that isn't a spending line", () => {
    expect(lineHeaderModel(input(), ids.lines.electricite, TODAY)).toBeNull();
  });
});
