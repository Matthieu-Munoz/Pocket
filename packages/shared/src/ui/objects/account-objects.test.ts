// The accounts as objects: the path, the pocket's rows, the level cards and
// the sheet they all open (docs/design/components/pocket-objects.md).
import { describe, expect, it } from "vitest";
import type { AccountKind } from "../../domain/accounts";
import type { Id, IsoDate } from "../../domain/primitives";
import type { AccountPath, PathPoint } from "../../engine/account-path";
import {
  accountObjects,
  accountPathView,
  accountSheetView,
  type ObjectAccount,
  pathScale,
} from "./account-objects";

const d = (s: string) => s as IsoDate;
const id = (n: number) =>
  `0193a5b2-7c00-7000-8000-${String(n).padStart(12, "0")}` as Id;
const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;
const END = d("2027-01-04");

let made = 0;
const account = (
  name: string,
  kind: AccountKind,
  balance: number,
  planned: number,
  over: Partial<ObjectAccount> = {},
): ObjectAccount => ({
  id: id(++made),
  name,
  kind,
  starred: false,
  archivedAt: null,
  until: END,
  balance,
  planned,
  ...over,
});
const main = account("Compte courant", "current", 148235, 125360);
const livret = account("Livret A", "savings", 620000, 604917);
const card = account("Titres-resto", "mealVoucher", 14350, 5280);
const cash = account("Espèces", "cash", 4000, 4000);
const loan = account("Prêt auto", "loan", 345600, 345600);
const example = [main, livret, card, cash, loan];
const objects = (accounts: ObjectAccount[], mainId: Id | null = main.id) =>
  accountObjects({ accounts, mainId, monthEnd: END });
const starred = (a: ObjectAccount) => ({ ...a, starred: true });

describe("the pocket's rows", () => {
  it("the main account, then the everyday ones, both amounts with cents", () => {
    const view = objects(example);
    expect(view?.rows.map((r) => r.name)).toEqual([
      "Compte courant",
      "Titres-resto",
      "Espèces",
    ]);
    expect(view?.rowsNote).toBe("aujourd’hui, puis au 4 janv.");
    const [first, , last] = view?.rows ?? [];
    expect(plain(first?.today)).toBe("1 482,35 €");
    expect(plain(first?.planned ?? null)).toBe("1 253,60 €");
    expect(first).toMatchObject({ icon: "account_balance", until: null });
    expect(plain(last?.today)).toBe("40,00 €");
    expect(plain(first?.spoken)).toBe(
      "Compte courant, 1482 euros 35 aujourd’hui, 1253 euros 60 prévus au 4 janvier",
    );
  });

  it("a star comes before the other everyday accounts; three at most", () => {
    const names = (accounts: ObjectAccount[]) =>
      objects(accounts)?.rows.map((r) => r.name);
    expect(names([main, livret, card, starred(cash)])).toEqual([
      "Compte courant",
      "Espèces",
      "Titres-resto",
    ]);
    expect(names([main, starred(livret), card, starred(cash)])).toEqual([
      "Compte courant",
      "Livret A",
      "Espèces",
    ]);
  });

  it("an account with its own month writes its day", () => {
    const own = { ...card, until: d("2026-12-30") };
    const row = objects([main, own])?.rows[1];
    expect(row?.until).toBe("au 30 déc.");
    expect(row?.spoken).toContain("prévus au 30 décembre");
  });

  it("no account: nothing, so the pocket has one page", () => {
    expect(objects([])).toBeNull();
    expect(objects([loan])).toBeNull();
  });
});

