// _Début du mois_ on an account's form (owner round 3, design §4; Task U1).
import { describe, expect, it } from "vitest";
import type { AccountMonthStart } from "../domain/accounts";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { accountRules, changeAccountStart } from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { capitalize, monthName } from "../format/dates";
import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  accountMonthSentence,
  accountStartChoice,
  accountStartDayOf,
  liveClosedMonths,
} from "./account-month";

const m = (key: string) => key as MonthKey;
const d = (date: string) => date as IsoDate;

const sentence = (
  startDay: number | null,
  over: Partial<Parameters<typeof accountMonthSentence>[0]> = {},
) =>
  accountMonthSentence({
    monthStart: [],
    base: [{ fromMonth: m("2026-12"), startDay: 5 }],
    closed: new Set(),
    today: d("2026-12-15"),
    startDay,
    ...over,
  });

const longer: MonthStartRule[] = [{ fromMonth: m("2026-10"), startDay: 5 }];

describe("accountMonthSentence", () => {
  it("the owner's case: budget on the 5th, the card on the 2nd", () => {
    expect(sentence(2)).toBe("Décembre ira du 2 décembre au 1er janvier.");
  });

  it("nothing to change: the month as it is", () => {
    expect(sentence(null)).toBe("Décembre va du 5 décembre au 4 janvier.");
    const monthStart = [{ fromMonth: m("2026-12"), startDay: 2 }];
    expect(sentence(2, { monthStart })).toBe(
      "Décembre va du 2 décembre au 1er janvier.",
    );
    // On 3 January the card is in janvier already.
    expect(sentence(2, { monthStart, today: d("2027-01-03") })).toBe(
      "Janvier va du 2 janvier au 1er février.",
    );
  });

  it("the budget's own day, chosen: no date changes", () => {
    expect(sentence(5)).toBe("Décembre va du 5 décembre au 4 janvier.");
  });

  it("novembre closed: décembre keeps its first day, only its end moves", () => {
    const closed = new Set([m("2026-11")]);
    expect(sentence(2, { base: longer, closed })).toBe(
      "Décembre ira du 5 décembre au 1er janvier.",
    );
    expect(sentence(10, { base: longer, closed })).toBe(
      "Décembre ira du 5 décembre au 9 janvier.",
    );
  });

  it("novembre still open: the current month, from its new first day", () => {
    expect(sentence(2, { base: longer })).toBe(
      "Décembre ira du 2 décembre au 1er janvier.",
    );
  });

  it("a later day in Pocket's first month: it starts next month", () => {
    expect(sentence(10)).toBe("Décembre ira du 5 décembre au 9 janvier.");
  });

  it("back to Comme le budget in Pocket's first month: at once", () => {
    const monthStart = [{ fromMonth: m("2026-12"), startDay: 2 }];
    expect(sentence(null, { monthStart })).toBe(
      "Décembre ira du 5 décembre au 4 janvier.",
    );
  });

  it("day 31 in février: the month's last day", () => {
    const closed = new Set([m("2027-01")]);
    expect(sentence(31, { base: longer, today: d("2027-02-10"), closed })).toBe(
      "Février ira du 5 février au 30 mars.",
    );
    expect(sentence(31, { base: longer, today: d("2027-02-10") })).toBe(
      "Février ira du 28 février au 30 mars.",
    );
    // From 31 to 30, février keeps its first day; its last moves from the 30th.
    const monthStart = [{ fromMonth: m("2026-12"), startDay: 31 }];
    expect(
      sentence(30, { monthStart, base: longer, today: d("2027-02-28") }),
    ).toBe("Février ira du 28 février au 29 mars.");
  });

  it("never disagrees with changeAccountStart", () => {
    const bases: MonthStartRule[][] = [
      [{ fromMonth: m("2026-12"), startDay: 5 }],
      longer,
      [{ fromMonth: m("2026-10"), startDay: 31 }],
      // The budget itself changes in février.
      [...longer, { fromMonth: m("2027-02"), startDay: 12 }],
    ];
    const settings: AccountMonthStart[][] = [
      [],
      [{ fromMonth: m("2026-12"), startDay: 2 }],
      [{ fromMonth: m("2027-01"), startDay: 10 }],
      [
        { fromMonth: m("2026-11"), startDay: 31 },
        { fromMonth: m("2027-01"), startDay: null },
      ],
    ];
    const closings: ReadonlySet<MonthKey>[] = [
      new Set(),
      new Set([m("2026-10"), m("2026-11")]),
      new Set([m("2026-10"), m("2026-11"), m("2026-12")]),
    ];
    const title = (month: MonthKey) =>
      capitalize(monthName(Number(month.slice(5)), "long"));
    const read = /^(\S+) (va|ira) du (\S+) (\S+) au (\S+) (\S+)\.$/;
    const spoken = (date: IsoDate) =>
      `${date.slice(8) === "01" ? "1er" : Number(date.slice(8))} ${monthName(Number(date.slice(5, 7)), "long")}`;
    let changes = 0;
    for (const base of bases)
      for (const monthStart of settings)
        for (const closed of closings)
          for (const today of ["2026-12-03", "2026-12-15", "2027-01-03"])
            for (const startDay of [null, 1, 2, 5, 10, 12, 28, 30, 31]) {
              const input = { monthStart, base, closed, today: d(today) };
              const text = accountMonthSentence({ ...input, startDay });
              const [, name, verb, d1, m1, d2, m2] = read.exec(text) ?? [];
              const before = accountRules({ monthStart }, base);
              const next = changeAccountStart({ ...input, startDay });
              const after = accountRules({ monthStart: next }, base);
              const first = [...base].map((r) => r.fromMonth).sort()[0];
              let month = budgetMonthOf(d(today), before);
              if (first && month < first) month = first;
              if (verb === "ira") {
                changes += 1;
                // Every month between today's and the one named keeps its dates.
                while (title(month) !== name) {
                  expect(budgetMonthRange(month, after)).toEqual(
                    budgetMonthRange(month, before),
                  );
                  month = addMonths(month, 1);
                }
                expect(budgetMonthRange(month, after)).not.toEqual(
                  budgetMonthRange(month, before),
                );
              } else {
                expect(name).toBe(title(month));
                for (let k = month; k < "2028-06"; k = addMonths(k, 1)) {
                  expect(budgetMonthRange(k, after)).toEqual(
                    budgetMonthRange(k, before),
                  );
                }
              }
              const range = budgetMonthRange(month, after);
              expect(`${d1} ${m1}`).toBe(spoken(range.start));
              expect(`${d2} ${m2}`).toBe(spoken(range.end));
            }
    expect(changes).toBeGreaterThan(500);
  });
});

