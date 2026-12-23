// What Add and the operation editor offer on both apps (actions round,
// `ledger-add`): the menus and when an item is there, the tags as they are
// typed, the months an edit can count for, a refund's start, a new line's.
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  addPath,
  addStartDate,
  countsForMonths,
  countsForRange,
  createLineLabel,
  type EditorActionInput,
  editorActions,
  nameSuggestions,
  newLineGroupId,
  newLineOffer,
  newLineStart,
  refundStart,
  tagSuggestions,
  whatRowActions,
} from "./add-choices";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const L = X.lines;
const lineOf = (id: Id) => W.lines.find((l) => l.id === id) as Line;

const tx = (over: Partial<Transaction> = {}): Transaction =>
  ({
    id: "01939a00-0000-7000-8000-000000000001",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    type: "expense",
    amount: 4590,
    date: "2026-12-01",
    countsFor: null,
    accountId: X.accounts.compteCourant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: L.courses,
    description: null,
    name: "Carrefour",
    emoji: "🛒",
    paidFromPotId: null,
    tags: ["Noël"],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...over,
  }) as Transaction;

describe("whatRowActions (LG-14)", () => {
  it("a named row: its line, then its emoji", () => {
    expect(whatRowActions({ named: true, anyLine: true })).toEqual([
      { key: "line", label: "Ligne…" },
      { key: "emoji", label: "Changer l’émoji" },
    ]);
  });
  it("no line to pick: the emoji alone; a bare row: nothing", () => {
    expect(
      whatRowActions({ named: true, anyLine: false }).map((a) => a.key),
    ).toEqual(["emoji"]);
    expect(whatRowActions({ named: false, anyLine: true })).toEqual([]);
  });
});

describe("tagSuggestions (LG-23)", () => {
  const all = ["Travail", "Noël", "Vacances 26", "vacances été", "Maison"];
  it("nothing typed: the first ones not chosen, in their order", () => {
    expect(tagSuggestions(all, ["noël"], "", 3)).toEqual([
      "Travail",
      "Vacances 26",
      "vacances été",
    ]);
  });
  it("typed: over all the tags, case and accents ignored, starts first", () => {
    expect(tagSuggestions(all, [], " VAC", 5)).toEqual([
      "Vacances 26",
      "vacances été",
    ]);
    expect(tagSuggestions(all, [], "noel", 5)).toEqual(["Noël"]);
    expect(tagSuggestions(["Grand été", "Été"], [], "ete", 5)).toEqual([
      "Été",
      "Grand été",
    ]);
  });
  it("reaches a tag past the first ones shown", () => {
    expect(tagSuggestions(all, [], "mai", 2)).toEqual(["Maison"]);
  });
});

