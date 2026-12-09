// The filter chips' pickers (patterns § Pickers): choosing in a single-select
// picker (_Période_) closes it at once; the multi-select ones (_Ligne_,
// _Étiquette_, _Compte_, _Type_) collect ticks and apply them with
// _Appliquer_ at the bottom of the sheet. Ticks must not apply live: in the
// month view the first applied filter swaps the month for the search view,
// which would tear the sheet down mid-selection.
import type { Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { ids } from "@/data/test-fixtures";
import {
  chipsShown,
  hasApply,
  openSheet,
  type SheetState,
  sheetStep,
} from "./filter-sheet";
import { type ActivityFilters, isSearching, NO_FILTERS } from "./filters";

const L = ids.lines;
const courses = L.courses as Id;
const second = Object.values(L).find((id) => id !== L.courses) as Id;

describe("the Période sheet (single select)", () => {
  it("applies the choice and closes", () => {
    const sheet = openSheet(NO_FILTERS, "period");
    const step = sheetStep(NO_FILTERS, sheet, {
      type: "period",
      period: "thisMonth",
    });
    expect(step.apply).toEqual({ ...NO_FILTERS, period: "thisMonth" });
    expect(step.close).toBe(true);
    expect(hasApply("period")).toBe(false);
  });
});

describe("a multi-select sheet (Ligne)", () => {
  it("ends with Appliquer", () => {
    for (const which of ["lines", "tags", "accounts", "types"] as const)
      expect(hasApply(which)).toBe(true);
  });

  it("keeps ticks in the sheet: the month view stays until Appliquer", () => {
    let sheet: SheetState = openSheet(NO_FILTERS, "lines");
    let step = sheetStep(NO_FILTERS, sheet, {
      type: "tick",
      list: "lines",
      value: courses,
    });
    expect(step.apply).toBeNull();
    expect(step.close).toBe(false);
    sheet = { ...sheet, draft: step.draft };

    step = sheetStep(NO_FILTERS, sheet, {
      type: "tick",
      list: "lines",
      value: second,
    });
    expect(step.apply).toBeNull();
    sheet = { ...sheet, draft: step.draft };
    expect(isSearching(NO_FILTERS)).toBe(false);

    step = sheetStep(NO_FILTERS, sheet, { type: "apply" });
    expect(step.apply).toEqual({ ...NO_FILTERS, lines: [courses, second] });
    expect(step.close).toBe(true);
  });

  it("untick of an applied value applies only with Appliquer", () => {
    const applied: ActivityFilters = { ...NO_FILTERS, lines: [courses] };
    const sheet = openSheet(applied, "lines");
    const step = sheetStep(applied, sheet, {
      type: "tick",
      list: "lines",
      value: courses,
    });
    expect(step.apply).toBeNull();
    expect(step.draft.lines).toEqual([]);
    expect(
      sheetStep(applied, { ...sheet, draft: step.draft }, { type: "apply" })
        .apply,
    ).toEqual({ ...applied, lines: [] });
  });

  it("dismissing (swipe, scrim, back) drops the ticks", () => {
    const sheet = openSheet(NO_FILTERS, "types");
    const ticked = sheetStep(NO_FILTERS, sheet, {
      type: "tick",
      list: "types",
      value: "expense",
    });
    const step = sheetStep(
      NO_FILTERS,
      { ...sheet, draft: ticked.draft },
      { type: "dismiss" },
    );
    expect(step.apply).toBeNull();
    expect(step.close).toBe(true);
  });

  it("Appliquer on Compte carries accounts and pots, and nothing else", () => {
    const applied: ActivityFilters = {
      ...NO_FILTERS,
      query: "loyer",
      types: ["expense"],
    };
    let sheet = openSheet(applied, "accounts");
    for (const [list, value] of [
      ["accounts", "a1"],
      ["pots", "p1"],
    ] as const) {
      const s = sheetStep(applied, sheet, { type: "tick", list, value });
      sheet = { ...sheet, draft: s.draft };
    }
    expect(sheetStep(applied, sheet, { type: "apply" }).apply).toEqual({
      ...applied,
      accounts: ["a1"],
      pots: ["p1"],
    });
  });
});

describe("which chips show (bars spec B9, as amended)", () => {
  it("leaves Période out of the month view's row, under the month strip", () => {
    expect(chipsShown(false)).toEqual(["lines", "tags", "accounts", "types"]);
  });

  it("puts Période first in search and while a filter is set", () => {
    expect(chipsShown(true)).toEqual([
      "period",
      "lines",
      "tags",
      "accounts",
      "types",
    ]);
  });
});