describe("the select", () => {
  it("Comme le budget, then the 31 days", () => {
    expect(ACCOUNT_MONTH_COPY.label).toBe("Début du mois");
    expect(ACCOUNT_START_OPTIONS.map((o) => o.label).slice(0, 4)).toEqual([
      "Comme le budget",
      "Le 1er du mois",
      "Le 2",
      "Le 3",
    ]);
    expect(ACCOUNT_START_OPTIONS).toHaveLength(32);
    expect(ACCOUNT_START_OPTIONS.at(-1)?.label).toBe("Le 31");
  });

  it("the stored choice is the account's latest, and reads back as its day", () => {
    expect(accountStartChoice([])).toBe("budget");
    expect(
      accountStartChoice([
        { fromMonth: m("2027-01"), startDay: 2 },
        { fromMonth: m("2026-12"), startDay: 10 },
      ]),
    ).toBe("2");
    expect(
      accountStartChoice([
        { fromMonth: m("2026-12"), startDay: 10 },
        { fromMonth: m("2027-01"), startDay: null },
      ]),
    ).toBe("budget");
    for (const { value } of ACCOUNT_START_OPTIONS) {
      const startDay = accountStartDayOf(value);
      expect(accountStartChoice([{ fromMonth: m("2026-12"), startDay }])).toBe(
        value,
      );
    }
  });

  it("a month closed again counts, a reopened one doesn't", () => {
    const at = "2026-12-06T10:00:00.000Z";
    expect(
      liveClosedMonths([
        { month: m("2026-10"), reopenedAt: null },
        { month: m("2026-11"), reopenedAt: at },
      ]),
    ).toEqual(new Set([m("2026-10")]));
  });
});
