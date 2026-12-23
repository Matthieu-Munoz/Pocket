import { describe, expect, it } from "vitest";
import { DEC, JAN, Ledger, NOV, OCT } from "../commands/ledger.testkit";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import { addDateIn, lineActivityMenu } from "./line-activity-menu";

const { lines } = X;
const rules = [{ fromMonth: "2026-01" as MonthKey, startDay: 1 }];
const menu = (ledger: Ledger, lineId: Id, month: MonthKey) =>
  lineActivityMenu(ledger.state, { lineId, month, today: ledger.today });
const labels = (ledger: Ledger, lineId: Id, month: MonthKey) =>
  menu(ledger, lineId, month)?.items.map((i) => i.label);

describe("the menu of a line's operations", () => {
  it("adds on the line, edits it, changes this month and, when over, takes from another", () => {
    expect(labels(new Ledger(), lines.sorties, DEC)).toEqual([
      "Ajouter une dépense",
      "Modifier la ligne",
      "Changer pour ce mois seulement",
      "Prendre sur une autre ligne",
    ]);
    expect(menu(new Ledger(), lines.sorties, DEC)?.items[3]?.action).toEqual({
      kind: "move",
      amount: 2000,
    });
  });

  it("takes nothing for a line that is not over", () => {
    expect(labels(new Ledger(), lines.carburant, DEC)).not.toContain(
      "Prendre sur une autre ligne",
    );
  });

  it("adds today in the current month, on a past month's last day, nothing in a month ahead", () => {
    const ledger = new Ledger();
    const add = (month: MonthKey) =>
      menu(ledger, lines.courses, month)?.items.find(
        (i) => i.action.kind === "add",
      )?.action;
    expect(add(DEC)).toEqual({ kind: "add", type: "expense", date: null });
    expect(add(NOV)).toEqual({
      kind: "add",
      type: "expense",
      date: "2026-12-04",
    });
    expect(add(JAN)).toBeUndefined();
  });

  it("changes no amount of a closed month", () => {
    expect(labels(new Ledger(), lines.sorties, NOV)).toEqual([
      "Ajouter une dépense",
      "Modifier la ligne",
    ]);
  });

  it("fixes the override on the month shown, not the current one", () => {
    expect(menu(new Ledger(), lines.courses, JAN)?.items[1]?.action).toEqual({
      kind: "overrideMonth",
      month: JAN,
    });
  });

  it("adds an income on an income line, and nothing on a bill, whose payment is due on its day", () => {
    const ledger = new Ledger();
    expect(labels(ledger, lines.salaire, DEC)?.[0]).toBe("Ajouter un revenu");
    expect(labels(ledger, lines.loyer, DEC)?.[0]).toBe("Modifier la ligne");
  });

  it("adds nothing on an archived line; a line that is gone has no menu", () => {
    const ledger = new Ledger();
    const line = ledger.state.get("line", lines.courses);
    if (!line) throw new Error("missing line");
    ledger.put(
      fixtureRecord("line", {
        ...line,
        archivedAt: "2026-12-09T10:00:00.000Z",
      }),
    );
    expect(labels(ledger, lines.courses, DEC)).not.toContain(
      "Ajouter une dépense",
    );
    expect(menu(ledger, ledger.newId(), DEC)).toBeNull();
  });
});

it("dates Add in a past month on its last day, whatever day the month starts", () => {
  const today = "2026-12-10" as IsoDate;
  expect(addDateIn(NOV, rules, today)).toBe("2026-11-30");
  expect(addDateIn(DEC, rules, today)).toBeNull();
  expect(addDateIn(JAN, rules, today)).toBeNull();
  const late = [{ fromMonth: "2026-01" as MonthKey, startDay: 25 }];
  expect(addDateIn(NOV, late, today)).toBeNull();
  expect(addDateIn(OCT, late, today)).toBe("2026-11-24");
});
