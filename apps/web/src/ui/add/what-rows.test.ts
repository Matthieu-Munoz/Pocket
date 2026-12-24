// Quick add, Task W2: the rows of _C’était quoi ?_ on the web, from the
// shared suggestions (quick add § Screen 2; add.md § Screen 2), on the
// example world (10 December 2026) plus a few named rows.
import {
  buildMonthInput,
  type Id,
  type IsoDate,
  lineProgress,
  type MonthKey,
  NARROW_NBSP,
  NBSP,
  type Transaction,
  WHAT_MAX,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import type { AddData } from "./add-view";
import { applyWhat, newDraft } from "./draft";
import {
  createRow,
  editRowFor,
  emojiKeyOf,
  fitFirst,
  linesForNewNameFor,
  NONE_TITLE,
  nextActive,
  type WhatRow,
  whatRows,
  whatSuggestionsFor,
} from "./what-rows";

const L = exampleIds.lines;
const A = exampleIds.accounts;
const TODAY = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;

let seq = 0;
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "f")}` as Id,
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

const input = buildMonthInput(exampleWorld, DEC);
const progress = lineProgress(input, TODAY);

/** The world as Add loads it, plus `extra` rows. */
function dataWith(...extra: Transaction[]): AddData {
  return {
    today: TODAY,
    rules: exampleWorld.rules,
    closes: exampleWorld.closes,
    groups: exampleWorld.groups,
    lines: exampleWorld.lines,
    overrides: input.overrides,
    accounts: exampleWorld.accounts,
    pots: input.pots,
    pendingTransfers: input.pendingTransfers,
    defaultAccountId: A.compteCourant,
    tags: exampleWorld.tags,
    transactions: [...input.transactions, ...extra],
    progress,
  };
}

const carrefour = tx({
  name: "Carrefour",
  emoji: "🛒",
  lineId: L.courses,
  accountId: A.carteTitresRestaurant,
  date: "2026-12-09" as IsoDate,
  amount: 0,
});
const boulangerie = tx({
  name: "Boulangerie",
  emoji: "🥐",
  date: "2026-12-08" as IsoDate,
  amount: 420,
});

function rowsOf(
  data: AddData,
  opts: {
    query?: string;
    mode?: "expense" | "income" | "refund";
    emojis?: ReadonlyMap<string, string | null>;
    others?: true;
  } = {},
): WhatRow[] {
  const mode = opts.mode ?? "expense";
  const draft = newDraft(data, mode === "income" ? { type: "income" } : {});
  return whatRows({
    data,
    draft,
    mode,
    query: opts.query ?? "",
    suggestions: whatSuggestionsFor(data, mode, opts.query ?? ""),
    others: opts.others
      ? linesForNewNameFor(data, mode, opts.query ?? "")
      : undefined,
    action: "save",
    emojis: opts.emojis,
  });
}

const byTitle = (rows: WhatRow[], title: string) => {
  const row = rows.find((r) => r.title === title);
  if (!row) throw new Error(`no row ${title}: ${rows.map((r) => r.title)}`);
  return row;
};

describe("whatRows (add.md § Screen 2)", () => {
  it("at most eight suggestions, then Sans nom, hors plan, always last", () => {
    const rows = rowsOf(dataWith(carrefour, boulangerie));
    expect(rows.length).toBeLessThanOrEqual(9);
    expect(rows.at(-1)).toMatchObject({
      key: "none",
      title: NONE_TITLE,
      subtitle: null,
      trailing: null,
      pick: { kind: "none" },
      avatar: { kind: "unplanned", emoji: null },
    });
    expect(NONE_TITLE).toBe("Sans nom, hors plan");
  });

  it("Courses: reste 13 € this week; Sorties over its plan: the tag _20 € de plus_ (round 2, item 7)", () => {
    const rows = rowsOf(dataWith());
    expect(byTitle(rows, "Courses").trailing).toEqual({
      text: `reste 13${NBSP}€`,
      pencil: false,
    });
    expect(byTitle(rows, "Sorties").trailing).toEqual({
      text: `20${NBSP}€ de plus`,
      pencil: false,
      over: true,
    });
    expect(byTitle(rows, "Sorties").spoken).toBe(
      "Sorties, 20 euros de dépassement, enregistrer",
    );
  });

  it("a line with its own icon: its row's avatar shows it (D14.6)", () => {
    const data = dataWith(carrefour);
    const own = {
      ...data,
      lines: data.lines.map((l) =>
        l.id === L.courses ? { ...l, icon: "bakery_dining" } : l,
      ),
    };
    const row = byTitle(rowsOf(own), "Carrefour");
    expect(row.avatar).toMatchObject({ kind: "group", icon: "bakery_dining" });
  });

  it("a remembered name on a line: its line under it, the account that differs, its emoji in the group's colour", () => {
    const rows = rowsOf(dataWith(carrefour));
    const row = byTitle(rows, "Carrefour");
    expect(row).toMatchObject({
      key: "name:carrefour",
      subtitle: "Courses · Carte titres-restaurant",
      trailing: { text: `reste 13${NBSP}€`, pencil: false },
      named: true,
      emoji: "🛒",
      avatar: { kind: "group", emoji: "🛒" },
      pick: {
        kind: "name",
        name: "Carrefour",
        memory: {
          lineId: L.courses,
          emoji: "🛒",
          accountId: A.carteTitresRestaurant,
        },
      },
    });
    expect(row.spoken).toBe(
      "Carrefour, Courses, Carte titres-restaurant, reste 13 euros, enregistrer",
    );
  });

  it("a remembered name with no line: Hors plan, the dashed avatar with its emoji, nothing trailing", () => {
    const row = byTitle(rowsOf(dataWith(boulangerie)), "Boulangerie");
    expect(row).toMatchObject({
      subtitle: "Hors plan",
      trailing: null,
      avatar: { kind: "unplanned", emoji: "🥐" },
      spoken: "Boulangerie, Hors plan, enregistrer",
    });
  });

  it("an emoji picked on Créer « Pressing » stays with Pressing, not the next name typed", () => {
    const picked = new Map([[emojiKeyOf("create", " pressing "), "🧺"]]);
    const pressing = rowsOf(dataWith(), { query: "Pressing", emojis: picked });
    expect(pressing[0]?.pick).toMatchObject({ kind: "create", emoji: "🧺" });
    const pharmacie = rowsOf(dataWith(), {
      query: "Pharmacie",
      emojis: picked,
    });
    expect(pharmacie[0]?.pick).toMatchObject({ kind: "create", emoji: "💊" });
    expect(emojiKeyOf("name:boulangerie", "x")).toBe("name:boulangerie");
  });

  describe("Sans nom, hors plan's emoji (D14.7)", () => {
    const picked = new Map([[emojiKeyOf("none", ""), "🍕"]]);
    it("the row shows it: Hors plan · avec 🍕, in the dashed circle", () => {
      const none = rowsOf(dataWith(), { emojis: picked }).at(-1);
      expect(none).toMatchObject({
        key: "none",
        subtitle: "Hors plan · avec 🍕",
        emoji: "🍕",
        avatar: { kind: "unplanned", emoji: "🍕" },
        pick: { kind: "none", emoji: "🍕" },
      });
      // A refund says so first.
      expect(
        rowsOf(dataWith(), { emojis: picked, mode: "refund" }).at(-1)?.subtitle,
      ).toBe("Remboursement · Hors plan · avec 🍕");
    });
    it("is not remembered: a saved one leaves no name and the next Sans nom has none", () => {
      const saved = tx({ name: "", emoji: "🍕" });
      const rows = rowsOf(dataWith(saved));
      expect(rows.filter((r) => r.emoji === "🍕")).toEqual([]);
      expect(rows.at(-1)).toMatchObject({
        key: "none",
        subtitle: null,
        emoji: null,
      });
    });
  });

  it("a bare line has no name: no emoji button", () => {
    const row = byTitle(rowsOf(dataWith()), "Courses");
    expect(row.named).toBe(false);
    expect(row.pick).toMatchObject({ kind: "line", lineId: L.courses });
    expect(row.avatar).toMatchObject({ kind: "group" });
  });

  it("a query filters, then Créer « Pressing » with its guessed emoji", () => {
    const rows = rowsOf(dataWith(boulangerie), { query: "Pressing" });
    expect(rows.map((r) => r.key)).toEqual(["create", "none"]);
    expect(rows[0]).toMatchObject({
      title: `Créer «${NARROW_NBSP}Pressing${NARROW_NBSP}»`,
      subtitle: "Hors plan",
      named: true,
      emoji: "👔",
      avatar: { kind: "unplanned", emoji: "👔" },
      pick: { kind: "create", name: "Pressing", emoji: "👔", lineId: null },
    });
    const boul = rowsOf(dataWith(boulangerie), { query: "boul" });
    expect(boul[0]?.title).toBe("Boulangerie");
    expect(boul.map((r) => r.key)).toContain("create");
  });

  it("a new name keeps the lines under Créer, each saving that name on it (WB-59)", () => {
    const data = dataWith(boulangerie);
    const rows = rowsOf(data, { query: "Pressing", others: true });
    const keys = rows.map((r) => r.key);
    expect(keys[0]).toBe("create");
    expect(keys.at(-1)).toBe("none");
    expect(keys.length).toBeLessThanOrEqual(WHAT_MAX + 2);
    const said = `«${NARROW_NBSP}Pressing${NARROW_NBSP}»`;
    const courses = byTitle(rows, "Courses");
    expect(courses).toMatchObject({
      key: `on:${L.courses}`,
      subtitle: `${said} · Carte titres-restaurant`,
      trailing: { text: `reste 13${NBSP}€` },
      named: false,
      pick: {
        kind: "create",
        name: "Pressing",
        emoji: "👔",
        lineId: L.courses,
      },
    });
    expect(courses.spoken).toBe(
      `Courses, ${said}, Carte titres-restaurant, reste 13 euros, enregistrer`,
    );
    // The emoji chosen on Créer goes with the name.
    const chosen = rowsOf(data, {
      query: "Pressing",
      others: true,
      emojis: new Map([["create:pressing", "🧺"]]),
    });
    expect(byTitle(chosen, "Courses").pick).toMatchObject({ emoji: "🧺" });
    // A line being looked for: the search filters as before.
    expect(
      rowsOf(data, { query: "cour", others: true }).map((r) => r.key),
    ).toEqual([`line:${L.courses}`, "create", "none"]);
    // A remembered name typed in full makes nothing new.
    expect(
      rowsOf(data, { query: "boulangerie", others: true }).map((r) => r.key),
    ).toEqual(["name:boulangerie", "none"]);
  });

  it("no Créer row for a name already remembered, whatever its spelling", () => {
    const rows = rowsOf(dataWith(boulangerie), { query: " boulangérie " });
    expect(rows.map((r) => r.key)).toEqual(["name:boulangerie", "none"]);
  });

  it("createRow: 60 characters at most, nothing to create from spaces", () => {
    expect(createRow("   ", "save")).toBeNull();
    const long = createRow("a".repeat(70), "save");
    expect(long?.pick).toMatchObject({ name: "a".repeat(60) });
  });

  it("income: income lines and names used on income only", () => {
    const vinted = tx({
      type: "income",
      name: "Vinted",
      emoji: "👕",
      date: "2026-12-05" as IsoDate,
    });
    const rows = rowsOf(dataWith(vinted, boulangerie), { mode: "income" });
    const titles = rows.map((r) => r.title);
    expect(titles).toContain("Vinted");
    expect(titles).not.toContain("Boulangerie");
    expect(titles).not.toContain("Courses");
  });

  it("refund: every row reads Remboursement first (quick add § Types)", () => {
    const rows = rowsOf(dataWith(carrefour, boulangerie), { mode: "refund" });
    expect(byTitle(rows, "Carrefour")).toMatchObject({
      subtitle: "Remboursement · Courses · Carte titres-restaurant",
      spoken:
        "Carrefour, Remboursement, Courses, Carte titres-restaurant, reste 13 euros, enregistrer",
    });
    expect(byTitle(rows, "Boulangerie").subtitle).toBe(
      "Remboursement · Hors plan",
    );
    // A bare line: Remboursement, then the account its line saves on (not the one shown).
    expect(byTitle(rows, "Courses")).toMatchObject({
      subtitle: "Remboursement · Carte titres-restaurant",
      spoken:
        "Courses, Remboursement, Carte titres-restaurant, reste 13 euros, enregistrer",
    });
    expect(rows.at(-1)).toMatchObject({
      key: "none",
      subtitle: "Remboursement",
    });
    const created = rowsOf(dataWith(), { mode: "refund", query: "Pressing" });
    expect(created[0]).toMatchObject({
      key: "create",
      subtitle: "Remboursement · Hors plan",
      spoken: `Créer «${NARROW_NBSP}Pressing${NARROW_NBSP}», Remboursement, Hors plan, enregistrer`,
    });
    // An expense's rows don't say it.
    const expense = rowsOf(dataWith(carrefour));
    expect(expense.some((r) => r.subtitle?.includes("Remboursement"))).toBe(
      false,
    );
  });

  it("edit mode: the original's own choice first, selected, even when not suggested", () => {
    const data = dataWith();
    const original = tx({
      name: "Fleuriste",
      emoji: "💐",
      lineId: L.cadeaux,
      amount: 2500,
    });
    const draft = {
      ...newDraft(data),
      name: "Fleuriste",
      emoji: "💐",
      lineId: L.cadeaux,
    };
    const selected = editRowFor(draft);
    expect(selected).toMatchObject({
      kind: "name",
      name: "Fleuriste",
      memory: { lineId: L.cadeaux, emoji: "💐" },
    });
    const rows = whatRows({
      data: { ...data, transactions: [...data.transactions, original] },
      draft,
      mode: "expense",
      query: "",
      suggestions: whatSuggestionsFor(data, "expense", ""),
      action: "select",
      first: [selected],
    });
    expect(rows[0]).toMatchObject({
      key: "name:fleuriste",
      title: "Fleuriste",
      subtitle: "Cadeaux",
    });
    // Selecting, not saving: no action in the spoken name.
    expect(rows[0]?.spoken).not.toMatch(/enregistrer/);
    // A bare line or nothing: their own rows, first.
    expect(editRowFor({ ...draft, name: "", lineId: L.courses })).toEqual({
      kind: "line",
      lineId: L.courses,
      due: false,
      planned: 0,
    });
    expect(editRowFor({ ...draft, name: "  ", lineId: null })).toEqual({
      kind: "none",
      emoji: "💐",
    });
  });

  it("selecting: a new name given a line with Ligne… shows on its line", () => {
    const data = dataWith();
    const draft = { ...newDraft(data), accountByHand: true };
    const rows = whatRows({
      data,
      draft,
      mode: "expense",
      query: "Pharmacie de garde",
      suggestions: whatSuggestionsFor(data, "expense", "Pharmacie de garde"),
      action: "select",
      first: [
        {
          kind: "create",
          name: "Pharmacie de garde",
          emoji: "💊",
          lineId: L.courses,
        },
      ],
    });
    expect(rows[0]).toMatchObject({
      key: "create",
      subtitle: "Courses",
      avatar: { kind: "group", emoji: "💊" },
    });
    expect(rows.filter((r) => r.key === "create")).toHaveLength(1);
  });

  it("while searching, the draft's own row shows only when it matches", () => {
    const data = dataWith();
    const draft = newDraft(data);
    const own = {
      kind: "line" as const,
      lineId: L.courses,
      due: false,
      planned: 0,
    };
    const keys = (query: string) =>
      whatRows({
        data,
        draft,
        mode: "expense",
        query,
        suggestions: whatSuggestionsFor(data, "expense", query),
        action: "select",
        first: [own],
      }).map((r) => r.key);
    expect(keys("sorties")).not.toContain(`line:${L.courses}`);
    expect(keys("cour")[0]).toBe(`line:${L.courses}`);
  });

  it("an account picked by hand: no row names an account", () => {
    const data = dataWith(carrefour);
    const draft = { ...newDraft(data), accountByHand: true };
    const rows = whatRows({
      data,
      draft,
      mode: "expense",
      query: "",
      suggestions: whatSuggestionsFor(data, "expense", ""),
      action: "save",
    });
    expect(byTitle(rows, "Carrefour").subtitle).toBe("Courses");
    // And the pick keeps the hand-picked account.
    const pick = byTitle(rows, "Carrefour").pick;
    expect(applyWhat(draft, pick, data).accountId).toBe(A.compteCourant);
  });
});

describe("nextActive (add.md § Web layout: arrows move the highlight)", () => {
  it("down and up, no wrapping", () => {
    expect(nextActive("ArrowDown", 0, 5)).toBe(1);
    expect(nextActive("ArrowDown", 4, 5)).toBe(4);
    expect(nextActive("ArrowUp", 0, 5)).toBe(0);
    expect(nextActive("ArrowUp", 3, 5)).toBe(2);
  });

  it("other keys are not the list's", () => {
    expect(nextActive("Enter", 0, 5)).toBeNull();
    expect(nextActive("a", 0, 5)).toBeNull();
    // Left, right, Home and End stay in the field (the caret).
    expect(nextActive("ArrowLeft", 2, 5)).toBeNull();
    expect(nextActive("Home", 2, 5)).toBeNull();
    expect(nextActive("End", 2, 5)).toBeNull();
  });
});

describe("fitFirst: edit mode's own row after a type switch (add.md § Edit mode)", () => {
  const lines = exampleWorld.lines;
  const carrefour = {
    kind: "name",
    name: "Carrefour",
    memory: { lineId: L.courses, emoji: "🛒", accountId: A.compteCourant },
  } as const;

  it("a row whose line fits stays as it is", () => {
    expect(fitFirst(carrefour, "expense", lines)).toEqual(carrefour);
  });

  it("switched to Revenu: a name stays without its spending line (what a save keeps)", () => {
    expect(fitFirst(carrefour, "income", lines)).toEqual({
      ...carrefour,
      memory: { ...carrefour.memory, lineId: null },
    });
  });

  it("a bare line that no longer fits goes; Sans nom always fits", () => {
    const courses = {
      kind: "line",
      lineId: L.courses,
      due: false,
      planned: 0,
    } as const;
    expect(fitFirst(courses, "income", lines)).toBeNull();
    expect(fitFirst({ kind: "none" }, "income", lines)).toEqual({
      kind: "none",
    });
  });
});

describe("whatRows: edit mode's choice now (add.md § Edit mode)", () => {
  const data = dataWith(carrefour, boulangerie);
  const base = {
    data,
    draft: newDraft(data),
    mode: "expense" as const,
    action: "select" as const,
  };
  const cadeaux = {
    kind: "line",
    lineId: L.cadeaux,
    due: false,
    planned: 0,
  } as const;

  it("a pick no row shows (a line from Toutes les lignes) comes under the first rows", () => {
    const rows = whatRows({
      ...base,
      query: "",
      suggestions: [],
      first: [editRowFor({ ...base.draft, name: "Boulangerie", lineId: null })],
      current: cadeaux,
    });
    expect(rows.map((r) => r.key)).toEqual([
      "name:boulangerie",
      `line:${L.cadeaux}`,
      "none",
    ]);
  });

  it("already in the list, it stays in its place; searching, it shows only when it matches", () => {
    const suggestions = whatSuggestionsFor(data, "expense", "");
    const keys = whatRows({ ...base, query: "", suggestions }).map(
      (r) => r.key,
    );
    const carrefourPick = editRowFor({
      ...base.draft,
      name: "Carrefour",
      lineId: L.courses,
    });
    expect(
      whatRows({ ...base, query: "", suggestions, current: carrefourPick }).map(
        (r) => r.key,
      ),
    ).toEqual(keys);
    const searched = whatRows({
      ...base,
      query: "boul",
      suggestions: whatSuggestionsFor(data, "expense", "boul"),
      current: cadeaux,
    });
    expect(searched.map((r) => r.key)).not.toContain(`line:${L.cadeaux}`);
  });
});

it("a purchase with no date: its plan in pencil, then fait", () => {
  const data = dataWith();
  const with_ = (done: boolean, spent: number) => ({
    ...data,
    lines: data.lines.map((l) =>
      l.id === L.sorties ? { ...l, undated: true } : l,
    ),
    progress: data.progress.map((p) =>
      p.lineId === L.sorties
        ? { ...p, planned: 2500, spent, remaining: 0, done }
        : p,
    ),
  });
  const trailing = (of: AddData) =>
    whatRows({
      data: of,
      draft: newDraft(of),
      mode: "expense",
      query: "",
      suggestions: [],
      action: "save",
      first: [{ kind: "line", lineId: L.sorties, due: false, planned: 2500 }],
    })[0]?.trailing;
  expect(trailing(with_(false, 0))).toMatchObject({ pencil: true });
  expect(trailing(with_(true, 2200))).toEqual({ text: "fait", pencil: false });
});
