import type { IsoDate, MonthKey, Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { dayLabel, dayTotalText, groupDays, groupMonths } from "./days";

const TODAY = "2026-12-10" as IsoDate;
const T = exampleIds.transactions;
/** Décembre as activity.md draws it: Ordinateur is left out of the baseline. */
const december = exampleWorld.transactions.filter(
  (tx) =>
    tx.date >= "2026-12-05" &&
    !(tx.lineId && exampleWorld.baselineExcludes.includes(tx.lineId)),
);

const byDate = (txs: Transaction[]) =>
  [...txs].sort((a, b) =>
    a.date === b.date
      ? b.createdAt.localeCompare(a.createdAt)
      : b.date.localeCompare(a.date),
  );

describe("dayLabel", () => {
  it("says Aujourd’hui, Hier, then the weekday and the date", () => {
    expect(dayLabel("2026-12-10" as IsoDate, TODAY)).toBe("Aujourd’hui");
    expect(dayLabel("2026-12-09" as IsoDate, TODAY)).toBe("Hier");
    expect(dayLabel("2026-12-08" as IsoDate, TODAY)).toBe("Mardi 8 décembre");
    expect(dayLabel("2026-12-05" as IsoDate, TODAY)).toBe("Samedi 5 décembre");
    expect(dayLabel("2026-12-01" as IsoDate, TODAY)).toBe("Mardi 1er décembre");
  });

  it("adds the year when it isn't the current one", () => {
    expect(dayLabel("2025-12-07" as IsoDate, TODAY)).toBe(
      "Dimanche 7 décembre 2025",
    );
    expect(dayLabel("2026-12-31" as IsoDate, "2027-01-01" as IsoDate)).toBe(
      "Hier",
    );
  });
});

describe("groupDays", () => {
  const days = groupDays(byDate(december), TODAY);

  it("groups rows by day, newest first, keeping their order", () => {
    expect(days.map((d) => d.label)).toEqual([
      "Aujourd’hui",
      "Hier",
      "Mardi 8 décembre",
      "Lundi 7 décembre",
      "Dimanche 6 décembre",
      "Samedi 5 décembre",
    ]);
    expect(days[0]?.transactions.map((t) => t.id)).toEqual([
      T.croquettes,
      T.pretAuto,
    ]);
  });

  it("totals the money that left each day, bills included (activity.md § Data)", () => {
    expect(days.map((d) => dayTotalText(d).spent)).toEqual([
      "228,90 €",
      "95,40 €",
      "64,00 €",
      null, // Lundi 7: a transfer only, no total
      "122,40 €",
      "780,00 €",
    ]);
  });

  it("adds the day's income after its total", () => {
    const samedi = days[5];
    expect(samedi && dayTotalText(samedi)).toEqual({
      spent: "780,00 €",
      income: "2 580,00 € entrés",
    });
    expect(samedi?.spoken).toBe(
      "Samedi 5 décembre, 780 euros dépensés, 2580 euros entrés.",
    );
    expect(days[0]?.spoken).toBe("Aujourd’hui, 228 euros 90 dépensés.");
    expect(days[3]?.spoken).toBe("Lundi 7 décembre.");
  });

  it("shows income alone on a day with only income", () => {
    const salaire = december.find((t) => t.id === T.salaire) as Transaction;
    const [day] = groupDays([salaire], TODAY);
    expect(day && dayTotalText(day)).toEqual({
      spent: null,
      income: "2 400,00 € entrés",
    });
  });

  it("leaves pot-paid expenses out of the total, and a refund takes off", () => {
    const train = exampleWorld.transactions.find(
      (t) => t.id === T.billetsDeTrain,
    ) as Transaction;
    const [trainDay] = groupDays([train], TODAY, exampleWorld.pendingTransfers);
    expect(trainDay && dayTotalText(trainDay)).toEqual({
      spent: null,
      income: null,
    });
    const pharmacie = december.find((t) => t.id === T.pharmacie) as Transaction;
    const refund: Transaction = {
      ...pharmacie,
      id: "00000000-0000-7000-8000-000000000999" as Transaction["id"],
      type: "refund",
      amount: 240,
    };
    const [day] = groupDays([refund, pharmacie], TODAY);
    expect(day && dayTotalText(day).spent).toBe("5,00 €");
  });

  it("a pot-paid expense counts what its pot didn't cover (Phase 4)", () => {
    const train = exampleWorld.transactions.find(
      (t) => t.id === T.billetsDeTrain,
    ) as Transaction;
    const pending = exampleWorld.pendingTransfers;
    // Fully covered by Voyage's 180 €: nothing to count, as before.
    const [covered] = groupDays([train], TODAY, pending);
    expect(covered && dayTotalText(covered).spent).toBe(null);
    // 150 € from Provision, which held 116,68 €: 33,32 € count.
    const short: Transaction = {
      ...train,
      id: "00000000-0000-7000-8000-000000000998" as Transaction["id"],
      amount: 15000,
      paidFromPotId: exampleIds.pots.provision as Transaction["paidFromPotId"],
    };
    const repay = {
      ...pending[0],
      id: "00000000-0000-7000-8000-000000000997",
      fromPotId: exampleIds.pots.provision,
      amount: 11668,
      sourceTransactionId: short.id,
    } as (typeof pending)[number];
    const [day] = groupDays([short], TODAY, [...pending, repay]);
    expect(day && dayTotalText(day).spent).toBe("33,32\u00a0€");
    expect(day?.transactions[0]?.amount).toBe(15000);
    // Its pending transfer deleted: the whole expense counts.
    const [whole] = groupDays([short], TODAY, [
      { ...repay, deletedAt: "2026-12-10T10:00:00.000Z" },
    ]);
    expect(whole && dayTotalText(whole).spent).toBe("150,00\u00a0€");
  });

  it("skips deleted rows", () => {
    const deleted = december.map((t) =>
      t.id === T.croquettes
        ? { ...t, deletedAt: "2026-12-10T09:00:00.000Z" }
        : t,
    );
    const [today] = groupDays(byDate(deleted), TODAY);
    expect(today?.transactions.map((t) => t.id)).toEqual([T.pretAuto]);
    expect(today && dayTotalText(today).spent).toBe("216,00 €");
  });

  it("lists before-Pocket entries under Avant Pocket, at the bottom", () => {
    const croquettes = december.find(
      (t) => t.id === T.croquettes,
    ) as Transaction;
    const before: Transaction = {
      ...croquettes,
      id: "00000000-0000-7000-8000-000000000998" as Transaction["id"],
      beforePocket: true,
      lineId: null,
      description: null,
      amount: 27670,
    };
    const result = groupDays(byDate([...december, before]), TODAY);
    const last = result.at(-1);
    expect(last?.key).toBe("before-pocket");
    expect(last?.label).toBe("Avant Pocket");
    expect(last?.transactions.map((t) => t.id)).toEqual([before.id]);
    expect(last && dayTotalText(last).spent).toBe("276,70 €");
    expect(result[0]?.transactions).not.toContain(before);
  });
});

describe("groupMonths", () => {
  it("puts search results under month headers, then day headers", () => {
    const rows = byDate(
      exampleWorld.transactions.filter((t) =>
        [T.croquettes, T.billetsDeTrain, T.cadeaux].includes(t.id),
      ),
    );
    const months = groupMonths(rows, TODAY, exampleWorld);
    expect(months.map((m) => [m.month, m.title])).toEqual([
      ["2026-12" as MonthKey, "Décembre"],
      ["2026-11" as MonthKey, "Novembre"],
    ]);
    expect(months[0]?.days.map((d) => d.label)).toEqual([
      "Aujourd’hui",
      "Dimanche 6 décembre",
    ]);
    expect(months[1]?.days.map((d) => d.label)).toEqual(["Mardi 1er décembre"]);
  });

  it("counts a row for its stored month and names other years", () => {
    const croquettes = exampleWorld.transactions.find(
      (t) => t.id === T.croquettes,
    ) as Transaction;
    const old: Transaction = {
      ...croquettes,
      id: "00000000-0000-7000-8000-000000000997" as Transaction["id"],
      date: "2025-12-20" as IsoDate,
    };
    const moved: Transaction = {
      ...croquettes,
      id: "00000000-0000-7000-8000-000000000996" as Transaction["id"],
      date: "2026-12-04" as IsoDate,
      countsFor: "2026-12" as MonthKey,
    };
    const months = groupMonths([moved, old], TODAY, exampleWorld);
    expect(months.map((m) => m.title)).toEqual(["Décembre", "Décembre 2025"]);
  });

  it("places a row with no stored month by its line's account's month", () => {
    const courses = exampleWorld.transactions.find(
      (t) => t.id === T.coursesDimanche,
    ) as Transaction;
    const row = { ...courses, date: "2027-01-03" as IsoDate, countsFor: null };
    const accounts = exampleWorld.accounts.map((a) =>
      a.id === exampleIds.accounts.carteTitresRestaurant
        ? {
            ...a,
            monthStart: [{ fromMonth: "2026-12" as MonthKey, startDay: 2 }],
          }
        : a,
    );
    const monthOf = (ctx: Parameters<typeof groupMonths>[2]) =>
      groupMonths([row], TODAY, ctx).map((m) => m.month);
    expect(monthOf(exampleWorld)).toEqual(["2026-12"]);
    expect(monthOf({ ...exampleWorld, accounts })).toEqual(["2027-01"]);
  });
});

it("paginates by counted month and keeps a complete last-day total", () => {
  const rows = byDate(december);
  const first = rows[0];
  if (!first) throw new Error("Missing example");
  const later = { ...first, countsFor: "2027-01" as MonthKey };
  const page = groupMonths([...rows, later], TODAY, exampleWorld, [], 2);
  expect(page.map((s) => s.month)).toEqual(["2027-01", "2026-12"]);
  const last = page[1]?.days[0];
  expect(last?.transactions).toHaveLength(1);
  expect(last?.countedEntries).toBe(2);
  expect(last?.spent).toBe(22890);
});
