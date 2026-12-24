// Quick add, Task M2: screen 2's rows (add.md § Screen 2), the snackbar
// after a save from them, and the emoji sheet's recents. On the example
// world, today Thursday 10 December 2026: Courses weekly 35 €, 22 € spent
// this week (reste 13 €); Sorties 80 € spent on 60 € (20 € de plus).
import {
  buildMonthInput,
  formatMoney,
  type Id,
  type IsoDate,
  type LineProgress,
  lineProgress,
  type MonthKey,
  NBSP,
  type Transaction,
  type WhatSuggestion,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import { ADD_COPY } from "./copy";
import {
  applyWhat,
  type Draft,
  type DraftContext,
  newDraft,
  setAccount,
} from "./draft";
import {
  choiceKey,
  emojiKeyOf,
  leftAfterSave,
  noneRow,
  onceAtATime,
  pinnedOf,
  type RowsOptions,
  savedMessage,
  screenRows,
  type WhatRow,
  whatRows,
  withEmoji,
} from "./what-rows";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const L = X.lines;
const A = X.accounts;
const input = buildMonthInput(W, DEC);
const progress = new Map<Id, LineProgress>(
  lineProgress(input, TODAY).map((p) => [p.lineId, p]),
);
const line = (id: Id) => {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error("fixture");
  return found;
};
const groupOf = (id: Id) => {
  const found = W.groups.find((g) => g.id === line(id).groupId);
  if (!found) throw new Error("fixture");
  return found;
};

// The options row shows the draft's account; a row says where its tap
// saves (`applyWhat`, the call the screen makes) when that differs.
const ctx: DraftContext = {
  lines: W.lines,
  accounts: W.accounts,
  pots: W.pots,
  rules: W.rules,
  defaultAccountId: A.compteCourant,
};
const fresh = newDraft({ today: TODAY, ctx });
const optsFor = (draft: Draft): RowsOptions => ({
  lines: W.lines,
  accounts: W.accounts,
  accountId: draft.accountId,
  savesOn: (pick) => applyWhat(draft, pick, ctx).accountId,
  refund: false,
  editing: false,
});
const opts = optsFor(fresh);

const courses: WhatSuggestion = {
  kind: "line",
  line: line(L.courses),
  due: false,
  planned: 3500,
};
const sorties: WhatSuggestion = {
  kind: "line",
  line: line(L.sorties),
  due: false,
  planned: 6000,
};
const carrefour = (accountId: Id | null): WhatSuggestion => ({
  kind: "name",
  key: "carrefour",
  name: "Carrefour",
  memory: { lineId: L.courses, emoji: "🛒", accountId },
  lastUsed: "2026-12-08" as IsoDate,
});
const boulangerie: WhatSuggestion = {
  kind: "name",
  key: "boulangerie",
  name: "Boulangerie",
  memory: { lineId: null, emoji: "🥐", accountId: null },
  lastUsed: "2026-12-09" as IsoDate,
};

describe("whatRows (add.md § Screen 2)", () => {
  it("a line: its group avatar, no subtitle, what's left this week", () => {
    // Sorties saves on Compte courant, the account the options row shows.
    const [plain] = whatRows([sorties], progress, W.groups, opts);
    expect(plain?.subtitle).toBeNull();
    // Courses brings its own account: the row says so (quick add § Screen 2,
    // nothing is set silently).
    const [row] = whatRows([courses], progress, W.groups, opts);
    expect(row).toMatchObject({
      key: `line:${L.courses}`,
      title: "Courses",
      subtitle: "Carte titres-restaurant",
      trailing: { text: `reste 13${NBSP}€`, over: false },
      avatar: { kind: "group", group: groupOf(L.courses) },
      named: false,
      pick: { kind: "line", lineId: L.courses, due: false, planned: 3500 },
    });
    expect(row?.spoken).toBe(
      "Courses, Carte titres-restaurant, reste 13 euros, enregistrer",
    );
  });

  it("a line with its own icon: drawn on its group's colour (D14.6)", () => {
    const own = {
      ...opts,
      lines: opts.lines.map((l) =>
        l.id === L.courses ? { ...l, icon: "local_cafe" } : l,
      ),
    };
    const [row] = whatRows([courses], progress, W.groups, own);
    expect(row?.avatar).toMatchObject({
      kind: "group",
      group: { icon: "local_cafe", color: groupOf(L.courses).color },
    });
  });

  it("a line over its plan: the tag _20 € de plus_ (round 2, item 7), spoken as before", () => {
    const [row] = whatRows([sorties], progress, W.groups, opts);
    expect(row?.trailing).toEqual({ text: `20${NBSP}€ de plus`, over: true });
    expect(row?.spoken).toBe("Sorties, 20 euros de dépassement, enregistrer");
  });

  it("a remembered name on a line: its emoji in the group's avatar, the line under it", () => {
    const [row] = whatRows(
      [carrefour(A.compteCourant)],
      progress,
      W.groups,
      opts,
    );
    expect(row).toMatchObject({
      key: "name:carrefour",
      title: "Carrefour",
      subtitle: "Courses",
      trailing: { text: `reste 13${NBSP}€`, over: false },
      avatar: { kind: "group", group: groupOf(L.courses), emoji: "🛒" },
      named: true,
    });
    expect(row?.spoken).toBe("Carrefour, Courses, reste 13 euros, enregistrer");
  });

  it("its account says so when it differs from the default", () => {
    const [row] = whatRows(
      [carrefour(A.carteTitresRestaurant)],
      progress,
      W.groups,
      opts,
    );
    expect(row?.subtitle).toBe("Courses · Carte titres-restaurant");
    // An account picked by hand wins: nothing to say.
    const byHand = optsFor(setAccount(fresh, A.compteCourant));
    const [named, bare] = whatRows(
      [carrefour(A.carteTitresRestaurant), courses],
      progress,
      W.groups,
      byHand,
    );
    expect(named?.subtitle).toBe("Courses");
    expect(bare?.subtitle).toBeNull();
  });

  it("a remembered name with no remembered account follows its line's: the row says so", () => {
    const [row] = whatRows([carrefour(null)], progress, W.groups, opts);
    expect(row?.subtitle).toBe("Courses · Carte titres-restaurant");
    expect(row?.spoken).toBe(
      "Carrefour, Courses, Carte titres-restaurant, reste 13 euros, enregistrer",
    );
  });

  it("every row names the account its tap saves on whenever it isn't the options row's", () => {
    const rows = screenRows({
      suggestions: [
        carrefour(null),
        carrefour(A.compteCourant),
        courses,
        sorties,
        boulangerie,
      ],
      query: "Pressing",
      progress,
      groups: W.groups,
      opts,
    });
    for (const row of rows) {
      const saved = applyWhat(fresh, row.pick, ctx).accountId;
      const name = W.accounts.find((a) => a.id === saved)?.name ?? "";
      const says = (row.subtitle ?? "").split(" · ").includes(name);
      expect(says, row.key).toBe(saved !== fresh.accountId);
    }
  });

  it("a remembered name with no line: the dashed avatar with its emoji, Hors plan, no trailing", () => {
    const [row] = whatRows([boulangerie], progress, W.groups, opts);
    expect(row).toMatchObject({
      title: "Boulangerie",
      subtitle: "Hors plan",
      trailing: null,
      avatar: { kind: "unplanned", emoji: "🥐" },
      pick: {
        kind: "name",
        name: "Boulangerie",
        memory: { lineId: null, emoji: "🥐", accountId: null },
      },
    });
  });

  it("a due line: its planned amount in pencil", () => {
    const salaire: WhatSuggestion = {
      kind: "line",
      line: line(L.salaire),
      due: true,
      planned: 240000,
    };
    const [row] = whatRows([salaire], progress, W.groups, opts);
    expect(row?.trailing).toEqual({
      text: formatMoney(240000),
      over: false,
      planned: true,
    });
    expect(row?.spoken).toBe("Salaire, 2400 euros prévus, enregistrer");
  });

  it("a refund: the rows read Remboursement · Courses", () => {
    const rows = whatRows([carrefour(null), courses], progress, W.groups, {
      ...opts,
      refund: true,
    });
    expect(rows.map((r) => r.subtitle)).toEqual([
      "Remboursement · Courses · Carte titres-restaurant",
      "Remboursement · Carte titres-restaurant",
    ]);
  });
});

describe("withEmoji (long-press, Changer l’émoji)", () => {
  it("an unnamed expense keeps the manual choice and can clear it", () => {
    const picked = withEmoji(noneRow(opts), "🧺");
    expect(picked.avatar).toEqual({ kind: "unplanned", emoji: "🧺" });
    expect(picked.pick).toEqual({ kind: "none", emoji: "🧺" });
    expect(withEmoji(picked, null).pick).toEqual({ kind: "none", emoji: null });
  });
  it("_Sans nom_ says its emoji under the title, and drops it when cleared (D14.7)", () => {
    expect(noneRow(opts).subtitle).toBeNull();
    const picked = withEmoji(noneRow(opts), "🍕");
    expect(picked.subtitle).toBe("Hors plan · avec 🍕");
    expect(picked.spoken).toBe(
      "Sans nom, hors plan, Hors plan, avec 🍕, enregistrer",
    );
    const cleared = withEmoji(picked, null);
    expect(cleared.subtitle).toBeNull();
    expect(cleared.spoken).toBe("Sans nom, hors plan, enregistrer");
    // A mark for this one expense: no name, no memory.
    expect(picked.pick).toEqual({ kind: "none", emoji: "🍕" });
  });
  it("_Sans nom_'s emoji keeps rowOf's order: Remboursement, then avec 🍕, then the account", () => {
    // Saved on another account than the options row shows.
    const other = W.accounts.find((a) => a.id !== opts.accountId);
    if (!other) throw new Error("fixture");
    const refund = { ...opts, refund: true, savesOn: () => other.id };
    const bare = noneRow(refund);
    expect(bare.subtitle).toBe(`Remboursement · ${other.name}`);
    const picked = withEmoji(bare, "🍕");
    const parts = picked.subtitle?.split(" · ") ?? [];
    expect(parts.slice(0, 3)).toEqual([
      "Remboursement",
      "Hors plan",
      "avec 🍕",
    ]);
    expect(parts.slice(3)).toEqual(bare.subtitle?.split(" · ").slice(1));
    expect(withEmoji(picked, null).subtitle).toBe(bare.subtitle);
  });
  it("a named row shows and saves the emoji picked; a bare line row is left alone", () => {
    const [named, bare] = whatRows(
      [carrefour(null), courses],
      progress,
      W.groups,
      opts,
    );
    if (!named || !bare) throw new Error("rows");
    const changed = withEmoji(named, "🧺");
    expect(changed.avatar).toEqual({
      kind: "group",
      group: groupOf(L.courses),
      emoji: "🧺",
    });
    expect(changed.pick).toEqual({
      kind: "name",
      name: "Carrefour",
      memory: { lineId: L.courses, emoji: "🧺", accountId: null },
    });
    expect(withEmoji(bare, "🧺")).toBe(bare);
    const [create] = screenRows({
      suggestions: [],
      query: "Pressing",
      progress,
      groups: W.groups,
      opts,
    });
    if (!create) throw new Error("rows");
    expect(withEmoji(create, null)).toMatchObject({
      avatar: { kind: "unplanned", emoji: null },
      pick: { kind: "create", name: "Pressing", emoji: null },
    });
  });
});

describe("emojiKeyOf: an emoji picked before saving, by row", () => {
  it("Créer keeps it for the name typed (Pressing), not the next one", () => {
    expect(emojiKeyOf("create", " Pressing ")).toBe(
      emojiKeyOf("create", "pressing"),
    );
    expect(emojiKeyOf("create", "Pressing")).not.toBe(
      emojiKeyOf("create", "Pharmacie"),
    );
    expect(emojiKeyOf("name:boulangerie", "x")).toBe("name:boulangerie");
  });
});

describe("pinnedOf: edit mode's own row after a type switch (add.md § Edit mode)", () => {
  const carrefour = {
    type: "expense",
    name: "Carrefour",
    emoji: "🛒",
    lineId: L.courses,
    accountId: A.compteCourant,
  } as const;

  it("the original as it was while its line fits the type", () => {
    expect(
      pinnedOf(carrefour, { type: "expense", refund: false }, W.lines),
    ).toEqual({
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: A.compteCourant,
    });
  });

  it("switched to Revenu: the name stays, its spending line goes (what a save keeps)", () => {
    expect(
      pinnedOf(carrefour, { type: "income", refund: false }, W.lines),
    ).toEqual({
      name: "Carrefour",
      emoji: "🛒",
      lineId: null,
      accountId: A.compteCourant,
    });
  });

  it("a bare line that no longer fits: no pinned row", () => {
    const bare = { ...carrefour, name: null, emoji: null };
    expect(
      pinnedOf(bare, { type: "income", refund: false }, W.lines),
    ).toBeUndefined();
    const bill = { ...bare, lineId: L.electricite };
    expect(
      pinnedOf(bill, { type: "expense", refund: true }, W.lines),
    ).toBeUndefined();
    expect(
      pinnedOf(bill, { type: "expense", refund: false }, W.lines)?.lineId,
    ).toBe(L.electricite);
  });

  it("no original, a transfer, or switched to Virement: none", () => {
    expect(
      pinnedOf(null, { type: "expense", refund: false }, W.lines),
    ).toBeUndefined();
    expect(
      pinnedOf(
        { ...carrefour, type: "transfer" },
        { type: "transfer", refund: false },
        W.lines,
      ),
    ).toBeUndefined();
    expect(
      pinnedOf(carrefour, { type: "transfer", refund: false }, W.lines),
    ).toBeUndefined();
  });
});

describe("screenRows: the list (add.md § Screen 2, § Edit mode)", () => {
  const two = [boulangerie, courses];

  it("the suggestions, then Sans nom, hors plan", () => {
    const rows = screenRows({
      suggestions: two,
      query: "",
      progress,
      groups: W.groups,
      opts,
    });
    expect(rows.map((r) => r.title)).toEqual([
      "Boulangerie",
      "Courses",
      "Sans nom, hors plan",
    ]);
    expect(rows.at(-1)).toMatchObject({
      key: "none",
      subtitle: null,
      avatar: { kind: "unplanned", emoji: null },
      pick: { kind: "none" },
      named: false,
    });
  });

  it("Créer shows the name a save keeps: at most 60 characters", () => {
    const long = `Pressing ${"x".repeat(70)}`;
    const rows = screenRows({
      suggestions: [],
      query: long,
      progress,
      groups: W.groups,
      opts,
    });
    const create = rows.find((r) => r.key === "create");
    expect(create?.pick).toMatchObject({ name: long.slice(0, 60) });
    expect(create?.title).toContain(long.slice(0, 60));
    expect(create?.title).not.toContain(long.slice(0, 61));
  });

  it("a search adds Créer « Pressing » with 👔, before Sans nom", () => {
    const rows = screenRows({
      suggestions: [],
      query: "  Pressing ",
      progress,
      groups: W.groups,
      opts,
    });
    expect(rows.map((r) => r.title)).toEqual([
      "Créer « Pressing »",
      "Sans nom, hors plan",
    ]);
    expect(rows[0]).toMatchObject({
      key: "create",
      subtitle: "Hors plan",
      avatar: { kind: "unplanned", emoji: "👔" },
      named: true,
      pick: { kind: "create", name: "Pressing", emoji: "👔", lineId: null },
    });
  });

  it("a new name keeps the lines under Créer, each saving that name on it (WB-59)", () => {
    const base = { query: "Pressing", progress, groups: W.groups, opts };
    const others = [line(L.courses), line(L.sorties)];
    const rows = screenRows({ ...base, suggestions: [], others });
    expect(rows.map((r) => r.key)).toEqual([
      "create",
      `on:${L.courses}`,
      `on:${L.sorties}`,
      "none",
    ]);
    const said = ADD_COPY.create("Pressing").replace("Créer ", "");
    expect(rows[1]).toMatchObject({
      title: "Courses",
      subtitle: `${said} · Carte titres-restaurant`,
      trailing: { over: false },
      named: false,
      pick: {
        kind: "create",
        name: "Pressing",
        emoji: "👔",
        lineId: L.courses,
      },
    });
    expect(rows[1]?.spoken).toMatch(
      new RegExp(
        `^Courses, ${said}, Carte titres-restaurant, reste .*, enregistrer$`,
      ),
    );
    // Créer's own emoji goes with the name; the line keeps its avatar.
    const picked = withEmoji(rows[1] as WhatRow, "🧺");
    expect(picked.pick).toMatchObject({ emoji: "🧺", lineId: L.courses });
    expect(picked.avatar).toEqual(rows[1]?.avatar);
    // A remembered name typed in full makes nothing new.
    expect(
      screenRows({
        ...base,
        query: "boulangerie",
        suggestions: [boulangerie],
        others,
      }).map((r) => r.key),
    ).toEqual(["name:boulangerie", "none"]);
  });

  it("edit mode: put on a line, the new name shows it, selected, and that line isn't repeated", () => {
    const now = {
      name: "Pressing",
      emoji: "👔",
      lineId: L.courses,
      accountId: null,
    };
    const rows = screenRows({
      suggestions: [],
      others: [line(L.courses), line(L.sorties)],
      query: "Pressing",
      progress,
      groups: W.groups,
      opts: { ...opts, editing: true },
      current: now,
      selectedKey: choiceKey(now),
    });
    expect(rows.map((r) => [r.key, r.selected])).toEqual([
      ["create", true],
      [`on:${L.sorties}`, false],
      ["none", false],
    ]);
    expect(rows[0]).toMatchObject({
      subtitle: "Courses · Carte titres-restaurant",
      pick: { lineId: L.courses },
    });
  });

  it("no Créer for a name already remembered, whatever its case or accents", () => {
    const rows = screenRows({
      suggestions: [boulangerie],
      query: "boulangérie",
      progress,
      groups: W.groups,
      opts,
    });
    expect(rows.map((r) => r.key)).toEqual(["name:boulangerie", "none"]);
  });

  it("edit mode: the original's choice first, selected, not repeated; rows speak sélectionnée", () => {
    const editing = { ...opts, editing: true };
    const rows = screenRows({
      suggestions: two,
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      pinned: {
        name: "Boulangerie",
        emoji: "🥐",
        lineId: null,
        accountId: A.compteCourant,
      },
      selectedKey: "name:boulangerie",
    });
    expect(rows.map((r) => r.key)).toEqual([
      "name:boulangerie",
      `line:${L.courses}`,
      "none",
    ]);
    expect(rows[0]?.selected).toBe(true);
    expect(rows[0]?.spoken).toBe("Boulangerie, Hors plan, sélectionnée");
    expect(rows[1]?.selected).toBe(false);
    expect(rows[1]?.spoken).toBe(
      "Courses, Carte titres-restaurant, reste 13 euros",
    );
  });

  it("edit mode: a line picked in Toutes les lignes shows, selected, under the original", () => {
    const editing = { ...opts, editing: true };
    const rows = screenRows({
      suggestions: two,
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      pinned: {
        name: "Boulangerie",
        emoji: "🥐",
        lineId: null,
        accountId: A.compteCourant,
      },
      current: {
        name: "",
        emoji: null,
        lineId: L.cadeaux,
        accountId: A.compteCourant,
      },
      selectedKey: `line:${L.cadeaux}`,
    });
    expect(rows.map((r) => r.key)).toEqual([
      "name:boulangerie",
      `line:${L.cadeaux}`,
      `line:${L.courses}`,
      "none",
    ]);
    expect(rows.filter((r) => r.selected).map((r) => r.key)).toEqual([
      `line:${L.cadeaux}`,
    ]);
    const among = screenRows({
      suggestions: two,
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      current: {
        name: "",
        emoji: null,
        lineId: L.courses,
        accountId: A.compteCourant,
      },
      selectedKey: `line:${L.courses}`,
    });
    expect(among.map((r) => r.key)).toEqual([
      "name:boulangerie",
      `line:${L.courses}`,
      "none",
    ]);
    const searched = screenRows({
      suggestions: [boulangerie],
      query: "boul",
      progress,
      groups: W.groups,
      opts: editing,
      current: {
        name: "",
        emoji: null,
        lineId: L.cadeaux,
        accountId: A.compteCourant,
      },
      selectedKey: `line:${L.cadeaux}`,
    });
    expect(searched.map((r) => r.key)).not.toContain(`line:${L.cadeaux}`);
  });

  it("edit mode: a line not among the suggestions, or none, still shows first", () => {
    const editing = { ...opts, editing: true };
    const lined = screenRows({
      suggestions: [boulangerie],
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      pinned: {
        name: "",
        emoji: null,
        lineId: L.sorties,
        accountId: A.compteCourant,
      },
      selectedKey: `line:${L.sorties}`,
    });
    expect(lined[0]).toMatchObject({
      key: `line:${L.sorties}`,
      selected: true,
    });
    const bare = screenRows({
      suggestions: [boulangerie],
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      pinned: {
        name: "",
        emoji: null,
        lineId: null,
        accountId: A.compteCourant,
      },
      selectedKey: "none",
    });
    expect(bare.map((r) => r.key)).toEqual(["none", "name:boulangerie"]);
    expect(bare[0]?.selected).toBe(true);
  });

  it("edit mode: a tap selects in place; the pinned original stays first", () => {
    // The draft now on Courses and its account: that row has nothing to add.
    const onCourses = applyWhat(
      fresh,
      { kind: "line", lineId: L.courses, due: false, planned: 3500 },
      ctx,
    );
    const editing = { ...optsFor(onCourses), editing: true };
    const rows = screenRows({
      suggestions: two,
      query: "",
      progress,
      groups: W.groups,
      opts: editing,
      pinned: {
        name: "Boulangerie",
        emoji: "🥐",
        lineId: null,
        accountId: A.compteCourant,
      },
      selectedKey: choiceKey({
        name: "",
        emoji: null,
        lineId: L.courses,
        accountId: A.carteTitresRestaurant,
      }),
    });
    expect(rows.map((r) => [r.key, r.selected])).toEqual([
      ["name:boulangerie", false],
      [`line:${L.courses}`, true],
      ["none", false],
    ]);
    expect(rows[1]?.spoken).toBe("Courses, reste 13 euros, sélectionnée");
  });

  it("noneRow speaks its action", () => {
    expect(noneRow(opts).spoken).toBe("Sans nom, hors plan, enregistrer");
  });
});

describe("the snackbar after a save from screen 2 (add.md § Entry points)", () => {
  const tx = (over: Partial<Transaction>): Transaction =>
    ({
      id: "01939a00-0000-7000-8000-00000000abcd" as Id,
      type: "expense",
      amount: 420,
      date: TODAY,
      countsFor: DEC,
      accountId: A.carteTitresRestaurant,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: L.courses,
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
      createdAt: "2026-12-10T18:00:00.000Z",
      updatedAt: "2026-12-10T18:00:00.000Z",
      ...over,
    }) as Transaction;

  it("4,20 € on Courses: Courses : reste 8,80 €", () => {
    const saved = tx({});
    const left = leftAfterSave(input, saved, TODAY);
    expect(left).toBe(880);
    expect(
      savedMessage({ tx: saved, lineName: "Courses", left: left ?? null }),
    ).toBe(`Courses${NBSP}: reste 8,80${NBSP}€`);
  });

  it("over its plan: Courses : 2,40 € de dépassement", () => {
    const saved = tx({ amount: 1540 });
    const left = leftAfterSave(input, saved, TODAY);
    expect(left).toBe(-240);
    expect(savedMessage({ tx: saved, lineName: "Courses", left })).toBe(
      `Courses${NBSP}: 2,40${NBSP}€ de dépassement`,
    );
  });

  it("paid from a pot: only what the pot doesn't cover comes off the line", () => {
    const saved = tx({ amount: 1540, paidFromPotId: X.pots.voyage });
    expect(leftAfterSave(input, saved, TODAY, 1000)).toBe(760);
  });

  it("real money shows its cents (D12): Électricité validée : 68,00 €, reste 13,00 €", () => {
    const bill = tx({ amount: 6800, lineId: L.electricite });
    expect(
      savedMessage({
        tx: bill,
        lineName: "Électricité",
        left: null,
        due: true,
      }),
    ).toBe(`Électricité validée${NBSP}: 68,00${NBSP}€`);
    expect(savedMessage({ tx: tx({}), lineName: "Courses", left: 1300 })).toBe(
      `Courses${NBSP}: reste 13,00${NBSP}€`,
    );
  });

  it("a name with no line: Boulangerie enregistrée; on income, enregistré", () => {
    const bread = tx({ lineId: null, name: "Boulangerie" });
    expect(leftAfterSave(input, bread, TODAY)).toBeNull();
    expect(savedMessage({ tx: bread, lineName: null, left: null })).toBe(
      "Boulangerie enregistrée",
    );
    const vinted = tx({ type: "income", lineId: null, name: "Vinted" });
    expect(savedMessage({ tx: vinted, lineName: null, left: null })).toBe(
      "Vinted enregistré",
    );
  });

  it("neither: Dépense enregistrée, Remboursement enregistré", () => {
    const bare = tx({ lineId: null });
    expect(savedMessage({ tx: bare, lineName: null, left: null })).toBe(
      "Dépense enregistrée",
    );
    expect(
      savedMessage({
        tx: { ...bare, type: "refund" },
        lineName: null,
        left: null,
      }),
    ).toBe("Remboursement enregistré");
  });

  it("a line due today, picked: Électricité validée : 71,20 € (add.md § States)", () => {
    const bill = tx({ amount: 7120, lineId: L.electricite });
    expect(
      savedMessage({
        tx: bill,
        lineName: "Électricité",
        left: null,
        due: true,
      }),
    ).toBe(`Électricité validée${NBSP}: 71,20${NBSP}€`);
    // Not due: the usual message.
    expect(
      savedMessage({ tx: bill, lineName: "Électricité", left: null }),
    ).toBe("Dépense enregistrée");
  });

  it("an edit replaces its original in the figures (same id)", () => {
    const original = tx({});
    const withIt = {
      ...input,
      transactions: [...input.transactions, original],
    };
    expect(leftAfterSave(withIt, { ...original, amount: 520 }, TODAY)).toBe(
      780,
    );
  });
});

describe("onceAtATime (Review focus 3: a tap that lands twice)", () => {
  it("a double tap on a row, or a row and the keyboard's action key: one save", async () => {
    let release = () => {};
    const save = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          release = () => resolve(true);
        }),
    );
    const tap = onceAtATime(save);
    const first = tap();
    const second = tap();
    expect(save).toHaveBeenCalledOnce();
    release();
    await first;
    await second;
    // One that worked keeps the gate shut: Add is closing.
    await tap();
    expect(save).toHaveBeenCalledOnce();
    // A save that didn't happen (refused, failed) lets the next tap try.
    const failing = vi.fn(async () => false);
    const retry = onceAtATime(failing);
    await retry();
    await retry();
    expect(failing).toHaveBeenCalledTimes(2);
  });
});

