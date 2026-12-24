import {
  buildMonthInput,
  type IsoDate,
  type Line,
  type LineProgress,
  lineProgress,
  type MonthKey,
  NBSP,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  type AddData,
  addTitle,
  leaveBy,
  leftAfterSave,
  likelyByMode,
  linesFound,
  parseSide,
  pickerGroups,
  plannedByLine,
  prefillFor,
  savedMessage,
  savingsLineFor,
  sideOptions,
} from "./add-view";
import { newDraft, selectLine, setAmountText } from "./draft";

const L = exampleIds.lines;
const data: AddData = {
  today: "2026-12-10" as IsoDate,
  rules: exampleWorld.rules,
  closes: exampleWorld.closes,
  groups: exampleWorld.groups,
  lines: exampleWorld.lines,
  overrides: [],
  accounts: exampleWorld.accounts,
  pots: exampleWorld.pots.map((p) => ({ ...p, balance: 0, owedBack: 0 })),
  pendingTransfers: exampleWorld.pendingTransfers,
  defaultAccountId: exampleIds.accounts.compteCourant,
  tags: exampleWorld.tags,
  transactions: exampleWorld.transactions,
  progress: lineProgress(
    buildMonthInput(exampleWorld, "2026-12" as MonthKey),
    "2026-12-10" as IsoDate,
  ),
};
const ctx = {
  today: data.today,
  rules: data.rules,
  lines: data.lines,
  accounts: data.accounts,
  pots: data.pots,
  defaultAccountId: data.defaultAccountId,
};
const line = (id: string) =>
  exampleWorld.lines.find((l) => l.id === id) as Line;

describe("titles and confirmations (09-content)", () => {
  it("names the operation", () => {
    const d = newDraft(ctx);
    expect(addTitle(d, false)).toBe("Nouvelle dépense");
    expect(addTitle({ ...d, refund: true }, false)).toBe(
      "Nouveau remboursement",
    );
    expect(addTitle({ ...d, type: "income" }, false)).toBe("Nouveau revenu");
    expect(addTitle({ ...d, type: "transfer" }, false)).toBe(
      "Nouveau virement",
    );
    expect(addTitle({ ...d, refund: true }, true)).toBe("Modifier la dépense");
    expect(addTitle({ ...d, type: "income" }, true)).toBe("Modifier le revenu");
    expect(addTitle({ ...d, type: "transfer" }, true)).toBe(
      "Modifier le virement",
    );
  });

  it("says what was saved: the type when nothing more is known", () => {
    const d = newDraft(ctx);
    expect(savedMessage(d)).toBe("Dépense enregistrée");
    expect(savedMessage({ ...d, refund: true })).toBe(
      "Remboursement enregistré",
    );
    expect(savedMessage({ ...d, type: "income" })).toBe("Revenu enregistré");
    expect(savedMessage({ ...d, type: "transfer" })).toBe(
      "Virement enregistré",
    );
  });

  it("a line due today, picked: Électricité validée : 71,20 € (add.md § States)", () => {
    const d = newDraft(ctx);
    const elec = line(L.electricite);
    expect(
      savedMessage(d, { line: elec, left: null, due: true, amount: 7120 }),
    ).toBe(`Électricité validée${NBSP}: 71,20${NBSP}€`);
    expect(savedMessage(d, { line: elec, left: null })).toBe(
      "Dépense enregistrée",
    );
  });

  it("says where it went (quick add § Screen 2): a line's rest, over its plan, a name", () => {
    const d = newDraft(ctx);
    const courses = line(L.courses);
    expect(savedMessage(d, { line: courses, left: 880 })).toBe(
      `Courses${NBSP}: reste 8,80${NBSP}€`,
    );
    expect(savedMessage(d, { line: line(L.sorties), left: -240 })).toBe(
      `Sorties${NBSP}: 2,40${NBSP}€ de dépassement`,
    );
    // A name on no line: _Boulangerie enregistrée_; an income agrees.
    expect(savedMessage({ ...d, name: " Boulangerie " })).toBe(
      "Boulangerie enregistrée",
    );
    expect(savedMessage({ ...d, type: "income", name: "Vinted" })).toBe(
      "Vinted enregistré",
    );
    // A name on a line with a rest: the line says where it went.
    expect(
      savedMessage({ ...d, name: "Carrefour" }, { line: courses, left: 880 }),
    ).toBe(`Courses${NBSP}: reste 8,80${NBSP}€`);
    // A line with no rest (a bill): the name, else the type.
    expect(
      savedMessage(
        { ...d, name: "EDF" },
        { line: line(L.electricite), left: null },
      ),
    ).toBe("EDF enregistrée");
    expect(savedMessage(d, { line: line(L.electricite), left: null })).toBe(
      "Dépense enregistrée",
    );
    // Transfers keep theirs.
    expect(savedMessage({ ...d, type: "transfer", name: "x" })).toBe(
      "Virement enregistré",
    );
  });
});

