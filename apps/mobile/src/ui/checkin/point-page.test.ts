// Point de la semaine as locked (D14), pure: the header, the slips by their
// name, a purchase's slip and its chips, the pocket's day columns and what a
// day reads, the week's budget bars (docs/design/prototypes/cloture-point).
import type {
  Id,
  IsoDate,
  MonthKey,
  PointChip,
  Transaction,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  dayColumns,
  pointChipViews,
  pointHeader,
  pointSlipName,
  purchaseView,
  weekBudgetBars,
  willRemain,
} from "./point-page";

const id = (s: string) => s as Id;
const d = (s: string) => s as IsoDate;
const WEEK = { start: d("2026-12-07"), end: d("2026-12-13") };

const tx = (over: Partial<Transaction>): Transaction =>
  ({
    id: id("pharma"),
    type: "expense",
    amount: 740,
    date: d("2026-12-09"),
    accountId: id("cc"),
    lineId: null,
    name: "Pharmacie",
    description: null,
    deletedAt: null,
    ...over,
  }) as Transaction;

describe("pointHeader", () => {
  it("says the week while open, when it was done once done", () => {
    expect(pointHeader(WEEK, null)).toEqual({
      title: "Point de la semaine",
      subtitle: "Du 7 au 13 décembre",
    });
    expect(pointHeader(WEEK, "2026-12-13T18:05:00.000Z")).toEqual({
      title: "Point de la semaine",
      subtitle: "Fait dimanche à 19 h 05",
    });
  });
});

describe("the slips", () => {
  it("names a purchase by its name, the balance by the account", () => {
    expect(
      pointSlipName({
        kind: "purchase",
        transaction: tx({}),
        month: "2026-12" as MonthKey,
        chips: [],
      }),
    ).toBe("Pharmacie");
    expect(
      pointSlipName({ kind: "balance", accountId: id("cc"), balance: 1 }),
    ).toBe("Compte courant");
  });

  it("says a purchase's day, and cash", () => {
    expect(purchaseView(tx({}), false)).toMatchObject({
      title: "Pharmacie",
      amount: "7,40 €",
      sub: "Mercredi 9, pas dans ton plan",
    });
    expect(
      purchaseView(tx({ name: "Boulangerie", date: d("2026-12-12") }), true)
        .sub,
    ).toBe("Samedi 12, en espèces, pas dans ton plan");
  });

  it("offers every everyday line with what it has left, or dépassé", () => {
    const chips: PointChip[] = [
      { lineId: id("courses"), left: 7820, delta: 740 },
      { lineId: id("sorties"), left: -2000, delta: 0 },
    ];
    const views = pointChipViews(
      chips,
      [
        { id: id("courses"), name: "Courses", groupId: id("g") },
        { id: id("sorties"), name: "Sorties", groupId: id("g") },
      ],
      [{ id: id("g"), icon: "shopping_cart", color: "menthe" }],
    );
    expect(views.map((v) => [v.name, v.text])).toEqual([
      ["Courses", "reste 78,20 €"],
      ["Sorties", "dépassé"],
    ]);
    expect(views[0]?.spoken).toBe("Courses, reste 78 euros 20");
  });

  it("a purchase with no date, once made, is fait; over, dépassé", () => {
    const text = (left: number) =>
      pointChipViews(
        [{ lineId: id("coiffeur"), left, delta: 0 }],
        [
          {
            id: id("coiffeur"),
            name: "Coiffeur",
            groupId: id("g"),
            undated: true,
          },
        ],
        [],
      )[0];
    expect(text(0)).toMatchObject({ text: "fait", spoken: "Coiffeur, fait" });
    expect(text(-500)?.text).toBe("dépassé");
    expect(text(2500)?.text).toMatch(/^reste 25/);
  });

  it("shows a line's own icon, else its group's (lineIcon)", () => {
    const views = pointChipViews(
      [
        { lineId: id("courses"), left: 7820, delta: 740 },
        { lineId: id("sorties"), left: 100, delta: 0 },
      ],
      [
        { id: id("courses"), name: "Courses", groupId: id("g"), icon: null },
        {
          id: id("sorties"),
          name: "Sorties",
          groupId: id("g"),
          icon: "local_bar",
        },
      ],
      [{ id: id("g"), icon: "shopping_cart", color: "menthe" }],
    );
    expect(views.map((v) => v.icon)).toEqual(["shopping_cart", "local_bar"]);
    const bars = weekBudgetBars(
      [{ lineId: id("sorties"), planned: 2000, spent: 100 }],
      [
        {
          id: id("sorties"),
          name: "Sorties",
          groupId: id("g"),
          icon: "local_bar",
        },
      ],
      [{ id: id("g"), icon: "shopping_cart", color: "menthe" }],
    );
    expect(bars[0]?.icon).toBe("local_bar");
  });
});

