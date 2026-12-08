import type { Line } from "@pocket/shared";
import { lineMeta, type MonthKey, type PlannedLine } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { metaParts } from "./meta-parts";

const m = (s: string) => s as MonthKey;
const X = exampleIds;
const byId = (id: string) => W.lines.find((l) => l.id === id) as Line;
const ctx = { month: m("2026-12"), current: m("2026-12") } as const;
const planned = (
  line: Line,
  extra: Partial<PlannedLine> = {},
): PlannedLine => ({
  line,
  month: m("2026-12"),
  planned: line.amount,
  override: null,
  carried: 0,
  dueDate: null,
  ...extra,
});
const meta = (id: string, extra?: Partial<PlannedLine>) =>
  lineMeta(planned(byId(id), extra), ctx);

describe("metaParts: the mode icon sits right after the mode words", () => {
  it("puts the bounds after the mode icon", () => {
    expect(metaParts(meta(X.lines.pretAuto), 0)).toEqual({
      lead: "Tous les mois, prélevé le 10, automatique",
      modeIcon: "bolt",
      rest: ", jusqu’à mars 2028",
      icons: [],
    });
  });

  it("ends the text with the mode icon when nothing follows it", () => {
    expect(metaParts(meta(X.lines.electricite), 0)).toEqual({
      lead: "Tous les mois, prélevé le 10, à valider",
      modeIcon: "schedule",
      rest: "",
      icons: [],
    });
  });

  it("keeps the flags after the text", () => {
    expect(metaParts(meta(X.lines.netflix), 0)).toEqual({
      lead: "Tous les mois, prélevé le 15, automatique",
      modeIcon: "bolt",
      rest: "",
      icons: ["autorenew"],
    });
  });

  it("leaves the mode icon at the end of the summary once its words drop", () => {
    expect(metaParts(meta(X.lines.pretAuto), 2)).toEqual({
      lead: "Tous les mois, prélevé le 10",
      modeIcon: null,
      rest: "",
      icons: ["bolt"],
    });
    expect(metaParts(meta(X.lines.netflix), 1)).toEqual({
      lead: "Tous les mois, prélevé le 15",
      modeIcon: null,
      rest: "",
      icons: ["bolt", "autorenew"],
    });
  });

  it("shows fixed text whole, with its icons after it", () => {
    expect(metaParts(meta(X.lines.courses, { planned: 15500 }), 0)).toEqual({
      lead: "35 € par semaine",
      modeIcon: null,
      rest: "",
      icons: ["view_week"],
    });
    expect(metaParts(meta(X.lines.sorties), 0)).toEqual({
      lead: "Tous les mois",
      modeIcon: null,
      rest: "",
      icons: [],
    });
  });
});