describe("leftAfterSave (the snackbar's figure)", () => {
  const courses = data.progress.find(
    (p) => p.lineId === L.courses,
  ) as LineProgress;
  const sorties = data.progress.find(
    (p) => p.lineId === L.sorties,
  ) as LineProgress;
  const DEC = "2026-12" as MonthKey;
  const saved = {
    type: "expense" as const,
    amount: 420,
    date: "2026-12-10" as IsoDate,
    countsFor: DEC,
  };

  it("4,20 € on Courses today: this week's 13 € become 8,80 €", () => {
    expect(leftAfterSave(courses, saved)).toBe(880);
  });

  it("a refund gives back; what a pot covers doesn't count", () => {
    expect(leftAfterSave(courses, { ...saved, type: "refund" })).toBe(1720);
    expect(leftAfterSave(courses, saved, 400)).toBe(1280);
  });

  it("a monthly line counts the month: Sorties, 2,40 € more over", () => {
    expect(leftAfterSave(sorties, { ...saved, amount: 240 })).toBe(-2240);
  });

  it("outside the week shown, the figure doesn't move", () => {
    expect(
      leftAfterSave(courses, { ...saved, date: "2026-12-01" as IsoDate }),
    ).toBe(1300);
  });

  it("counting for another month: no figure, the snackbar says what was saved", () => {
    expect(
      leftAfterSave(courses, { ...saved, countsFor: "2027-01" as MonthKey }),
    ).toBeNull();
  });
});

describe("prefill (pocket-components § Amount entry)", () => {
  const likely = likelyByMode(data);
  const planned = plannedByLine(data);

  it("a due line with no amount waits in pencil; typing replaces it", () => {
    const d = selectLine(newDraft(ctx), L.electricite, ctx);
    expect(prefillFor(d, likely.expense, planned)).toBe(6800);
    expect(
      prefillFor(setAmountText(d, "7"), likely.expense, planned),
    ).toBeNull();
  });

  it("a spending line has no prefill", () => {
    const d = selectLine(newDraft(ctx), L.courses, ctx);
    expect(prefillFor(d, likely.expense, planned)).toBeNull();
  });
});

describe("transfer to a pot (add.md § Virement mode)", () => {
  it("offers the provision's savings line, not the settled ones", () => {
    expect(savingsLineFor(data, exampleIds.pots.provision)?.line.id).toBe(
      L.provision,
    );
    expect(savingsLineFor(data, exampleIds.pots.voyage)).toBeNull();
  });

  it("lists pots under their account", () => {
    const options = sideOptions(exampleWorld.accounts, exampleWorld.pots);
    const i = options.findIndex(
      (o) => o.value === `account:${exampleIds.accounts.livretA}`,
    );
    expect(options[i + 1]?.value).toBe(`pot:${exampleIds.pots.voyage}`);
    expect(parseSide(options[i + 1]?.value ?? "")).toEqual({
      pot: exampleIds.pots.voyage,
    });
  });
});

describe("the picker (_Toutes les lignes_)", () => {
  it("groups the mode's lines in plan order and searches without accents", () => {
    const all = pickerGroups(data, "expense", "");
    expect(all.length).toBeGreaterThan(3);
    const found = pickerGroups(data, "expense", "electricite");
    expect(found.flatMap((g) => g.lines.map((l) => l.name))).toEqual([
      "Électricité",
    ]);
    expect(pickerGroups(data, "income", "")).toHaveLength(1);
  });

  it("reads each line's own month: its moved end, its day paid early", () => {
    // The current account goes from the budget's day to the 2nd in janvier:
    // the 3rd of January is janvier's payment, not décembre's.
    const onAccount = (startDay: number | null) => ({
      accounts: exampleWorld.accounts.map((a) =>
        a.id === exampleIds.accounts.compteCourant
          ? {
              ...a,
              monthStart: [{ fromMonth: "2027-01" as MonthKey, startDay }],
            }
          : a,
      ),
      lines: [
        {
          ...line(L.loyer),
          defaultAccountId: exampleIds.accounts.compteCourant,
          dueDay: 3,
          endMonth: "2026-12" as MonthKey,
        },
      ],
    });
    const offered = (today: string, startDay: number | null) =>
      pickerGroups(
        { ...data, ...onAccount(startDay), today: today as IsoDate },
        "expense",
        "",
      ).length;
    expect(offered("2026-12-30", 2)).toBe(1);
    expect(offered("2027-01-03", 2)).toBe(1);
    expect(offered("2027-02-03", 2)).toBe(0);
    // On the budget's month, it ends with décembre.
    expect(offered("2027-01-03", null)).toBe(1);
    expect(offered("2027-01-05", null)).toBe(0);
  });
});

