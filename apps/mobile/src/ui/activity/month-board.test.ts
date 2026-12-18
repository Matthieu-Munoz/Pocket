// What the month's board shows under its note (audit fix round, AT-02): the
// pocket whenever the month has rows or a line is in focus, and, with no day
// to list, _Aucune opération avec ces filtres_ on a line's page (the month
// may be full: just nothing on the line) and the empty month otherwise.
import { describe, expect, it } from "vitest";
import { boardParts, filterChange } from "./month-board";

describe("boardParts", () => {
  it("a line with nothing on it this month keeps its pocket and says no operation matches", () => {
    expect(
      boardParts({ monthRows: 40, days: 0, focus: "l1", filter: "l1" }),
    ).toEqual({ pocket: true, empty: "filtered" });
  });

  it("a line's page on an empty month keeps the line's pocket", () => {
    expect(
      boardParts({ monthRows: 0, days: 0, focus: "l1", filter: "l1" }),
    ).toEqual({ pocket: true, empty: "filtered" });
  });

  it("Activité on an empty month: no pocket, the empty month", () => {
    expect(
      boardParts({ monthRows: 0, days: 0, focus: null, filter: null }),
    ).toEqual({ pocket: false, empty: "month" });
  });

  it("a month with days lists them", () => {
    expect(
      boardParts({ monthRows: 3, days: 2, focus: null, filter: null }),
    ).toEqual({ pocket: true, empty: null });
  });

  it("still loading: no empty state", () => {
    expect(
      boardParts({ monthRows: null, days: 0, focus: null, filter: null }),
    ).toEqual({ pocket: false, empty: null });
  });
});

// A line's page (AUDIT wave V): its line is the page. Clearing the filter
// (the pocket's X, its selected part pressed again) closes the page as Back
// does; a tab tapped again or an emptied filter returns to the line, never
// to the whole month under the line's title.
describe("a board's filter changes", () => {
  it("closes a line's page instead of clearing its line", () => {
    expect(filterChange("courses", "courses", null)).toEqual({ close: true });
    expect(filterChange("courses", "courses", "income")).toEqual({
      filter: "income",
    });
  });

  it("returns to the line when another filter on its page is cleared", () => {
    expect(filterChange("courses", "income", null)).toEqual({
      filter: "courses",
    });
  });

  it("clears it on the month's own board", () => {
    expect(filterChange(null, "courses", null)).toEqual({ filter: null });
    expect(filterChange(null, null, "courses")).toEqual({ filter: "courses" });
  });
});
