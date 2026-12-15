import { type Id, type MonthKey, plannedIn } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  addHref,
  LINE_HEADER_COPY,
  lineHeaderMenu,
  lineHeaderSchedule,
} from "./line-header-view";

const L = exampleIds.lines;
const line = (id: Id) => {
  const found = exampleWorld.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
};
const ctx = {
  accounts: exampleWorld.accounts,
  month: "2026-12" as MonthKey,
  current: "2026-12" as MonthKey,
  rules: exampleWorld.rules,
};

describe("lineHeaderMenu (activity.md § Filtered by a line)", () => {
  it("has Modifier la ligne and Changer pour ce mois seulement in an open month", () => {
    expect(
      lineHeaderMenu({ closed: false, canMove: false, planned: true }).map(
        (i) => i.label,
      ),
    ).toEqual(["Modifier la ligne", "Changer pour ce mois seulement"]);
  });

  it("adds Prendre sur une autre ligne, last, when the line is over plan", () => {
    const menu = lineHeaderMenu({
      closed: false,
      canMove: true,
      planned: true,
    });
    expect(menu.map((i) => i.label)).toEqual([
      "Modifier la ligne",
      "Changer pour ce mois seulement",
      "Prendre sur une autre ligne",
    ]);
    expect(menu.map((i) => i.action)).toEqual([
      "edit",
      "overrideMonth",
      "move",
    ]);
  });

  it("offers no month override in a closed month: its amounts don't change", () => {
    expect(
      lineHeaderMenu({ closed: true, canMove: false, planned: true }).map(
        (i) => i.action,
      ),
    ).toEqual(["edit"]);
  });

  // The engine plans 0 in a month the line isn't planned in, before it looks
  // at an override: one there would change nothing.
  it("offers no month override in a month the line isn't planned in: Assurance auto in décembre", () => {
    const assurance = exampleWorld.lines.find(
      (l) => l.name === "Assurance auto",
    );
    if (!assurance) throw new Error("no Assurance auto");
    const planned = plannedIn(assurance, ctx.month, exampleWorld);
    expect(planned).toBe(false);
    expect(
      lineHeaderMenu({ closed: false, canMove: false, planned }).map(
        (i) => i.action,
      ),
    ).toEqual(["edit"]);
  });

  it("waits for no network: the writes go to this browser's store", () => {
    const menu = lineHeaderMenu({
      closed: false,
      canMove: true,
      planned: true,
    });
    expect(menu.map((i) => i.action)).toEqual([
      "edit",
      "overrideMonth",
      "move",
    ]);
    expect(menu.some((i) => "writes" in i)).toBe(false);
  });
});

describe("lineHeaderSchedule: the Plan editor's sentence", () => {
  it("converts a weekly line to the month shown", () => {
    expect(lineHeaderSchedule(line(L.courses), ctx)).toBe(
      "35 € chaque semaine, soit 155 € en décembre",
    );
  });

  it("gives a monthly line its amount and schedule", () => {
    expect(lineHeaderSchedule(line(L.sorties), ctx)).toMatch(
      /^60 € tous les mois/,
    );
  });
});

describe("the header's links", () => {
  it("Ajouter opens Add on the line", () => {
    expect(addHref(L.courses)).toBe(`/add?line=${L.courses}`);
  });

  it("uses the 09-content strings", () => {
    expect(LINE_HEADER_COPY).toEqual({
      add: "Ajouter",
      thisMonthOnly: "Changer pour ce mois seulement",
    });
  });
});