describe("leaveBy (add.md § Routes)", () => {
  const origin = "https://pocket.test";
  it("a dialog goes back to the page underneath", () => {
    expect(
      leaveBy({ container: "dialog", referrer: "", origin, canGoBack: true }),
    ).toBe("back");
  });
  it("a page opened from the app goes back", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: `${origin}/activity`,
        origin,
        canGoBack: true,
      }),
    ).toBe("back");
  });
  it("a new tab (nothing to go back to) replaces, even from the app", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: `${origin}/activity`,
        origin,
        canGoBack: false,
      }),
    ).toBe("replace");
    expect(
      leaveBy({ container: "dialog", referrer: "", origin, canGoBack: false }),
    ).toBe("replace");
  });
  it("a page from elsewhere replaces", () => {
    expect(
      leaveBy({
        container: "page",
        referrer: "https://example.org/",
        origin,
        canGoBack: true,
      }),
    ).toBe("replace");
  });
});

describe("the picker's live count (WT11, RC15)", () => {
  it("says 0 ligne, 1 ligne, 2 lignes", () => {
    expect(linesFound(0)).toBe("0 ligne");
    expect(linesFound(1)).toBe("1 ligne");
    expect(linesFound(2)).toBe("2 lignes");
  });
});

describe("a purchase with no date", () => {
  const made = (count: number, paid: readonly string[] = []) => {
    const lines = [
      ...exampleWorld.lines,
      ...Array.from({ length: count }, (_, i) => ({
        ...line(L.courses),
        id: `0193a5b2-7c00-7000-8000-00000000dd0${i}` as Line["id"],
        name: `Barbier ${i}`,
        amount: 2500,
        frequency: "once" as const,
        anchorMonth: "2026-12" as MonthKey,
        startMonth: "2026-12" as MonthKey,
        rollover: false,
        undated: true,
        sortOrder: 90 + i,
      })),
    ] as Line[];
    const transactions = [
      ...exampleWorld.transactions,
      ...paid.map((lineId, i) => ({
        ...(exampleWorld.transactions.find(
          (t) => t.lineId === L.courses && t.date >= "2026-12-05",
        ) as (typeof exampleWorld.transactions)[number]),
        id: `0193a5b2-7c00-7000-8000-00000000ee0${i}`,
        lineId,
        amount: 2200,
      })),
    ] as AddData["transactions"];
    const world = { ...exampleWorld, lines, transactions };
    return {
      ...data,
      lines,
      transactions,
      progress: lineProgress(
        buildMonthInput(world, "2026-12" as MonthKey),
        data.today,
      ),
    };
  };
  const idOf = (i: number) =>
    `0193a5b2-7c00-7000-8000-00000000dd0${i}` as Line["id"];
  const prefilled = (from: AddData, i: number) =>
    prefillFor(
      selectLine(newDraft({ ...ctx, lines: from.lines }), idOf(i), {
        ...ctx,
        lines: from.lines,
      }),
      likelyByMode(from).expense,
      plannedByLine(from),
    );

  it("its planned amount waits in pencil, the third one's too", () => {
    const from = made(3);
    expect([0, 1, 2].map((i) => prefilled(from, i))).toEqual([
      2500, 2500, 2500,
    ]);
    // Two at most go first, so the daily lines stay in sight.
    expect(
      likelyByMode(from).expense.filter((l) => l.due && l.undone),
    ).toHaveLength(2);
  });

  it("made, it has no prefill", () => {
    expect(prefilled(made(1, [idOf(0)]), 0)).toBeNull();
  });

  it("the snackbar says it is done, or what went over", () => {
    const from = made(1);
    const barbier = from.lines.find((l) => l.id === idOf(0)) as Line;
    const progress = from.progress.find(
      (p) => p.lineId === barbier.id,
    ) as LineProgress;
    const saved = {
      type: "expense" as const,
      date: data.today,
      countsFor: "2026-12" as MonthKey,
    };
    const say = (amount: number) =>
      savedMessage(
        { type: "expense", refund: false },
        {
          line: barbier,
          left: leftAfterSave(progress, { ...saved, amount }),
          due: true,
          amount,
        },
      ).replace(/[\u00a0\u202f]/g, " ");
    expect(say(2200)).toBe("Barbier 0 : c’est fait, 22 €");
    expect(say(3000)).toBe("Barbier 0 : 5,00 € de dépassement");
  });
});
