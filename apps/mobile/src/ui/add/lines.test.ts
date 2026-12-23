import type {
  IsoDate,
  LikelyLine,
  MonthKey,
  PlanContext,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  accountOptions,
  chipSpoken,
  endValue,
  likelyChips,
  pickerSections,
  readEndValue,
  tagsChipLabel,
  transferEnds,
  withTypedTag,
} from "./lines";

const ctx: PlanContext = {
  ...W,
  pots: W.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
};
const TODAY = "2026-12-10" as IsoDate;
const MONTH = "2026-12" as MonthKey;
const names = (chips: LikelyLine[]) => chips.map((c) => c.line.name);

describe("likelyChips (pocket-components § Line picker)", () => {
  it("expense: the due bill first with its planned amount, five at most", () => {
    const chips = likelyChips({
      type: "expense",
      refund: false,
      month: MONTH,
      today: TODAY,
      ctx,
    });
    expect(chips.length).toBe(5);
    expect(chips[0]).toMatchObject({ due: true, planned: 6800 });
    expect(chips[0]?.line.name).toBe("Électricité");
  });

  it("refund: spending lines only", () => {
    const chips = likelyChips({
      type: "expense",
      refund: true,
      month: MONTH,
      today: TODAY,
      ctx,
    });
    expect(chips.every((c) => c.line.kind === "spending")).toBe(true);
  });

  it("income: income lines", () => {
    const chips = likelyChips({
      type: "income",
      refund: false,
      month: MONTH,
      today: TODAY,
      ctx,
    });
    expect(chips.every((c) => c.line.kind === "income")).toBe(true);
  });

  it("transfer: none without a pot, the pot's open savings line with one", () => {
    expect(
      likelyChips({
        type: "transfer",
        refund: false,
        month: MONTH,
        today: TODAY,
        ctx,
      }),
    ).toEqual([]);
    const chips = likelyChips({
      type: "transfer",
      refund: false,
      month: MONTH,
      today: TODAY,
      ctx,
      toPotId: X.pots.provision,
    });
    expect(names(chips)).toEqual(["Provision assurance auto"]);
    // Voyage was settled on the 5th.
    expect(
      likelyChips({
        type: "transfer",
        refund: false,
        month: MONTH,
        today: TODAY,
        ctx,
        toPotId: X.pots.voyage,
      }),
    ).toEqual([]);
  });
});

describe("chipSpoken (add.md § Accessibility)", () => {
  const chips = likelyChips({
    type: "expense",
    refund: false,
    month: MONTH,
    today: TODAY,
    ctx,
  });
  it("says state and plan", () => {
    const elec = chips[0];
    const courses = chips.find((c) => c.line.name === "Courses");
    if (!elec || !courses) throw new Error("fixture");
    expect(chipSpoken(elec, false)).toBe(
      "Électricité, à valider aujourd’hui, 68 euros prévus",
    );
    expect(chipSpoken(courses, true)).toBe("Courses, sélectionnée");
    expect(chipSpoken(courses, false)).toBe("Courses");
  });
});

describe("pickerSections (the Toutes les lignes sheet)", () => {
  it("lines by group in plan order, the mode's lines only", () => {
    const sections = pickerSections({
      type: "expense",
      refund: false,
      month: MONTH,
      today: TODAY,
      ctx,
      query: "",
    });
    const groups = sections.map((s) => s.group.name);
    expect(groups[0]).toBe("Logement");
    const all = sections.flatMap((s) => s.rows.map((r) => r.line.kind));
    expect(all.every((k) => k === "spending" || k === "bill")).toBe(true);
    expect(
      sections
        .flatMap((s) => s.rows)
        .some((r) => r.line.name === "Électricité"),
    ).toBe(true);
  });

  it("search ignores case and accents, across groups", () => {
    const sections = pickerSections({
      type: "expense",
      refund: false,
      month: MONTH,
      today: TODAY,
      ctx,
      query: "electri",
    });
    expect(sections.flatMap((s) => s.rows.map((r) => r.line.name))).toEqual([
      "Électricité",
    ]);
    expect(
      pickerSections({
        type: "expense",
        refund: false,
        month: MONTH,
        today: TODAY,
        ctx,
        query: "pharmacie",
      }),
    ).toEqual([]);
  });
});

describe("accounts and transfer ends", () => {
  it("Compte offers open accounts, no loans", () => {
    const options = accountOptions(W.accounts);
    expect(options.map((a) => a.name)).not.toContain("Prêt auto");
    expect(options.map((a) => a.name)).toContain("Compte courant");
  });

  it("an operation's own archived account and pot stay offered", () => {
    const archivedAt = "2026-11-01T00:00:00.000Z";
    const accounts = W.accounts.map((a) =>
      a.name === "Livret A" ? { ...a, archivedAt } : a,
    );
    const livret = accounts.find((a) => a.name === "Livret A");
    const pots = W.pots.map((p) =>
      p.name === "Voyage" ? { ...p, archivedAt } : p,
    );
    const voyage = pots.find((p) => p.name === "Voyage");
    if (!livret || !voyage) throw new Error("fixture");
    const names = (keep: (typeof livret.id | null)[]) =>
      accountOptions(accounts, keep).map((a) => a.name);
    expect(names([])).not.toContain("Livret A");
    expect(names([livret.id, null])).toContain("Livret A");
    const ends = (keep: (typeof livret.id)[]) =>
      transferEnds(accounts, pots, keep).map((e) => e.label);
    expect(ends([])).not.toContain("Voyage");
    expect(ends([livret.id])).not.toContain("Voyage");
    expect(ends([livret.id, voyage.id])).toContain("Voyage");
  });

  it("De / Vers list accounts with their pots under them", () => {
    const ends = transferEnds(W.accounts, W.pots);
    const labels = ends.map((e) => e.label);
    const livret = labels.indexOf("Livret A");
    expect(livret).toBeGreaterThanOrEqual(0);
    expect(labels.slice(livret + 1, livret + 4)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    const voyage = ends.find((e) => e.label === "Voyage");
    expect(voyage && readEndValue(voyage.value)).toEqual({
      accountId: X.accounts.livretA,
      potId: X.pots.voyage,
    });
    expect(readEndValue(endValue(X.accounts.compteCourant, null))).toEqual({
      accountId: X.accounts.compteCourant,
      potId: null,
    });
  });
});

describe("tagsChipLabel", () => {
  it("the first tag and a count", () => {
    expect(tagsChipLabel([])).toBeNull();
    expect(tagsChipLabel(["Anniv."])).toBe("Anniv.");
    expect(tagsChipLabel(["Anniv.", "Léa"])).toBe("Anniv. +1");
  });
});

describe("withTypedTag (a tag typed but not submitted)", () => {
  it("is added when the sheet closes, trimmed, once", () => {
    expect(withTypedTag(["Anniv"], "  Vacances ")).toEqual([
      "Anniv",
      "Vacances",
    ]);
    expect(withTypedTag(["Anniv"], "anniv")).toEqual(["Anniv"]);
    expect(withTypedTag(["Anniv"], "   ")).toEqual(["Anniv"]);
  });
});