describe("a purchase with no date", () => {
  const one = (over: Partial<LineProgress>) =>
    new Map([
      [
        L.sorties,
        {
          lineId: L.sorties,
          month: DEC,
          planned: 2500,
          spent: 0,
          over: 0,
          carriedIn: 0,
          done: false,
          ...over,
        } as LineProgress,
      ],
    ]);
  const row = (over: Partial<LineProgress>) =>
    whatRows(
      [
        {
          kind: "line",
          line: line(L.sorties),
          due: false,
          planned: 2500,
        } as WhatSuggestion,
      ],
      one(over),
      W.groups,
      optsFor(fresh),
    )[0]?.trailing;

  it("its plan until it is made, then _fait_, never what is left", () => {
    expect(row({})).toMatchObject({ planned: true });
    expect(row({ done: true, spent: 2200 })).toEqual({
      text: "fait",
      over: false,
    });
    expect(row({ done: true, spent: 3000 })?.over).toBe(true);
  });

  it("saved: no _reste_, but what it cost too much", () => {
    const undated = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.coiffeur ? { ...l, undated: true } : l,
      ),
    };
    const bought = (amount: number) =>
      ({
        ...W.transactions.find((t) => t.lineId === L.sorties),
        id: "0193a5b2-7c00-7000-8000-00000000cc09",
        lineId: L.coiffeur,
        amount,
        paidFromPotId: null,
        type: "expense",
      }) as Transaction;
    expect(leftAfterSave(undated, bought(2200), TODAY)).toBeNull();
    expect(leftAfterSave(undated, bought(3000), TODAY)).toBe(-500);
  });
});

it("the snackbar of a purchase with no date says it is done", () => {
  const tx = { type: "expense" as const, name: null, amount: 2200 };
  const say = (left: number | null) =>
    savedMessage({ tx, lineName: "Barbier", left, made: true }).replace(
      /[\u00a0\u202f]/g,
      " ",
    );
  expect(say(null)).toBe("Barbier : c’est fait, 22 €");
  expect(say(-500)).toBe("Barbier : 5,00 € de dépassement");
});
