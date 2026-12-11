import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { lineMenu } from "./line-menu";

// Activity filtered by a line (activity.md § Filtered by a line): the overflow
// has _Modifier la ligne_, _Changer pour ce mois seulement_ and, when over
// plan, _Prendre sur une autre ligne_. "This month only" opens the month
// override sheet with the month fixed (plan.md § Month overrides: "From
// anywhere else … opens the same sheet with the month fixed"), never the
// plain editor, whose scope defaults to every month in the current month.
describe("lineMenu", () => {
  const m = (key: string) => key as MonthKey;
  const base = {
    month: m("2026-12"),
    closed: false,
    planned: true,
    canMove: false,
  };

  it("offers the line editor, then this month only as an override of the month shown", () => {
    expect(lineMenu(base)).toEqual([
      { label: "Modifier la ligne", action: { kind: "edit" } },
      {
        label: "Changer pour ce mois seulement",
        action: { kind: "overrideMonth", month: "2026-12" },
      },
    ]);
  });

  it("fixes the override on the month the screen shows, not the current one", () => {
    const item = lineMenu({ ...base, month: m("2027-01") })[1];
    expect(item?.action).toEqual({ kind: "overrideMonth", month: "2027-01" });
  });

  it("adds Prendre sur une autre ligne when the line is over plan", () => {
    expect(lineMenu({ ...base, canMove: true }).map((i) => i.action)).toEqual([
      { kind: "edit" },
      { kind: "overrideMonth", month: "2026-12" },
      { kind: "move" },
    ]);
  });

  it("offers no month change in a closed month (its amounts don't change)", () => {
    expect(lineMenu({ ...base, closed: true }).map((i) => i.action)).toEqual([
      { kind: "edit" },
    ]);
  });

  it("offers no month change in a month the line doesn't plan (`plannedIn`: a yearly bill not due, a line not started)", () => {
    expect(lineMenu({ ...base, planned: false }).map((i) => i.action)).toEqual(
      [{ kind: "edit" }],
    );
  });
});
