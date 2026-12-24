import { describe, expect, it } from "vitest";
import type { ClosePreview } from "../api/close";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { closeChanges } from "../engine/close-changes";
import { NBSP } from "../format/money";
import { closeChangeTexts } from "./close-changes";

const BILL = "bill" as Id;
const FOOD = "food" as Id;
const names: Record<string, string> = { bill: "Électricité", food: "Courses" };
const due = (over = {}) =>
  ({
    lineId: BILL,
    kind: "bill",
    planned: 6800,
    dueDate: "2026-11-10" as IsoDate,
    status: "due",
    ...over,
  }) as unknown as ClosePreview["unresolved"][number];
const line = (lineId: Id, kind: "bill" | "spending", actual: number) => ({
  lineId,
  kind,
  planned: 15000,
  actual,
  rolloverCarry: 0,
});
const base = {
  month: "2026-11" as MonthKey,
  income: 258000,
  carriedIn: 0,
  bills: 0,
  savings: 0,
  spending: 14130,
  unplanned: 0,
  rolloverCarried: 0,
  leftover: 12640,
  lines: [line(BILL, "bill", 0), line(FOOD, "spending", 14130)],
  unresolved: [due()],
  alreadySent: null,
} as unknown as ClosePreview;
const say = (over: Partial<ClosePreview>, from = base) =>
  closeChangeTexts(
    closeChanges(from, { ...from, ...over }),
    (id) => names[id] ?? "",
    "décembre",
  ).map((t) => t.replaceAll(NBSP, " "));

describe("what changed since the review", () => {
  it("says nothing for the same month, read again", () => {
    expect(say(JSON.parse(JSON.stringify(base)))).toEqual([]);
  });

  it("names a bill that came, moved, changed or was answered", () => {
    expect(say({}, { ...base, unresolved: [] })).toEqual([]);
    expect(
      closeChanges({ ...base, unresolved: [] }, base).map((c) => c.kind),
    ).toEqual(["waits"]);
    expect(say({ unresolved: [due({ planned: 7200 })] })).toEqual([
      "Électricité : 72 € prévus au lieu de 68 €",
    ]);
    expect(say({ unresolved: [due({ dueDate: "2026-12-01" })] })).toEqual([
      "Électricité : prévue le 1er décembre",
    ]);
    expect(say({ unresolved: [] })).toEqual(["Électricité : plus à confirmer"]);
    expect(
      say({
        unresolved: [],
        bills: 7120,
        leftover: 5520,
        lines: [line(BILL, "bill", 7120), line(FOOD, "spending", 14130)],
      }),
    ).toEqual(["Électricité : 71,20 € confirmés"]);
  });

  it("says a line's amount once, not the leftover it moves", () => {
    expect(
      say({
        spending: 15330,
        leftover: 11440,
        lines: [line(BILL, "bill", 0), line(FOOD, "spending", 15330)],
      }),
    ).toEqual(["Courses : 153,30 € au lieu de 141,30 €"]);
    expect(say({ unplanned: 1200, leftover: 11440 })).toEqual([
      "Hors plan : 12 € au lieu de 0 €",
    ]);
  });

  it("never lets a figure of the page change unsaid", () => {
    expect(say({ income: 259000, leftover: 13640 })).toEqual([
      expect.stringMatching(/^Revenus : 2\s590 € au lieu de 2\s580 €$/),
    ]);
    expect(say({ leftover: 12000 })).toEqual([
      "Reste du mois : 120 € au lieu de 126,40 €",
    ]);
    expect(say({ alreadySent: { potId: "a" as Id, amount: 1000 } })).toEqual([
      "Déjà mis de côté : 10 € au lieu de 0 €",
    ]);
    expect(
      say(
        { alreadySent: { potId: "b" as Id, amount: 1000 } },
        { ...base, alreadySent: { potId: "a" as Id, amount: 1000 } },
      ),
    ).toEqual(["Déjà mis de côté : dans une autre poche"]);
  });

  it("stops at three and counts the others", () => {
    expect(
      say({
        unresolved: [],
        income: 0,
        carriedIn: 5,
        unplanned: 5,
        lines: [line(BILL, "bill", 0), line(FOOD, "spending", 1)],
      }).at(-1),
    ).toBe("Et 2 autres changements");
  });
});