describe("the level cards", () => {
  const cards = (accounts: ObjectAccount[]) => objects(accounts)?.cards ?? [];

  it("the other everyday accounts, then the starred savings", () => {
    expect(cards(example).map((c) => c.name)).toEqual([
      "Titres-resto",
      "Espèces",
    ]);
    expect(
      cards([main, starred(livret), card, cash]).map((c) => c.name),
    ).toEqual(["Titres-resto", "Espèces", "Livret A"]);
    expect(objects(example)?.mainId).toBe(main.id);
  });

  it("four at most; an odd last one is wide", () => {
    const many = Array.from({ length: 6 }, (_, i) =>
      account(`C${i}`, "cash", 100, 100),
    );
    expect(cards([main, ...many])).toHaveLength(4);
    expect(cards([main, ...many]).map((c) => c.wide)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(cards([main, ...many.slice(0, 3)]).map((c) => c.wide)).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("the level is what stays of today", () => {
    const [titres] = cards(example);
    expect(titres).toMatchObject({
      level: 5280 / 14350,
      below: false,
      color: "menthe",
      icon: "restaurant",
      until: null,
    });
    expect(plain(titres?.planned)).toBe("52,80 €");
    expect(plain(titres?.spoken)).toBe(
      "Titres-resto, 52 euros 80 prévus au 4 janvier, 143 euros 50 aujourd’hui",
    );
  });

  it.each([
    // today, planned, level, below
    [4000, 9000, 1, false],
    [0, 9000, 1, false],
    [-500, 9000, 1, false],
    [4000, 0, 0, false],
    [0, 0, 0, false],
    [4000, -2800, null, true],
  ])("today %i, planned %i: level %s", (today, planned, level, below) => {
    const [one] = cards([main, account("X", "cash", today, planned)]);
    expect(one).toMatchObject({ level, below });
  });

  it("below zero keeps its minus; its own month its day", () => {
    const [one] = cards([
      main,
      account("X", "cash", 4000, -2800, { until: d("2026-12-30") }),
    ]);
    expect(plain(one?.planned)).toBe("−28 €");
    expect(one?.until).toBe("au 30 déc.");
  });
});

const point = (day: string, balance: number, over: Partial<PathPoint> = {}) =>
  ({
    day: d(day),
    balance,
    real: false,
    items: [],
    undated: 0,
    ...over,
  }) satisfies PathPoint;
const path = (
  points: PathPoint[],
  over: Partial<AccountPath> = {},
): AccountPath => ({ points, undated: 0, belowZero: null, ...over });
const example3 = path(
  [
    point("2026-12-10", 148235, { real: true }),
    point("2026-12-10", 141435, {
      items: [{ id: "e", label: "Électricité", amount: -6800 }],
    }),
    point("2026-12-11", 118000, {
      items: [
        {
          id: "v",
          label: "À reprendre de la poche Voyage",
          amount: 18000,
          transfer: true,
        },
      ],
      undated: -41435,
    }),
    point("2027-01-04", 125360, {
      items: [{ id: "s", label: "Salaire", amount: 7360 }],
    }),
  ],
  { undated: -41435 },
);

describe("the path's words", () => {
  it("its ends, its last balance, and the lowest day when it isn't the last", () => {
    const view = accountPathView(main, example3);
    expect(view).toMatchObject({
      from: "aujourd’hui",
      to: "4 janv.",
      belowZero: null,
      points: example3.points,
    });
    expect(plain(view.planned)).toBe("1 253,60 €");
    expect(plain(view.spoken)).toBe(
      "Compte courant, 1253 euros 60 prévus au 4 janvier, au plus bas 1180 euros le 11 décembre",
    );
  });

  it("the lowest day unsaid when it is the last", () => {
    const down = path([
      point("2026-12-10", 4000, { real: true }),
      point("2027-01-04", 3000),
    ]);
    expect(
      plain(accountPathView({ ...main, planned: 3000 }, down).spoken),
    ).toBe("Compte courant, 30 euros prévus au 4 janvier");
  });

  it("the first day below zero, in words", () => {
    const low = path(example3.points, { belowZero: d("2026-12-28") });
    const view = accountPathView(main, low);
    expect(view.belowZero).toBe("Sous zéro le 28 décembre");
    expect(view.spoken).toContain("Sous zéro le 28 décembre");
  });
});

describe("the path's scale", () => {
  const size = { width: 100, height: 112, top: 6, bottom: 40 };

  it("days across, the highest balance at the top, the lowest at the bottom", () => {
    const { points, zero } = pathScale(
      [
        point("2026-12-10", 100, { real: true }),
        point("2026-12-10", 50),
        point("2026-12-11", 0),
        point("2026-12-19", 100),
      ],
      size,
    );
    expect(points).toEqual([
      { x: 0, y: 6 },
      // What today still pays is a step of its own.
      { x: 10, y: 39 },
      { x: 20, y: 72 },
      { x: 100, y: 6 },
    ]);
    expect(zero).toBeNull();
  });

  it("takes the days before today as they come", () => {
    const { points } = pathScale(
      [
        point("2026-12-05", 100, { real: true }),
        point("2026-12-10", 50, { real: true }),
        point("2026-12-15", 0),
      ],
      size,
    );
    expect(points.map((p) => p.x)).toEqual([0, 50, 100]);
  });

  it("a zero line once something is below it, even all of it", () => {
    const across = pathScale(
      [point("2026-12-10", 100), point("2026-12-11", -100)],
      size,
    );
    expect(across.zero).toBe(39);
    const under = pathScale(
      [point("2026-12-10", -50), point("2026-12-11", -100)],
      size,
    );
    expect(under.zero).toBe(6);
    expect(under.points.map((p) => p.y)).toEqual([39, 72]);
  });

  it("the month's last day is a step across the whole width", () => {
    const { points } = pathScale(
      [point("2027-01-04", 100, { real: true }), point("2027-01-04", 0)],
      size,
    );
    expect(points).toEqual([
      { x: 0, y: 6 },
      { x: 100, y: 72 },
    ]);
  });

  it("a balance that never moves is a flat line; no point, no line", () => {
    const { points } = pathScale(
      [point("2026-12-10", 100), point("2026-12-11", 100)],
      { width: 10, height: 10 },
    );
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(pathScale([], size)).toEqual({ points: [], zero: null });
  });
});

describe("the account's sheet", () => {
  const view = accountSheetView(main, example3);

  it("today, everything still to come, the end, named after the account", () => {
    expect(view.title).toBe("Compte courant");
    expect(view.rows.map((r) => [r.label, plain(r.text), r.planned])).toEqual([
      ["Aujourd’hui", "1 482,35 €", false],
      ["Électricité", "−68 €", true],
      ["Salaire", "+73,60 €", true],
      // Its day is the person's: after what has one.
      ["À reprendre de la poche Voyage", "+180 €", true],
      ["Dépenses encore prévues", "−414,35 €", true],
      ["Prévu au 4 janvier", "1 253,60 €", true],
    ]);
    expect(view.belowZero).toBeNull();
  });

  it("adds up exactly", () => {
    const rows = view.rows.map((r) => r.amount);
    const last = rows.pop();
    expect(rows.reduce((a, b) => a + b, 0)).toBe(last);
  });

  it("lists nothing at zero", () => {
    const still = path([
      point("2026-12-10", 4000, { real: true }),
      point("2027-01-04", 4000),
    ]);
    expect(accountSheetView(cash, still).rows.map((r) => r.label)).toEqual([
      "Aujourd’hui",
      "Prévu au 4 janvier",
    ]);
  });
});
