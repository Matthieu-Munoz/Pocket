import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  footerText,
  parisClock,
  SETTINGS_COPY,
  START_DAY_OPTIONS,
  startDayLabel,
  startDayPreview,
  startDayRange,
  startDaySpoken,
  withoutRepeats,
} from "./settings-copy";

const NBSP = " ";
const NNBSP = " ";
const today = "2026-12-10" as IsoDate;
const rules: MonthStartRule[] = [
  { fromMonth: "2026-07" as MonthKey, startDay: 5 },
];
/** The seed after _Changer_ to the 1st on 10 décembre. */
const changed: MonthStartRule[] = [
  ...rules,
  { fromMonth: "2027-02" as MonthKey, startDay: 1 },
];

describe("the copy (09-content § Settings)", () => {
  it("has the screen's strings, with French typography", () => {
    expect(SETTINGS_COPY.title).toBe("Réglages");
    expect(SETTINGS_COPY.sections).toEqual({
      budget: "Budget",
      reminders: "Rappels",
      data: "Mes données",
    });
    expect(SETTINGS_COPY.remindersWeb).toBe(
      "Les rappels se règlent dans l’appli Android.",
    );
    expect(SETTINGS_COPY.confirmTitle).toBe(
      `Changer le début du mois${NNBSP}?`,
    );
    expect(SETTINGS_COPY.preparing).toBe("Préparation de l’export…");
    expect(SETTINGS_COPY.failed).toBe("L’export n’a pas abouti.");
  });
});

describe("the start day row", () => {
  it("names the day: _Le 5_, _Le 1er_, spoken _Début du mois, le 5._", () => {
    expect(startDayLabel(5)).toBe("Le 5");
    expect(startDayLabel(1)).toBe("Le 1er");
    expect(startDaySpoken(5)).toBe("Début du mois, le 5.");
    expect(startDaySpoken(1)).toBe("Début du mois, le 1er.");
  });

  it("shows today's budget month under it: _Décembre : 5 déc. → 4 janv._", () => {
    expect(startDayRange(rules, today)).toBe(
      `Décembre${NBSP}: 5 déc. → 4 janv.`,
    );
    // A change waiting for février doesn't move décembre.
    expect(startDayRange(changed, today)).toBe(
      `Décembre${NBSP}: 5 déc. → 4 janv.`,
    );
  });
});

describe("startDayPreview: the dialog's live sentence", () => {
  it("the day kept: the current month's dates", () => {
    expect(startDayPreview(rules, today, 5)).toEqual({
      changed: false,
      sentence: "Décembre ira du 5 décembre au 4 janvier.",
    });
  });

  it("the day kept, a month within one calendar month: its name once", () => {
    const first: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthKey, startDay: 1 },
    ];
    expect(startDayPreview(first, today, 1).sentence).toBe(
      "Décembre ira du 1er au 31 décembre.",
    );
  });

  it("the 1st: décembre keeps its dates, janvier runs 5 → 31 janvier", () => {
    expect(startDayPreview(rules, today, 1)).toEqual({
      changed: true,
      sentence:
        "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.",
    });
  });

  it("a later day: the transition month ends in the month after", () => {
    expect(startDayPreview(rules, today, 27).sentence).toBe(
      "Décembre garde ses dates. Janvier ira du 5 janvier au 26 février, puis chaque mois commencera le 27.",
    );
  });

  it("after a change: the new day is the one kept; back to the 5th is a change", () => {
    expect(startDayPreview(changed, today, 1)).toEqual({
      changed: false,
      sentence: "Décembre ira du 5 décembre au 4 janvier.",
    });
    expect(startDayPreview(changed, today, 5).sentence).toBe(
      "Décembre garde ses dates. Janvier ira du 5 janvier au 4 février, puis chaque mois commencera le 5.",
    );
  });

  it("on the budget month's last day the transition is the month after", () => {
    // 4 janvier 2027 is still décembre's.
    expect(startDayPreview(rules, "2027-01-04" as IsoDate, 1).sentence).toBe(
      "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.",
    );
    // 5 janvier is janvier's: février is the transition month.
    expect(startDayPreview(rules, "2027-01-05" as IsoDate, 1).sentence).toBe(
      "Janvier garde ses dates. Février ira du 5 au 28 février, puis chaque mois commencera le 1er.",
    );
  });

  it("withoutRepeats keeps the first rule and drops a repeated day", () => {
    expect(
      withoutRepeats([
        ...rules,
        { fromMonth: "2027-02" as MonthKey, startDay: 5 },
      ]),
    ).toEqual(rules);
  });
});

describe("the footer", () => {
  it("reads _Pocket 0.1.0, synchronisé à 14 h 32_ in Paris time", () => {
    expect(parisClock(new Date("2026-12-10T13:32:00Z"))).toBe("14:32");
    expect(parisClock(new Date("2026-07-10T07:05:00Z"))).toBe("09:05");
    expect(footerText("0.1.0", new Date("2026-12-10T13:32:00Z"))).toBe(
      "Pocket 0.1.0, synchronisé à 14 h 32",
    );
  });
});

describe("the start day's words come from account-month (WP-20)", () => {
  it("the label and the 31 days are the accounts' ones", () => {
    expect(SETTINGS_COPY.startDay).toBe(ACCOUNT_MONTH_COPY.label);
    expect(START_DAY_OPTIONS).toEqual(ACCOUNT_START_OPTIONS.slice(1));
    expect(START_DAY_OPTIONS[0]?.label).toBe(SETTINGS_COPY.firstOfMonth);
    expect(START_DAY_OPTIONS).toHaveLength(31);
  });
});