describe("dayColumns", () => {
  const days = [
    { date: d("2026-12-07"), spent: 0, unfiled: 0, transactionIds: [] },
    { date: d("2026-12-08"), spent: 6400, unfiled: 0, transactionIds: [] },
    {
      date: d("2026-12-09"),
      spent: 10140,
      unfiled: 740,
      transactionIds: [id("pharma")],
    },
  ];

  it("draws one column a day, yellow what has no line, and reads the week", () => {
    const c = dayColumns(days, null);
    expect(c.columns.map((x) => x.label)).toEqual(["lun.", "mar.", "mer."]);
    expect(c.columns[2]?.unfiled).toBeCloseTo(740 / 10140, 5);
    expect(c.columns[2]?.filed).toBeCloseTo((10140 - 740) / 10140, 5);
    expect(c.label).toBe("Dépensé cette semaine");
    expect(c.amount).toBe(16540);
    expect(c.key).toBe("7,40 € à ranger");
    expect(c.value).toBe("toute la semaine, 165 euros 40");
  });

  it("reads one day", () => {
    const c = dayColumns(days, 1);
    expect(c.label).toBe("Dépensé mardi 8");
    expect(c.amount).toBe(6400);
    expect(c.value).toBe("mardi, 64 euros");
    expect(c.columns[1]?.on).toBe(true);
  });
});

describe("weekBudgetBars", () => {
  it("is one of Home's bars per weekly line: what is left, or how much more", () => {
    const bars = weekBudgetBars(
      [
        { lineId: id("courses"), planned: 3500, spent: 3450 },
        { lineId: id("sorties"), planned: 2000, spent: 2800 },
      ],
      [
        { id: id("courses"), name: "Courses", groupId: id("g") },
        { id: id("sorties"), name: "Sorties", groupId: id("g") },
      ],
      [{ id: id("g"), icon: "shopping_cart", color: "menthe" }],
    );
    expect(bars[0]).toMatchObject({
      name: "Courses",
      end: "reste 0,50 €",
      over: false,
    });
    expect(bars[0]?.level).toBeCloseTo(50 / 3500, 5);
    expect(bars[1]).toMatchObject({ end: "8 € de plus", over: true });
    expect(bars[0]?.spoken).toBe(
      "Courses, 34 euros 50 sur 35 euros, reste 50 centimes",
    );
  });
});

describe("willRemain", () => {
  it("is the account's balance after next week's bills and income", () => {
    const due = [
      { kind: "bill", planned: 6800, actual: null, status: "upcoming" },
      { kind: "income", planned: 10000, actual: null, status: "upcoming" },
      { kind: "bill", planned: 1000, actual: 1200, status: "paid" },
    ] as never;
    expect(willRemain(128667, due)).toEqual({
      text: "Il restera 1\u202f318,67\u00a0€ sur ton compte courant.",
      spoken: "Il restera 1318 euros 67 sur ton compte courant.",
    });
  });
});
