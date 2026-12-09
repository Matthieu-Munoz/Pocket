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
  fitChipCount,
  fitVisibleChips,
  likelyChips,
  pickerSections,
  readEndValue,
  tagsChipLabel,
  transferEnds,
  visibleChips,
  withPicked,
  withSelected,
  withTypedTag,
} from "./lines";

const ctx: PlanContext = {
  ...W,
  pots: W.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
};
const TODAY = "2026-12-10" as IsoDate;
const MONTH = "2026-12" as MonthKey;
const L = X.lines;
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

describe("withPicked", () => {
  const chips = likelyChips({
    type: "expense",
    refund: false,
    month: MONTH,
    today: TODAY,
    ctx,
  });
  it("a line from the sheet takes the fifth chip's place", () => {
    const cadeaux = W.lines.find((l) => l.id === L.cadeaux);
    if (!cadeaux) throw new Error("fixture");
    const picked = { line: cadeaux, due: false, planned: 15000 };
    const shown = names(chips);
    if (shown.includes("Cadeaux")) return;
    const out = withPicked(chips, picked);
    expect(out.length).toBe(5);
    expect(out[4]?.line.name).toBe("Cadeaux");
    expect(names(out).slice(0, 4)).toEqual(shown.slice(0, 4));
  });

  it("a line already shown stays where it is", () => {
    const first = chips[0];
    if (!first) throw new Error("fixture");
    expect(withPicked(chips, first)).toBe(chips);
  });

  it("with fewer than five, it is added at the end", () => {
    const two = chips.slice(0, 2);
    const third = chips[3];
    if (!third) throw new Error("fixture");
    expect(names(withPicked(two, third))).toEqual([
      ...names(two),
      third.line.name,
    ]);
  });
});

describe("withSelected (a chosen line is always a visible chip)", () => {
  const input = {
    type: "expense" as const,
    refund: false,
    month: MONTH,
    today: TODAY,
    ctx,
  };
  const chips = likelyChips(input);

  it("an edit on a paid bill: the bill takes the fifth chip's place", () => {
    // Loyer was paid on the 5th: bills are offered only while due.
    expect(names(chips)).not.toContain("Loyer");
    const out = withSelected(chips, L.loyer, input);
    expect(out.length).toBe(5);
    expect(out[4]).toMatchObject({ due: false, planned: 78000 });
    expect(out[4]?.line.name).toBe("Loyer");
    expect(names(out).slice(0, 4)).toEqual(names(chips).slice(0, 4));
  });

  it("a line past the fifth by use is shown too", () => {
    const all = pickerSections({ ...input, query: "" }).flatMap((s) => s.rows);
    const hidden = all.find((r) => !chips.some((c) => c.line.id === r.line.id));
    if (!hidden) throw new Error("fixture");
    const out = withSelected(chips, hidden.line.id, input);
    expect(out[4]?.line.id).toBe(hidden.line.id);
  });

  it("a transfer edit: the savings line it settled is shown", () => {
    const transfer = { ...input, type: "transfer" as const };
    const none = likelyChips({ ...transfer, toPotId: X.pots.voyage });
    expect(none).toEqual([]);
    const out = withSelected(none, L.voyage, {
      ...transfer,
      toPotId: X.pots.voyage,
    });
    expect(names(out)).toEqual(["Voyage"]);
  });

  it("no line, or one already shown: the chips as they are", () => {
    expect(withSelected(chips, null, input)).toBe(chips);
    const first = chips[0];
    if (!first) throw new Error("fixture");
    expect(withSelected(chips, first.line.id, input)).toBe(chips);
  });
});

describe("visibleChips (the selected chip never drops)", () => {
  const chips = likelyChips({
    type: "expense",
    refund: false,
    month: MONTH,
    today: TODAY,
    ctx,
  });
  it("the first `count`, the selected one in the last place when it would drop", () => {
    const last = chips[4];
    if (!last) throw new Error("fixture");
    expect(names(visibleChips(chips, 3, null))).toEqual(
      names(chips.slice(0, 3)),
    );
    expect(names(visibleChips(chips, 3, last.line.id))).toEqual([
      ...names(chips.slice(0, 2)),
      last.line.name,
    ]);
    expect(names(visibleChips(chips, 3, chips[1]?.line.id ?? null))).toEqual(
      names(chips.slice(0, 3)),
    );
  });
  it("room for none: the selected one still shows", () => {
    const last = chips[4];
    if (!last) throw new Error("fixture");
    expect(names(visibleChips(chips, 0, last.line.id))).toEqual([
      last.line.name,
    ]);
  });
});

describe("fitChipCount (two rows, Autre… always stays)", () => {
  it("drops chips from the end until two rows hold them and Autre…", () => {
    // 328dp row, 8dp gaps: [120][150] | [100][90 Autre] → three fit.
    expect(
      fitChipCount({
        widths: [120, 150, 100, 130, 90],
        otherWidth: 90,
        rowWidth: 328,
        gap: 8,
      }),
    ).toBe(3);
    expect(
      fitChipCount({
        widths: [60, 60, 60, 60, 60],
        otherWidth: 60,
        rowWidth: 328,
        gap: 8,
      }),
    ).toBe(5);
    expect(
      fitChipCount({ widths: [], otherWidth: 60, rowWidth: 328, gap: 8 }),
    ).toBe(0);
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

describe("fitVisibleChips (the selected chip, swapped in, is measured too)", () => {
  const chips = likelyChips({
    type: "expense",
    refund: false,
    month: MONTH,
    today: TODAY,
    ctx,
  });
  const last = chips[4];
  if (!last) throw new Error("fixture");
  // Four 100dp chips, then the selected one at 300dp; Autre… 90dp, 328dp row.
  const widthOf = (id: string) => (id === last.line.id ? 300 : 100);
  const shownFor = (selectedId: string | null) =>
    fitVisibleChips({
      chips,
      selectedId: selectedId as never,
      widthOf: widthOf as never,
      unplannedWidth: null,
      otherWidth: 90,
      rowWidth: 328,
      gap: 8,
    });

  it("nothing selected: as many as fit, from the start", () => {
    // [100][100][100] | [100][Autre 90]: four fit.
    expect(names(shownFor(null))).toEqual(names(chips.slice(0, 4)));
  });

  it("the wide selected chip swapped into the last slot drops more chips", () => {
    // [100][100][100] | [300] then Autre… would need a third row.
    expect(names(shownFor(last.line.id))).toEqual([last.line.name]);
  });

  it("counts Hors plan first in edit mode", () => {
    const shown = fitVisibleChips({
      chips,
      selectedId: null,
      widthOf: () => 100,
      unplannedWidth: 100,
      otherWidth: 90,
      rowWidth: 328,
      gap: 8,
    });
    // [Hors plan][100][100] | [100][100][Autre…]: four line chips, not five.
    expect(shown.length).toBe(4);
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
