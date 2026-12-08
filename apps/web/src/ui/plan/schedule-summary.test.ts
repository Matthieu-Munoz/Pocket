import type { Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  editorSummary,
  scheduleSummary,
  spokenLineLabel,
} from "./schedule-summary";

const DEC = "2026-12" as MonthKey;
const RULES = [{ fromMonth: "2026-07" as MonthKey, startDay: 5 }];

/** French typography spaces read as plain spaces, so the expected strings stay legible. */
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, " ");

const byName = (name: string): Line => {
  const line = exampleWorld.lines.find((l) => l.name === name);
  if (!line) throw new Error(`No line ${name}`);
  return line;
};

describe("scheduleSummary (pocket-components § Schedule summary, examples)", () => {
  it.each([
    ["Loyer", "Tous les mois, prélevé le 5, automatique"],
    ["Électricité", "Tous les mois, prélevé le 10, à valider"],
    ["Salaire", "Tous les mois, reçu le 5, à valider"],
    ["Courses", "Chaque semaine"],
    ["Sorties", "Tous les mois"],
    ["Assurance auto", "Tous les ans, en juillet, prélevé le 30, automatique"],
    ["Stockage en ligne", "Tous les ans, en mars, prélevé le 20, automatique"],
    ["Provision assurance auto", "Tous les mois, versé le 28, à valider"],
    [
      "Prêt auto",
      "Tous les mois, prélevé le 10, automatique, jusqu’à mars 2028",
    ],
    [
      "Ordinateur",
      "Tous les mois, prélevé le 8, automatique, de novembre 2026 à février 2027",
    ],
  ])("%s", (name, expected) => {
    expect(plain(scheduleSummary(byName(name), DEC))).toBe(expected);
  });

  it("a one-off line in another year names the year (Impôts)", () => {
    const impots: Line = {
      ...byName("Électricité"),
      name: "Impôts",
      frequency: "once",
      anchorMonth: "2027-09" as MonthKey,
      startMonth: "2027-09" as MonthKey,
      dueDay: 15,
    };
    expect(plain(scheduleSummary(impots, DEC))).toBe(
      "Une seule fois, en septembre 2027, prélevé le 15, à valider",
    );
  });

  it("every 3 months lists the months in calendar order", () => {
    const quarterly: Line = {
      ...byName("Sorties"),
      frequency: "every3",
      anchorMonth: "2027-01" as MonthKey,
    };
    expect(plain(scheduleSummary(quarterly, DEC))).toBe(
      "Tous les 3 mois, en janvier, avril, juillet et octobre",
    );
  });

  it("day 1 is le 1er; a future start is named, with elision", () => {
    const line: Line = {
      ...byName("Loyer"),
      dueDay: 1,
      startMonth: "2027-04" as MonthKey,
    };
    expect(plain(scheduleSummary(line, DEC))).toBe(
      "Tous les mois, prélevé le 1er, automatique, à partir d’avril 2027",
    );
  });
});

describe("editorSummary (plan.md § Fields by kind)", () => {
  it("weekly shows the month conversion for the Plan month", () => {
    expect(
      plain(
        editorSummary(byName("Courses"), {
          month: DEC,
          current: DEC,
          rules: RULES,
        }),
      ),
    ).toBe("35 € chaque semaine, soit 155 € en décembre");
  });

  it("monthly restates amount, day, mode and start", () => {
    expect(
      plain(
        editorSummary(byName("Loyer"), {
          month: DEC,
          current: DEC,
          rules: RULES,
        }),
      ),
    ).toBe(
      "780 € tous les mois, prélevé le 5, automatique, à partir de janvier",
    );
  });

  it("a set-aside bill says it is paid by the provision", () => {
    expect(
      plain(
        editorSummary(byName("Assurance auto"), {
          month: DEC,
          current: DEC,
          rules: RULES,
        }),
      ),
    ).toBe("350 € tous les ans en juillet, payé par la provision");
  });

  it("income", () => {
    expect(
      plain(
        editorSummary(byName("Salaire"), {
          month: DEC,
          current: DEC,
          rules: RULES,
        }),
      ),
    ).toBe("2 400 € tous les mois, reçu le 5, à valider, à partir de juillet");
  });
});

describe("spokenLineLabel (plan.md § Accessibility)", () => {
  it("Loyer", () => {
    expect(
      spokenLineLabel({
        line: byName("Loyer"),
        amount: 78000,
        override: null,
        current: DEC,
        month: DEC,
      }),
    ).toBe(
      "Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.",
    );
  });

  it("an override says the usual amount", () => {
    expect(
      spokenLineLabel({
        line: byName("Loyer"),
        amount: 0,
        override: 0,
        current: DEC,
        month: "2027-01" as MonthKey,
      }),
    ).toBe("Loyer, 0 euro prévu en janvier 2027, 780 euros d’habitude.");
  });
});
