import type { Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { metaPieces, rowText } from "./line-meta";
import type { PlanRow } from "./plan-view";

const DEC = "2026-12" as MonthKey;
const ctx = { month: DEC, current: DEC };

/** French typography spaces read as plain spaces, so the expected strings stay legible. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

const byName = (name: string): Line => {
  const line = exampleWorld.lines.find((l) => l.name === name);
  if (!line) throw new Error(`No line ${name}`);
  return line;
};

const row = (line: Line, patch: Partial<PlanRow> = {}): PlanRow => ({
  line,
  amount: line.amount,
  override: null,
  carried: 0,
  occurs: true,
  archived: false,
  ...patch,
});

const show = (pieces: ReturnType<typeof metaPieces>) =>
  pieces.map((p) => (p.kind === "text" ? plain(p.text) : `[${p.icon}]`));

describe("metaPieces: the mode icon follows the mode words", () => {
  it("Prêt auto: the icon sits after _automatique_, before the bounds", () => {
    const { meta } = rowText(row(byName("Prêt auto")), ctx);
    expect(show(metaPieces(meta, 0))).toEqual([
      "Tous les mois, prélevé le 10, automatique",
      "[bolt]",
      ", jusqu’à mars 2028",
    ]);
  });

  it("dropping the bounds leaves the icon last", () => {
    const { meta } = rowText(row(byName("Prêt auto")), ctx);
    expect(show(metaPieces(meta, 1))).toEqual([
      "Tous les mois, prélevé le 10, automatique",
      "[bolt]",
    ]);
  });

  it("once the mode words drop, the icon stays alone after the text", () => {
    const { meta } = rowText(row(byName("Électricité")), ctx);
    expect(show(metaPieces(meta, 1))).toEqual([
      "Tous les mois, prélevé le 10",
      "[schedule]",
    ]);
  });

  it("a weekly line: _35 € par semaine_ then `view_week`", () => {
    const { meta } = rowText(row(byName("Courses"), { amount: 15500 }), ctx);
    expect(show(metaPieces(meta, 0))).toEqual([
      "35 € par semaine",
      "[view_week]",
    ]);
  });

  it("flags (subscription, rollover) come after everything", () => {
    const { meta } = rowText(row(byName("Netflix")), ctx);
    expect(show(metaPieces(meta, 0))).toEqual([
      "Tous les mois, prélevé le 15, automatique",
      "[bolt]",
      "[autorenew]",
    ]);
  });
});

describe("rowText: the shared spoken label (R27)", () => {
  it("Loyer", () => {
    expect(plain(rowText(row(byName("Loyer")), ctx).label)).toBe(
      "Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.",
    );
  });

  it("weekly Courses", () => {
    expect(
      plain(rowText(row(byName("Courses"), { amount: 15500 }), ctx).label),
    ).toBe("Courses, 155 euros prévus, 35 euros par semaine.");
  });

  it("rollover: the carry is spoken from `carried`, planned is amount − carried", () => {
    expect(
      plain(
        rowText(row(byName("Cadeaux"), { amount: 15000, carried: 3000 }), ctx)
          .label,
      ),
    ).toBe(
      "Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre.",
    );
  });
});
