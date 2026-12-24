// Quick add, Task S1 (lane shared-what): screen 2's suggestions, "C'était
// quoi ?" (docs/superpowers/specs/2026-12-10-quick-add-design.md § Ranking,
// § Screen 2), on the example world plus added rows.
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import {
  addDays,
  type Id,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { type LikelyMode, likelyLines } from "./logging";
import type { LineProgress, PlanContext } from "./types";
import {
  lineLeft,
  linesForNewName,
  WHAT_MAX,
  type WhatSuggestion,
  whatSuggestions,
} from "./what";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const ctx: PlanContext = buildMonthInput(W, DEC);
const L = X.lines;
const A = X.accounts;
const ago = (n: number) => addDays(TODAY, -n);

let seq = 0;
/** A live manual expense of 10 € on Compte courant, dated today, unless overridden. */
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "e")}` as Id,
    type: "expense",
    amount: 1000,
    date: TODAY,
    countsFor: null,
    accountId: A.compteCourant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    createdAt: `${overrides.date ?? TODAY}T18:00:00.000Z`,
    updatedAt: `${overrides.date ?? TODAY}T18:00:00.000Z`,
    ...overrides,
  } as Transaction;
}

const what = (
  mode: LikelyMode,
  over: Partial<PlanContext> = {},
  query = "",
): WhatSuggestion[] =>
  whatSuggestions({
    mode,
    month: DEC,
    today: TODAY,
    ctx: { ...ctx, ...over },
    query,
  });

/** The example world's rows plus `extra`. */
const withRows = (...extra: Transaction[]): Partial<PlanContext> => ({
  transactions: [...ctx.transactions, ...extra],
});

/** A suggestion's title: the name, else the line's name. */
const title = (s: WhatSuggestion) => (s.kind === "name" ? s.name : s.line.name);
const titles = (xs: WhatSuggestion[]) => xs.map(title);

function nameOf(xs: WhatSuggestion[], key: string) {
  const found = xs.find((s) => s.kind === "name" && s.key === key);
  if (found?.kind !== "name") throw new Error(`no name ${key}`);
  return found;
}

const archive = (lines: Line[], id: Id): Line[] =>
  lines.map((l) =>
    l.id === id ? { ...l, archivedAt: "2026-12-09T10:00:00.000Z" } : l,
  );

describe("whatSuggestions: names", () => {
  it("boulangerie folds spellings: one suggestion titled with the latest spelling", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Boulangerie", date: ago(9) }),
        tx({ name: " boulangerie ", date: ago(5) }),
        tx({ name: "Boulangérie", date: ago(1) }),
      ),
    );
    const named = result.filter((s) => s.kind === "name");
    expect(named).toHaveLength(1);
    expect(named[0]).toMatchObject({
      kind: "name",
      key: "boulangerie",
      name: "Boulangérie",
      lastUsed: ago(1),
    });
  });

  it("shows the latest spelling trimmed", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Boulangerie", date: ago(9) }),
        tx({ name: "  boulangerie  ", date: ago(1) }),
      ),
    );
    expect(nameOf(result, "boulangerie").name).toBe("boulangerie");
  });

  it("a name of spaces is no name, and the seeded Pharmacie (description only) isn't remembered", () => {
    const result = what("expense", withRows(tx({ name: "   " })));
    expect(result.filter((s) => s.kind === "name")).toEqual([]);
  });

  it("deleted and before-Pocket rows don't count; nor do transfers or adjustments", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Supprimé", deletedAt: "2026-12-10T19:00:00.000Z" }),
        tx({ name: "Avant", beforePocket: true }),
        tx({ name: "Virement", type: "transfer", toAccountId: A.livretA }),
        tx({ name: "Ajustement", type: "adjustment" }),
      ),
    );
    expect(result.filter((s) => s.kind === "name")).toEqual([]);
  });

  it("a use more than 180 days ago, or in the future, doesn't count", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Ancien", date: ago(181) }),
        tx({ name: "Limite", date: ago(180) }),
        tx({ name: "Demain", date: addDays(TODAY, 1) }),
      ),
      "",
    );
    const keys = result.flatMap((s) => (s.kind === "name" ? [s.key] : []));
    expect(keys).toEqual(["limite"]);
  });
});

describe("whatSuggestions: weights", () => {
  it("a name used once 2 days ago ranks above a line used once 20 days ago", () => {
    const result = what("expense", {
      transactions: [
        tx({ lineId: L.coiffeur, date: ago(20) }),
        tx({ name: "Boulangerie", date: ago(2) }),
      ],
    });
    const t = titles(result);
    expect(t.indexOf("Boulangerie")).toBeLessThan(t.indexOf("Coiffeur"));
    expect(t[0]).toBe("Boulangerie");
    expect(t[1]).toBe("Coiffeur");
  });

  it("a use 0–30 days ago weighs 1 ÷ (1 + daysAgo ÷ 7); 31–180 days ago, 0.05", () => {
    // 30 days ago: 7 ÷ 37 ≈ 0.189; 31 days ago: 0.05 each.
    // Three uses 31+ days ago (0.15) stay under one use 30 days ago.
    const three = [31, 60, 179].map((n) => tx({ name: "Trois", date: ago(n) }));
    const result = what("expense", {
      transactions: [...three, tx({ name: "Une", date: ago(30) })],
    });
    expect(titles(result).slice(0, 2)).toEqual(["Une", "Trois"]);
    // Four of them (0.20) pass it.
    const four = [...three, tx({ name: "Trois", date: ago(45) })];
    expect(
      titles(
        what("expense", {
          transactions: [...four, tx({ name: "Une", date: ago(30) })],
        }),
      ).slice(0, 2),
    ).toEqual(["Trois", "Une"]);
  });

  it("an old name is absent from the empty-query list when 8 others outweigh it, present when the query matches it", () => {
    const eight = [
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta",
      "Echo",
      "Foxtrot",
      "Golf",
      "Hotel",
    ].map((name) => tx({ name }));
    const rows = {
      transactions: [...eight, tx({ name: "Vieux", date: ago(100) })],
    };
    const empty = what("expense", rows);
    expect(empty).toHaveLength(WHAT_MAX);
    expect(titles(empty)).not.toContain("Vieux");
    expect(titles(what("expense", rows, "vieu"))).toEqual(["Vieux"]);
  });

  it("searching, the name typed in full comes first, even when 8 longer matches outweigh it", () => {
    const longer = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
      tx({ name: `Pharmacie ${n}` }),
    );
    const rows = {
      transactions: [...longer, tx({ name: "Pharmacie", date: ago(100) })],
    };
    const found = what("expense", rows, "pharmacie");
    expect(found).toHaveLength(WHAT_MAX);
    expect(titles(found)[0]).toBe("Pharmacie");
    expect(titles(what("expense", rows, " PHARMACIÉ "))[0]).toBe("Pharmacie");
    expect(titles(what("expense", rows, "pharma"))).not.toContain("Pharmacie");
  });

  it("with fewer than 8 used, unused lines follow in plan order", () => {
    const result = what("expense", {
      transactions: [tx({ name: "Boulangerie" })],
    });
    const planOrder = likelyLines({
      mode: "expense",
      month: DEC,
      today: TODAY,
      ctx: { ...ctx, transactions: [] },
    })
      .filter((l) => !l.due)
      .map((l) => l.line.name);
    expect(result[0]).toMatchObject({ kind: "name", name: "Boulangerie" });
    expect(titles(result.slice(1))).toEqual(planOrder.slice(0, WHAT_MAX - 1));
    expect(planOrder.slice(0, 3)).toEqual(["Courses", "Carburant", "Sorties"]);
  });

  it("no double count: rows named Carrefour on Courses add nothing to the bare Courses line", () => {
    const carrefour = [0, 1, 2].map((n) =>
      tx({ name: "Carrefour", lineId: L.courses, date: ago(n) }),
    );
    const result = what("expense", {
      transactions: [...carrefour, tx({ lineId: L.coiffeur, date: ago(10) })],
    });
    const t = titles(result);
    expect(t[0]).toBe("Carrefour");
    // Coiffeur (one use, 10 days ago) above Courses (no unnamed use), though
    // Courses comes first in plan order.
    expect(t.indexOf("Coiffeur")).toBeLessThan(t.indexOf("Courses"));
    // An unnamed use on Courses does count for the line.
    const withBare = what("expense", {
      transactions: [
        ...carrefour,
        tx({ lineId: L.coiffeur, date: ago(10) }),
        tx({ lineId: L.courses, date: ago(1) }),
      ],
    });
    const t2 = titles(withBare);
    expect(t2.indexOf("Courses")).toBeLessThan(t2.indexOf("Coiffeur"));
  });

  it("before-Pocket and deleted rows give a line no weight", () => {
    const result = what("expense", {
      transactions: [
        tx({ lineId: L.cadeaux, beforePocket: true }),
        tx({ lineId: L.cadeaux, deletedAt: "2026-12-10T19:00:00.000Z" }),
      ],
    });
    // Plan order, as with no use at all.
    expect(titles(result)).toEqual(
      titles(what("expense", { transactions: [] })),
    );
  });
});

describe("whatSuggestions: a name's memory", () => {
  it("comes from the latest use: emoji, line and account", () => {
    const result = what(
      "expense",
      withRows(
        tx({
          name: "Boulangerie",
          emoji: "🥖",
          lineId: L.courses,
          accountId: A.compteCourant,
          date: ago(3),
        }),
        tx({
          name: "Boulangerie",
          emoji: "🥐",
          lineId: null,
          accountId: A.carteTitresRestaurant,
          date: ago(1),
        }),
      ),
    );
    expect(nameOf(result, "boulangerie").memory).toEqual({
      lineId: null,
      emoji: "🥐",
      accountId: A.carteTitresRestaurant,
    });
    const later = what(
      "expense",
      withRows(
        tx({ name: "Carrefour", emoji: "🛒", lineId: L.courses, date: ago(1) }),
      ),
    );
    expect(nameOf(later, "carrefour").memory).toEqual({
      lineId: L.courses,
      emoji: "🛒",
      accountId: A.compteCourant,
    });
  });

  it("the same day: the later saved wins", () => {
    const result = what(
      "expense",
      withRows(
        tx({
          name: "Boulangerie",
          emoji: "🥐",
          createdAt: "2026-12-10T19:00:00.000Z",
        }),
        tx({
          name: "Boulangerie",
          emoji: "🥖",
          createdAt: "2026-12-10T08:00:00.000Z",
        }),
      ),
    );
    expect(nameOf(result, "boulangerie").memory.emoji).toBe("🥐");
  });

  it("a line archived since: no line", () => {
    const result = what("expense", {
      ...withRows(tx({ name: "Salon", lineId: L.coiffeur })),
      lines: archive(ctx.lines, L.coiffeur),
    });
    expect(nameOf(result, "salon").memory.lineId).toBeNull();
  });

  it("a line not offered in the mode: no line (a bill not due, an income line in expense mode)", () => {
    // Téléphone: a bill due the 12th, not offered in expense mode on the 10th.
    const phone = what(
      "expense",
      withRows(tx({ name: "Free", lineId: L.telephone, date: ago(30) })),
    );
    expect(nameOf(phone, "free").memory.lineId).toBeNull();
    const income = what(
      "expense",
      withRows(tx({ name: "Bizarre", lineId: L.salaire })),
    );
    expect(nameOf(income, "bizarre").memory.lineId).toBeNull();
    // Électricité is due today: offered, so remembered.
    const due = what(
      "expense",
      withRows(tx({ name: "EDF", lineId: L.electricite, date: ago(40) })),
    );
    expect(nameOf(due, "edf").memory.lineId).toBe(L.electricite);
  });

  it("a spending line in income mode, or a bill in refund mode: no line", () => {
    const income = what(
      "income",
      withRows(tx({ type: "income", name: "Vinted", lineId: L.courses })),
    );
    expect(nameOf(income, "vinted").memory.lineId).toBeNull();
    const refund = what(
      "refund",
      withRows(tx({ name: "EDF", lineId: L.electricite })),
    );
    expect(nameOf(refund, "edf").memory.lineId).toBeNull();
  });

  it("an archived account: no account (the default)", () => {
    const result = what("expense", {
      ...withRows(tx({ name: "Cantine", accountId: A.carteTitresRestaurant })),
      accounts: ctx.accounts.map((a) =>
        a.id === A.carteTitresRestaurant
          ? { ...a, archivedAt: "2026-12-09T10:00:00.000Z" }
          : a,
      ),
    });
    expect(nameOf(result, "cantine").memory.accountId).toBeNull();
  });

  it("an account that is gone: no account", () => {
    const result = what("expense", {
      ...withRows(tx({ name: "Cantine", accountId: A.carteTitresRestaurant })),
      accounts: ctx.accounts.filter((a) => a.id !== A.carteTitresRestaurant),
    });
    expect(nameOf(result, "cantine").memory.accountId).toBeNull();
  });

  it("a pot payment: no line and the default account, the emoji kept", () => {
    const result = what(
      "expense",
      withRows(
        tx({
          name: "Billets",
          emoji: "🚆",
          lineId: L.sorties,
          paidFromPotId: X.pots.voyage,
        }),
      ),
    );
    expect(nameOf(result, "billets").memory).toEqual({
      lineId: null,
      emoji: "🚆",
      accountId: null,
    });
  });
});

describe("whatSuggestions: lines", () => {
  it("line rows carry the month's planned amount and no due flag in expense mode", () => {
    const result = what("expense");
    const courses = result.find(
      (s) => s.kind === "line" && s.line.id === L.courses,
    );
    expect(courses).toMatchObject({ kind: "line", due: false });
    expect(courses?.kind === "line" && courses.planned).toBeGreaterThan(0);
  });

  it("due bills: Électricité (due today) is absent with an empty query, present for élec", () => {
    expect(titles(what("expense"))).not.toContain("Électricité");
    const found = what("expense", {}, "élec");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      kind: "line",
      due: true,
      planned: 6800,
    });
    expect(title(found[0] as WhatSuggestion)).toBe("Électricité");
    expect(titles(what("expense", {}, "ELEC"))).toEqual(["Électricité"]);
  });

  it("bills that aren't due stay out, even searched", () => {
    expect(titles(what("expense", {}, "telephone"))).toEqual([]);
  });

  it("income mode: income lines and names used on income only", () => {
    const result = what(
      "income",
      withRows(
        tx({ type: "income", name: "Vinted", emoji: "👕" }),
        tx({ name: "Boulangerie" }),
        tx({ type: "refund", name: "Remboursé" }),
      ),
    );
    expect(result.filter((s) => s.kind === "name").map(title)).toEqual([
      "Vinted",
    ]);
    const lines = result.flatMap((s) => (s.kind === "line" ? [s.line] : []));
    expect(lines.map((l) => l.kind)).toEqual(lines.map(() => "income"));
    expect(lines.map((l) => l.name).sort()).toEqual([
      "Salaire",
      "Titres-restaurant",
    ]);
  });

  it("income mode: a due income line comes first, with its planned amount", () => {
    // Without December's pay, Salaire (5th) and Titres-restaurant are due.
    const result = what("income", {
      transactions: [tx({ type: "income", name: "Vinted" })],
    });
    expect(result.slice(0, 2).map(title)).toEqual([
      "Salaire",
      "Titres-restaurant",
    ]);
    expect(result[0]).toMatchObject({ due: true, planned: 240000 });
    expect(result[2]).toMatchObject({ kind: "name", name: "Vinted" });
  });

  it("refund mode: spending lines and names used on expenses or refunds", () => {
    const result = what(
      "refund",
      withRows(
        tx({ type: "income", name: "Vinted" }),
        tx({ name: "Boulangerie" }),
        tx({ type: "refund", name: "Decathlon" }),
      ),
    );
    expect(
      result
        .filter((s) => s.kind === "name")
        .map(title)
        .sort(),
    ).toEqual(["Boulangerie", "Decathlon"]);
    const lines = result.flatMap((s) => (s.kind === "line" ? [s.line] : []));
    expect(new Set(lines.map((l) => l.kind))).toEqual(new Set(["spending"]));
  });

  it("transfer mode: no names", () => {
    const result = what(
      "transfer",
      withRows(
        tx({ type: "transfer", name: "Livret", toAccountId: A.livretA }),
      ),
    );
    expect(result.filter((s) => s.kind === "name")).toEqual([]);
  });
});

describe("whatSuggestions: order", () => {
  it("deterministic: same input twice, and the transactions' order doesn't matter", () => {
    const rows = [
      tx({ name: "Boulangerie", date: ago(2) }),
      tx({ name: "Pressing", date: ago(2) }),
      tx({ lineId: L.coiffeur, date: ago(2) }),
      tx({ name: "Boulangérie", date: ago(40) }),
    ];
    const once = what("expense", { transactions: rows });
    expect(what("expense", { transactions: rows })).toEqual(once);
    expect(what("expense", { transactions: [...rows].reverse() })).toEqual(
      once,
    );
  });

  it("ties: the most recent first", () => {
    // 0.05 each: Zeta, used 50 days ago, before Alpha, used 100 days ago.
    const result = what("expense", {
      transactions: [
        tx({ name: "Alpha", date: ago(100) }),
        tx({ name: "Zeta", date: ago(50) }),
      ],
    });
    expect(titles(result).slice(0, 2)).toEqual(["Zeta", "Alpha"]);
  });

  it("ties: then plan order for lines", () => {
    const result = what("expense", {
      transactions: [
        tx({ lineId: L.cadeaux, date: ago(3) }),
        tx({ lineId: L.carburant, date: ago(3) }),
      ],
    });
    expect(titles(result).slice(0, 2)).toEqual(["Carburant", "Cadeaux"]);
  });

  it("ties: then alphabetical", () => {
    const result = what("expense", {
      transactions: [
        tx({ name: "Zinc", date: ago(3) }),
        tx({ name: "épicerie", date: ago(3) }),
        tx({ name: "Boucherie", date: ago(3) }),
      ],
    });
    expect(titles(result).slice(0, 3)).toEqual([
      "Boucherie",
      "épicerie",
      "Zinc",
    ]);
  });
});

describe("whatSuggestions: query", () => {
  it("boul matches names and lines by searchKey substring", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Boulangérie", date: ago(3) }),
        tx({ name: "La Boule", date: ago(1) }),
        tx({ name: "Pressing" }),
      ),
      "BOUL",
    );
    expect(titles(result)).toEqual(["La Boule", "Boulangérie"]);
    expect(titles(what("expense", {}, "ourse"))).toEqual(["Courses"]);
  });

  it("keeps the ranking among matches", () => {
    const result = what(
      "expense",
      withRows(
        tx({ name: "Carrefour", date: ago(20) }),
        tx({ name: "Carrefour Market", date: ago(1) }),
      ),
      "carre",
    );
    expect(titles(result)).toEqual(["Carrefour Market", "Carrefour"]);
  });

  it("a query of spaces behaves as empty; the query is trimmed", () => {
    const rows = withRows(tx({ name: "Boulangerie" }));
    expect(what("expense", rows, "  ")).toEqual(what("expense", rows, ""));
    expect(titles(what("expense", rows, "  boul  "))).toEqual(["Boulangerie"]);
  });

  it("no match: nothing", () => {
    expect(what("expense", {}, "xyz")).toEqual([]);
  });
});

describe("linesForNewName (WB-59)", () => {
  const under = (query: string) =>
    linesForNewName({
      mode: "expense",
      month: DEC,
      today: TODAY,
      ctx: { ...ctx, ...withRows(tx({ name: "Boulangerie" })) },
      query,
    });

  it("a name nothing matches keeps the lines, in the order they have with no search", () => {
    const lines = what("expense").filter((s) => s.kind === "line");
    expect(under("Pressing").slice(0, lines.length)).toEqual(lines);
    expect(under("Pressing").length).toBeLessThanOrEqual(WHAT_MAX);
    expect(titles(under("Pressing"))).not.toContain("Électricité");
  });

  it("none while a line or a known name is being looked for, nor without a search", () => {
    for (const query of ["cour", "boul", "Boulangerie", "  "])
      expect(under(query)).toEqual([]);
  });
});

describe("lineLeft", () => {
  const progress = (over: Partial<LineProgress>): LineProgress => ({
    lineId: L.courses,
    month: DEC,
    planned: 0,
    carried: 0,
    spent: 0,
    over: 0,
    week: null,
    ...over,
  });

  it("weekly: this week's left (Courses, 35 € planned, 22 € spent: 13 €)", () => {
    expect(
      lineLeft(
        progress({
          planned: 15500,
          spent: 6430,
          week: {
            start: "2026-12-07" as IsoDate,
            end: "2026-12-13" as IsoDate,
            planned: 3500,
            spent: 2200,
            over: 0,
          },
        }),
      ),
    ).toBe(1300);
  });

  it("monthly: the month's left, negative when over (Sorties, 60 € planned, 80 € spent: −20 €)", () => {
    expect(
      lineLeft(
        progress({ lineId: L.sorties, planned: 6000, spent: 8000, over: 2000 }),
      ),
    ).toBe(-2000);
    expect(lineLeft(progress({ planned: 15500, spent: 6430 }))).toBe(9070);
  });
});