describe("countsForMonths (LG-58)", () => {
  const rules = [{ fromMonth: "2026-09" as MonthKey, startDay: 5 }];
  const months = (over: Partial<Parameters<typeof countsForRange>[0]> = {}) =>
    countsForRange({
      rules,
      today: TODAY,
      date: TODAY,
      suggested: DEC,
      stored: null,
      ...over,
    });
  it("every month from the first to the one after this one, oldest first", () => {
    expect(months()).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
  });
  it("holds the stored and the suggested month wherever they are", () => {
    expect(
      months({
        stored: "2026-08" as MonthKey,
        suggested: "2027-02" as MonthKey,
      }),
    ).toEqual([
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
  });
  it("marks a closed month in words", () => {
    expect(
      countsForMonths(months(), ["2026-10" as MonthKey], (m) => m),
    ).toEqual([
      { value: "2026-09", label: "2026-09" },
      { value: "2026-10", label: "2026-10, clôturé" },
      { value: "2026-11", label: "2026-11" },
      { value: "2026-12", label: "2026-12" },
      { value: "2027-01", label: "2027-01" },
    ]);
  });
});

describe("editorActions (LG-57, LG-60)", () => {
  const input = (over: Partial<EditorActionInput> = {}): EditorActionInput => ({
    tx: tx(),
    line: lineOf(L.courses),
    accountOpen: true,
    potLocked: false,
    otherLines: true,
    lineRow: true,
    ...over,
  });
  const keys = (over: Partial<EditorActionInput> = {}) =>
    editorActions(input(over)).map((a) => a.key);

  it("an everyday purchase: the four words, in order", () => {
    expect(editorActions(input())).toEqual([
      { key: "repeat", label: "Refaire aujourd’hui" },
      { key: "split", label: "Séparer une partie" },
      { key: "refund", label: "Rembourser" },
    ]);
  });
  it("outside the plan: its line, which has no row there", () => {
    expect(
      keys({ tx: tx({ lineId: null }), line: null, lineRow: false }),
    ).toEqual(["repeat", "split", "refund", "line"]);
  });
  it("a bill, an opening entry and a purchase whose pot was paid back can only be refunded", () => {
    expect(
      keys({
        tx: tx({ lineId: L.electricite }),
        line: lineOf(L.electricite),
      }),
    ).toEqual(["refund"]);
    expect(keys({ tx: tx({ beforePocket: true }) })).toEqual(["refund"]);
    expect(keys({ potLocked: true })).toEqual(["repeat", "refund"]);
  });
  it("an archived line or account isn't repeated", () => {
    expect(
      keys({ line: { ...lineOf(L.courses), archivedAt: "2026-12-02" } }),
    ).toEqual(["split", "refund"]);
    expect(keys({ accountOpen: false })).toEqual(["split", "refund"]);
  });
  it("one cent, or nowhere else to put a part: no split", () => {
    expect(keys({ tx: tx({ amount: 1 }) })).toEqual(["repeat", "refund"]);
    expect(
      keys({ tx: tx({ lineId: null }), line: null, otherLines: false }),
    ).toEqual(["repeat", "refund"]);
  });
  it("only a purchase is refunded", () => {
    for (const type of ["refund", "income", "transfer", "adjustment"] as const)
      expect(keys({ tx: tx({ type }) })).toEqual([]);
    expect(keys({ tx: tx({ deletedAt: "2026-12-02" }) })).not.toContain(
      "refund",
    );
  });
});

describe("refundStart (LG-57)", () => {
  const start = (over: Partial<Transaction> = {}) => refundStart(tx(over), W);
  it("the purchase's amount, name, emoji, line and account", () => {
    expect(start()).toEqual({
      amount: 4590,
      name: "Carrefour",
      emoji: "🛒",
      lineId: L.courses,
      accountId: X.accounts.compteCourant,
    });
  });
  it("a bill's or an archived line's refund is outside the plan", () => {
    expect(start({ lineId: L.electricite })?.lineId).toBeNull();
    expect(
      refundStart(tx(), {
        ...W,
        lines: W.lines.map((l) =>
          l.id === L.courses ? { ...l, archivedAt: "2026-12-02" } : l,
        ),
      })?.lineId,
    ).toBeNull();
  });
  it("an archived account gives none: Add takes the default", () => {
    expect(
      refundStart(tx(), {
        ...W,
        accounts: W.accounts.map((a) => ({ ...a, archivedAt: "2026-12-02" })),
      })?.accountId,
    ).toBeNull();
  });
  it("an old entry's short description is its name, as in the editor", () => {
    expect(start({ name: null, description: "Fnac" })?.name).toBe("Fnac");
  });
  it("nothing to refund: an income, a deleted purchase, none", () => {
    expect(start({ type: "income" })).toBeNull();
    expect(start({ deletedAt: "2026-12-02" })).toBeNull();
    expect(refundStart(undefined, W)).toBeNull();
    expect(refundStart(null, W)).toBeNull();
  });
});

describe("addPath (AC-45, LG-57)", () => {
  it("one address for both apps", () => {
    expect(addPath()).toBe("/add");
    expect(addPath({ from: "a1" as Id })).toBe("/add?from=a1");
    expect(addPath({ type: "income", from: "a1" as Id })).toBe(
      "/add?type=income&from=a1",
    );
    expect(addPath({ refund: "t1" as Id })).toBe("/add?refund=t1");
    expect(addPath({ line: "l1" as Id })).toBe("/add?line=l1");
    expect(addPath({ pot: "p1" as Id })).toBe("/add?pot=p1");
    expect(addPath({ line: "l1" as Id, date: "2026-11-30" as IsoDate })).toBe(
      "/add?line=l1&date=2026-11-30",
    );
    expect(addPath({ date: null })).toBe("/add");
  });
  it("opens on a past day only (LG-42, LG-45)", () => {
    const today = "2026-12-10" as IsoDate;
    expect(addStartDate("2026-11-30", today)).toBe("2026-11-30");
    for (const day of [
      "2026-12-10",
      "2026-12-11",
      "2026-02-30",
      "hier",
      "",
      undefined,
    ])
      expect(addStartDate(day, today)).toBeNull();
  });
});

describe("a new line from the line sheet (LG-17, LG-60)", () => {
  const groups = W.groups;
  it("words", () => {
    expect(createLineLabel("")).toBe("Nouvelle ligne…");
    expect(createLineLabel("  Pressing ")).toBe(
      "Créer la ligne «\u202fPressing\u202f»",
    );
  });
  it("offered with a query no line is named after, or with none; never for a transfer", () => {
    const offer = (query: string, mode: "expense" | "transfer" = "expense") =>
      newLineOffer({ mode, query, lines: W.lines, groups });
    expect(offer("Pressing")).toBe(true);
    expect(offer("cour")).toBe(true);
    expect(offer(" COURSES ")).toBe(false);
    expect(offer("")).toBe(true);
    expect(offer("", "transfer")).toBe(false);
    expect(
      newLineOffer({
        mode: "expense",
        query: "",
        lines: W.lines,
        groups: groups.map((g) => ({ ...g, archivedAt: "2026-12-02" })),
      }),
    ).toBe(false);
  });
  it("starts in a group that holds lines of its kind", () => {
    const of = (id: string | null) => W.lines.filter((l) => l.groupId === id);
    const income = newLineGroupId("income", groups, W.lines);
    expect(of(income).some((l) => l.kind === "income")).toBe(true);
    const spending = newLineGroupId("spending", groups, W.lines);
    expect(of(spending).some((l) => l.kind === "spending")).toBe(true);
    expect(newLineGroupId("spending", groups, [])).toBe(
      [...groups].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.id,
    );
  });
  it("an expense's and a refund's line is everyday spending, an income's is dated its day", () => {
    const start = (mode: "expense" | "refund" | "income") =>
      newLineStart({
        mode,
        name: " Pressing ",
        date: "2026-12-07" as IsoDate,
        month: DEC,
        groups,
        lines: W.lines,
      });
    expect(start("expense")).toMatchObject({
      name: "Pressing",
      kind: "spending",
      startMonth: DEC,
      dueDay: null,
    });
    expect(start("refund").kind).toBe("spending");
    expect(start("income")).toMatchObject({ kind: "income", dueDay: 7 });
  });
});

describe("nameSuggestions (LG-61)", () => {
  const ctx = {
    ...buildMonthInput(W, DEC),
    transactions: [
      tx(),
      tx({ id: "b" as Id, name: "Carottes bio", emoji: null }),
      tx({ id: "c" as Id, name: "Vinted", type: "income" }),
    ],
  };
  const names = (typed: string, mode: "expense" | "income" = "expense") =>
    nameSuggestions({ mode, typed, today: TODAY, month: DEC, ctx }).map(
      (s) => s.name,
    );
  it("known names holding what is typed, never the lines, not the name itself", () => {
    expect(names("car")).toEqual(
      expect.arrayContaining(["Carrefour", "Carottes bio"]),
    );
    expect(names("carrefour")).toEqual(["Carrefour"]);
    expect(names("Carrefour")).toEqual([]);
    expect(names("cours")).toEqual([]);
    expect(names("vin")).toEqual([]);
    expect(names("vin", "income")).toEqual(["Vinted"]);
  });
  it("nothing typed: nothing", () => {
    expect(names("  ")).toEqual([]);
  });
  it("brings its emoji", () => {
    expect(
      nameSuggestions({
        mode: "expense",
        typed: "carr",
        today: TODAY,
        month: DEC,
        ctx,
      }),
    ).toEqual([{ name: "Carrefour", emoji: "🛒" }]);
  });
});
