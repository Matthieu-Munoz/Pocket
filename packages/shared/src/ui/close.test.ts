// The wording of a month close and of the months ahead, once for both apps
// (Phase 5, lane close-shared, Task S1). Values from the plan's seed figures
// (example world, Thursday 10 December 2026), month-close.md, ahead.md,
// home.md § Banners and 09-content § Month close.
import { describe, expect, it } from "vitest";
import type { Milestone, YearGridColumn } from "../api/ahead";
import {
  type MonthClose,
  type MonthSnapshot,
  monthCloseSchema,
} from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { closePreview, closeSnapshot } from "../engine/close";
import { tx } from "../engine/close.testkit";
import { automaticToLog } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  alreadySentText,
  CLOSE_COPY,
  closedOnText,
  closeEquation,
  closeFirstText,
  closeLineOverTag,
  closeMenuLabel,
  closeSnackbar,
  dueBodyText,
  ignoredCloseTransferText,
  lateChangeNote,
  leftoverExplanation,
  leftoverTitle,
  milestoneText,
  monthToClose,
  partialCoverText,
  potAfterMoveText,
  reopenFirstText,
  rolloverCarryText,
  skippedRows,
  snapshotPlanned,
  yearColumnLabel,
} from "./close";

const NB = " "; // no-break space: before : and €
const NNB = " "; // narrow no-break space: before ? and in thousands
const M = (m: string) => m as MonthKey;
const id = (n: string) =>
  `00000000-0000-4000-8000-${n.padStart(12, "0")}` as Id;

const novembre = W.closes.find((c) => c.month === "2026-11") as MonthClose;
const lines = W.lines.map((l) => ({ id: l.id, name: l.name }));
const pots = W.pots.map((p) => ({ id: p.id, name: p.name }));

function withLines(
  snapshot: MonthSnapshot,
  carries: [Id, number][],
): MonthSnapshot {
  return {
    ...snapshot,
    rolloverCarried: carries.reduce((s, [, c]) => s + c, 0),
    lines: snapshot.lines
      .map((l) => ({ ...l, rolloverCarry: 0 }))
      .map((l) => {
        const c = carries.find(([lineId]) => lineId === l.lineId);
        return c ? { ...l, rolloverCarry: c[1] } : l;
      }),
  };
}

describe("leftoverExplanation", () => {
  it("names the one line that carried (novembre)", () => {
    expect(leftoverExplanation(novembre.snapshot, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, moins 30${NB}€ reportés sur Cadeaux.`,
    );
  });

  it("has no carry part when nothing carried", () => {
    const snap = withLines(novembre.snapshot, []);
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre.`,
    );
  });

  it("counts the lines when several carried", () => {
    const snap = withLines(novembre.snapshot, [
      [X.lines.cadeaux, 3000],
      [X.lines.courses, 2000],
    ]);
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, moins 50${NB}€ reportés sur 2 lignes.`,
    );
  });

  it("names the next month when a totals-only snapshot carried", () => {
    const snap = { ...novembre.snapshot, lines: [] };
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, moins 30${NB}€ reportés sur décembre.`,
    );
  });

  it("adds an overspent carry back, unsigned (no double negative)", () => {
    const snap = withLines(novembre.snapshot, [[X.lines.cadeaux, -1250]]);
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, plus 12,50${NB}€ en moins sur Cadeaux.`,
    );
  });

  it("keeps an overspent carry visible beside an unspent one", () => {
    const snap = withLines(novembre.snapshot, [
      [X.lines.cadeaux, 3000],
      [X.lines.courses, -1000],
    ]);
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, moins 30${NB}€ reportés sur Cadeaux, plus 10${NB}€ en moins sur Courses.`,
    );
  });

  it("counts several overspent lines", () => {
    const snap = withLines(novembre.snapshot, [
      [X.lines.cadeaux, -1000],
      [X.lines.courses, -500],
    ]);
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, plus 15${NB}€ en moins sur 2 lignes.`,
    );
  });

  it("names the next month for a totals-only overspent carry", () => {
    const snap = { ...novembre.snapshot, rolloverCarried: -1250, lines: [] };
    expect(leftoverExplanation(snap, lines)).toBe(
      `156,40${NB}€ restaient le 4 décembre, plus 12,50${NB}€ en moins sur décembre.`,
    );
  });
});

describe("rolloverCarryText", () => {
  it("says where an unspent rollover goes", () => {
    expect(rolloverCarryText(3000, M("2026-11"))).toBe(
      `30${NB}€ reportés sur décembre`,
    );
  });
  it("says an overspent rollover is taken from the next month", () => {
    expect(rolloverCarryText(-1250, M("2026-12"))).toBe(
      `12,50${NB}€ en moins sur janvier`,
    );
  });
  it("says nothing for no carry", () => {
    expect(rolloverCarryText(0, M("2026-11"))).toBeNull();
  });
});

describe("leftoverTitle", () => {
  it("asks what to do with a positive leftover", () => {
    expect(leftoverTitle(12640)).toBe(`Que faire des 126,40${NB}€${NNB}?`);
  });
  it("asks how to cover a negative one", () => {
    expect(leftoverTitle(-15000)).toBe(`Comment couvrir ces 150${NB}€${NNB}?`);
  });
  it("says there is nothing to carry at zero", () => {
    expect(leftoverTitle(0)).toBe("Rien à reporter.");
  });
});

describe("closeSnackbar", () => {
  it("names the transfer to make", () => {
    expect(closeSnackbar(M("2026-11"), 12640)).toBe(
      `Novembre clôturé. Virement à faire${NB}: 126,40${NB}€.`,
    );
  });
  it("is the month alone without a transfer", () => {
    expect(closeSnackbar(M("2026-07"), null)).toBe("Juillet clôturé");
    expect(closeSnackbar(M("2026-07"), 0)).toBe("Juillet clôturé");
  });
  it("shows a transfer from a pot unsigned", () => {
    expect(closeSnackbar(M("2026-11"), -15000)).toBe(
      `Novembre clôturé. Virement à faire${NB}: 150,00${NB}€.`,
    );
  });
});

describe("lateChangeNote", () => {
  it("shows the signed net change", () => {
    expect(lateChangeNote(-1200)).toBe(`Modifié après clôture${NB}: −12${NB}€`);
    expect(lateChangeNote(850)).toBe(`Modifié après clôture${NB}: +8,50${NB}€`);
  });
  it("shows nothing without a change", () => {
    expect(lateChangeNote(0)).toBeNull();
    expect(lateChangeNote(null)).toBeNull();
  });
});

describe("closedOnText", () => {
  // `closedMonthStatus` is gone (wave 5d): nothing used it, and it worded a
  // reclose's cover wrong; Home's status is `home.ts`'s, each app's close
  // summary its own.
  it("has no closed-month status of its own any more", async () => {
    const close = await import("./close");
    expect("closedMonthStatus" in close).toBe(false);
  });
  it("dates the close in Paris time", () => {
    expect(closedOnText(novembre)).toBe("Clôturé le 5 déc.");
    // 23:30 UTC on 30 November is 1 December in Paris.
    expect(
      closedOnText({ ...novembre, closedAt: "2026-11-30T23:30:00.000Z" }),
    ).toBe("Clôturé le 1er déc.");
  });
});

describe("milestoneText", () => {
  const names = {
    pots,
    accounts: W.accounts.map((a) => ({ id: a.id, name: a.name })),
    lines: lines.map((l) =>
      l.id === X.lines.assuranceAuto ? { ...l, planned: 35000 } : l,
    ),
  };
  const base: Milestone = {
    month: M("2027-07"),
    kind: "potTarget",
    potId: null,
    accountId: null,
    lineId: null,
    amount: null,
  };

  it("potTarget: the pot and its target", () => {
    expect(
      milestoneText(
        { ...base, kind: "potTarget", potId: X.pots.voyage, amount: 300000 },
        names,
      ),
    ).toBe(`Voyage atteint 3${NNB}000${NB}€`);
  });
  it("loanEnd: the loan's name", () => {
    expect(
      milestoneText(
        { ...base, kind: "loanEnd", accountId: X.accounts.pretEtudiant },
        names,
      ),
    ).toBe("Prêt étudiant terminé");
  });
  it("loanEnd: an instalment line's name", () => {
    expect(
      milestoneText(
        { ...base, kind: "loanEnd", lineId: X.lines.cadeaux },
        names,
      ),
    ).toBe("Cadeaux terminé");
  });
  it("potPaysBill: the bill paid by the provision", () => {
    expect(
      milestoneText(
        { ...base, kind: "potPaysBill", lineId: X.lines.assuranceAuto },
        names,
      ),
    ).toBe("Assurance auto payée par la provision");
  });
  it("potShort: what the provision covers and what the margin takes", () => {
    expect(
      milestoneText(
        {
          ...base,
          kind: "potShort",
          lineId: X.lines.assuranceAuto,
          amount: 2913,
        },
        names,
      ),
    ).toBe(
      `La provision ne couvre que 320,87${NB}€ d’Assurance auto. Les 29,13${NB}€ restants comptent dans juillet.`,
    );
  });
  it("overPlanned: by how much", () => {
    expect(
      milestoneText({ ...base, kind: "overPlanned", amount: 12000 }, names),
    ).toBe(`Le plan dépasse les revenus de 120${NB}€.`);
    expect(
      milestoneText({ ...base, kind: "overPlanned", amount: -12000 }, names),
    ).toBe(`Le plan dépasse les revenus de 120${NB}€.`);
  });
  it("is null when the named thing is unknown", () => {
    expect(
      milestoneText({ ...base, kind: "loanEnd", accountId: id("999") }, names),
    ).toBeNull();
  });
});

describe("yearColumnLabel", () => {
  const col = (month: string, status: YearGridColumn["status"]) =>
    ({
      month: M(month),
      status,
      lateChange: null,
      endOfMonthActual: null,
      endOfMonthPlanned: 0,
    }) satisfies YearGridColumn;

  it("names the month and its state", () => {
    expect(yearColumnLabel(col("2026-11", "closed"))).toEqual({
      label: "Novembre, clôturé",
      state: "clôturé",
    });
    expect(yearColumnLabel(col("2026-10", "toClose"))).toEqual({
      label: "Octobre, à clôturer",
      state: "à clôturer",
    });
    expect(yearColumnLabel(col("2026-12", "current"))).toEqual({
      label: "Décembre, en cours",
      state: "en cours",
    });
    expect(yearColumnLabel(col("2027-01", "future"))).toEqual({
      label: "Janvier",
      state: null,
    });
  });
});

describe("snapshotPlanned", () => {
  it("reads a line's planned amount from the snapshot", () => {
    expect(snapshotPlanned(novembre, X.lines.cadeaux)).toBe(12000);
  });
  it("is null for a line the snapshot doesn't have", () => {
    expect(snapshotPlanned(novembre, id("999"))).toBeNull();
  });
});

describe("monthToClose", () => {
  const today = "2026-12-10" as IsoDate;
  const live = W.closes;

  it("is null when every past month is closed (the seed)", () => {
    expect(monthToClose(live, W.rules, today)).toBeNull();
  });
  it("is the reopened month", () => {
    const closes = live.map((c) =>
      c.month === "2026-11"
        ? { ...c, reopenedAt: "2026-12-09T10:00:00.000Z" }
        : c,
    );
    expect(monthToClose(closes, W.rules, today)).toBe("2026-11");
  });
  it("is the earliest unclosed past month from the first month", () => {
    const closes = live.filter(
      (c) => c.month !== "2026-08" && c.month !== "2026-10",
    );
    expect(monthToClose(closes, W.rules, today)).toBe("2026-08");
    expect(monthToClose([], W.rules, today)).toBe("2026-07");
  });
  it("never offers the current month", () => {
    // 4 December is still novembre's last day.
    expect(
      monthToClose(
        live.filter((c) => c.month !== "2026-11"),
        W.rules,
        "2026-12-04" as IsoDate,
      ),
    ).toBeNull();
  });
  it("is null without month rules", () => {
    expect(monthToClose([], [], today)).toBeNull();
  });
});

describe("refusals and the short pot (owner-approved 10 December)", () => {
  it("closes in order", () => {
    expect(closeFirstText(M("2026-10"))).toBe("Clôture d’abord octobre.");
  });
  it("reopens in order", () => {
    expect(reopenFirstText(M("2026-11"))).toBe("Rouvre d’abord novembre.");
  });
  it("says what a short pot covers and what is kept", () => {
    expect(partialCoverText("Voyage", 10000, 5000, M("2026-11"))).toBe(
      `La poche Voyage couvre 100${NB}€, les 50${NB}€ restants sont gardés pour décembre.`,
    );
  });

  it("a pot with a target after the move: its balance, owed back or not (month-close.md step 3)", () => {
    const voyage = { name: "Voyage", targetAmount: 300000 };
    expect(potAfterMoveText({ ...voyage, balance: 167360 }, 12640)).toBe(
      `Voyage${NB}: 1${NNB}800,00${NB}€ sur 3${NNB}000${NB}€`,
    );
    // The seed on 10 December: 3 924 € in Voyage, 180 € of it to take back.
    expect(potAfterMoveText({ ...voyage, balance: 392400 }, 12640)).toBe(
      `Voyage${NB}: 4${NNB}050,40${NB}€ sur 3${NNB}000${NB}€`,
    );
    expect(
      potAfterMoveText(
        { name: "Épargne générale", targetAmount: null, balance: 100000 },
        12640,
      ),
    ).toBeNull();
  });
});

describe("CLOSE_COPY", () => {
  it("has the fixed strings", () => {
    expect(CLOSE_COPY.nothingToCarry).toBe("Rien à reporter.");
    expect(CLOSE_COPY.toClose).toBe("à clôturer");
  });
});

// Wave 5d, decision 7: the close's labels, once for both apps.
describe("CLOSE_COPY's labels (wave 5d)", () => {
  it("holds the steps, the table and the actions", () => {
    expect(CLOSE_COPY.steps).toEqual({
      due: "Toujours à valider",
      lines: "Lignes",
      leftover: "Reste du mois",
    });
    expect(CLOSE_COPY.columns).toEqual({
      line: "Ligne",
      real: "Réel",
      planned: "Prévu",
      diff: "Différence",
    });
    expect(CLOSE_COPY.kinds.unplanned).toBe("Hors plan");
    expect(CLOSE_COPY.nothingSpent).toBe("Rien dépensé");
    expect(CLOSE_COPY.next).toBe("Continuer");
    expect(CLOSE_COPY.reopen).toBe("Rouvrir");
    expect(CLOSE_COPY.reopenBody).toBe(
      "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
    );
    expect(CLOSE_COPY.afterClose).toBe("Ajoutée après clôture");
  });

  it("keeps the earlier keys", () => {
    expect(CLOSE_COPY.nothingToCarry).toBe("Rien à reporter.");
    expect(CLOSE_COPY.noChoice).toBe("Choisis quoi faire du reste");
    expect(CLOSE_COPY.closed).toBe("clôturé");
  });
});

describe("alreadySentText", () => {
  it("a done transfer into the pot", () => {
    expect(alreadySentText("Voyage", 12640)).toBe(
      `Déjà mis dans la poche Voyage${NB}: 126,40${NB}€`,
    );
  });
  it("a done cover from the pot (netted negative)", () => {
    expect(alreadySentText("Voyage", -15000)).toBe(
      `Déjà couvert par la poche Voyage${NB}: 150,00${NB}€`,
    );
  });
  it("nothing moved", () => {
    expect(alreadySentText("Voyage", 0)).toBeNull();
  });
});

describe("closeMenuLabel", () => {
  it("names the month: Plus d’actions pour novembre", () => {
    expect(closeMenuLabel(M("2026-11"))).toBe("Plus d’actions pour novembre");
  });
});

describe("ignoredCloseTransferText (owner round 2, item 9)", () => {
  const names = {
    pots: W.pots.map((p) => ({ id: p.id, name: p.name })),
    accounts: W.accounts.map((a) => ({ id: a.id, name: a.name })),
  };
  const reste = W.pendingTransfers.find(
    (p) => p.kind === "leftoverToPot",
  ) as PendingTransfer;
  /** Novembre's own transfer, not done; `deletedAt` set when ignored. */
  const own = (over: Partial<PendingTransfer> = {}): PendingTransfer => ({
    ...reste,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
    ...over,
  });
  const IGNORED_AT = "2026-12-08T10:00:00.000Z";

  it("a leftover put in a pot, its transfer ignored: the money stayed on the account", () => {
    expect(
      ignoredCloseTransferText(
        novembre,
        [own({ deletedAt: IGNORED_AT })],
        names,
      ),
    ).toBe(
      `Mis dans la poche Voyage, virement ignoré${NB}: l’argent est resté sur le compte courant.`,
    );
  });

  it("a deficit covered by a pot, its transfer ignored: the pot kept its money", () => {
    const cover = own({
      kind: "coverFromPot",
      fromAccountId: reste.toAccountId,
      fromPotId: reste.toPotId,
      toAccountId: reste.fromAccountId,
      toPotId: null,
      deletedAt: IGNORED_AT,
    });
    expect(ignoredCloseTransferText(novembre, [cover], names)).toBe(
      `Couvert par la poche Voyage, virement ignoré${NB}: la poche a gardé son argent.`,
    );
  });

  it("nothing when the transfer is waiting, done, or restored by _Annuler_", () => {
    expect(ignoredCloseTransferText(novembre, [own()], names)).toBeNull();
    expect(ignoredCloseTransferText(novembre, [reste], names)).toBeNull();
    expect(ignoredCloseTransferText(novembre, [], names)).toBeNull();
  });

  it("nothing for a transfer an earlier close made (removed by the reopen), nor for a pot payment's", () => {
    const earlier = own({
      createdAt: "2026-12-04T09:00:00.000Z",
      deletedAt: IGNORED_AT,
    });
    expect(ignoredCloseTransferText(novembre, [earlier], names)).toBeNull();
    const repay = W.pendingTransfers.find(
      (p) => p.kind === "potRepay",
    ) as PendingTransfer;
    expect(
      ignoredCloseTransferText(
        novembre,
        [{ ...repay, createdAt: reste.createdAt, deletedAt: IGNORED_AT }],
        names,
      ),
    ).toBeNull();
  });

  it("nothing on a reopened close, another month's transfer, or a pot it can't name", () => {
    const ignored = own({ deletedAt: IGNORED_AT });
    expect(
      ignoredCloseTransferText(
        { ...novembre, reopenedAt: "2026-12-09T09:00:00.000Z" },
        [ignored],
        names,
      ),
    ).toBeNull();
    expect(
      ignoredCloseTransferText(
        novembre,
        [{ ...ignored, sourceMonth: M("2026-10") }],
        names,
      ),
    ).toBeNull();
    expect(
      ignoredCloseTransferText(novembre, [ignored], { ...names, pots: [] }),
    ).toBeNull();
  });

  it("an account with its own name reads as it is", () => {
    expect(
      ignoredCloseTransferText(novembre, [own({ deletedAt: IGNORED_AT })], {
        ...names,
        accounts: names.accounts.map((a) =>
          a.id === reste.fromAccountId ? { ...a, name: "Boursorama" } : a,
        ),
      }),
    ).toBe(
      `Mis dans la poche Voyage, virement ignoré${NB}: l’argent est resté sur Boursorama.`,
    );
  });
});

describe("closeLineOverTag (owner round 2, item 7: the close's step 2)", () => {
  const line = (kind: "income" | "bill" | "spending" | "savings") => ({
    kind,
    planned: 6000,
    actual: 8000,
    rolloverCarry: 0,
  });
  it("a bill, a spending or a savings line over its plan: `+20 €`", () => {
    expect(closeLineOverTag(line("spending"))).toBe(`+20${NB}€`);
    expect(closeLineOverTag(line("bill"))).toBe(`+20${NB}€`);
    expect(closeLineOverTag(line("savings"))).toBe(`+20${NB}€`);
    expect(
      closeLineOverTag({ ...line("bill"), planned: 6800, actual: 7120 }),
    ).toBe(`+3,20${NB}€`);
  });
  it("an overspent rollover line carries the tag too; a zero plan with spending is all over", () => {
    const cadeaux = { ...line("spending"), rolloverCarry: -1250 };
    expect(
      closeLineOverTag({ ...cadeaux, planned: 12000, actual: 13250 }),
    ).toBe(`+12,50${NB}€`);
    expect(closeLineOverTag({ ...line("spending"), planned: 0 })).toBe(
      `+80${NB}€`,
    );
  });
  it("none at or under plan, nor on income (more income isn't overspending)", () => {
    expect(closeLineOverTag({ ...line("spending"), actual: 6000 })).toBeNull();
    expect(closeLineOverTag({ ...line("spending"), actual: 4850 })).toBeNull();
    expect(closeLineOverTag(line("income"))).toBeNull();
  });
});

// Audit round, lane shared-views, Task SV3: the table ends with its
// equation (C3), the items skipped at close stay as rows of their kind, and
// step 1 says what the close does to them in one sentence (C5). Figures from
// the audit round's Review Focus 2.
describe("closeEquation (month-close.md § Step 2, § Data)", () => {
  it("novembre: 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 − 30 = 126,40 €", () => {
    const eq = closeEquation(novembre.snapshot, M("2026-11"));
    expect(eq.terms).toEqual([
      { label: "Revenus", amount: 258000, sign: "+" },
      { label: "Dépenses à date fixe", amount: 119168, sign: "−" },
      { label: "Dépenses au fil du mois", amount: 39070, sign: "−" },
      { label: "Épargne", amount: 32917, sign: "−" },
      { label: "Hors plan", amount: 51205, sign: "−" },
      { label: "Reporté sur décembre", amount: 3000, sign: "−" },
    ]);
    expect(eq.result).toBe(12640);
    expect(eq.result).toBe(novembre.snapshot.leftover);
    expect(sum(eq.terms)).toBe(eq.result);
  });

  it("is read as a list, the operator spoken", () => {
    expect(closeEquation(novembre.snapshot, M("2026-11")).spoken).toBe(
      "Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40.",
    );
  });

  it("décembre on 6 January, Électricité and the provision skipped: 2 580 + 18 − 1 120,48 − 252,20 − 300 − 42,50 − 105 = 777,82 €", () => {
    const { snapshot } = decembre();
    expect(snapshot.leftToSpend).toBe(88282);
    const eq = closeEquation(snapshot, M("2026-12"));
    expect(eq.terms).toEqual([
      { label: "Revenus", amount: 258000, sign: "+" },
      { label: "Reporté de novembre", amount: 1800, sign: "+" },
      { label: "Dépenses à date fixe", amount: 112048, sign: "−" },
      { label: "Dépenses au fil du mois", amount: 25220, sign: "−" },
      { label: "Épargne", amount: 30000, sign: "−" },
      { label: "Hors plan", amount: 4250, sign: "−" },
      { label: "Reporté sur janvier", amount: 10500, sign: "−" },
    ]);
    expect(eq.result).toBe(77782);
    expect(eq.result).toBe(snapshot.leftover);
    expect(sum(eq.terms)).toBe(eq.result);
    expect(eq.spoken).toContain(", plus reporté de novembre 18 euros, ");
  });

  it("signs a negative carry in and an overspent carry out by what they do", () => {
    const snapshot = {
      ...novembre.snapshot,
      carriedIn: -1200,
      rolloverCarried: -500,
      leftToSpend: novembre.snapshot.leftToSpend - 1200,
      leftover: novembre.snapshot.leftToSpend - 1200 + 500,
    };
    const eq = closeEquation(snapshot, M("2026-11"));
    expect(eq.terms[1]).toEqual({
      label: "Reporté d’octobre",
      amount: 1200,
      sign: "−",
    });
    expect(eq.terms.at(-1)).toEqual({
      label: "Reporté sur décembre",
      amount: 500,
      sign: "+",
    });
    expect(sum(eq.terms)).toBe(eq.result);
  });

  it("leaves a zero term out, rows and spoken; the result always shows (audit question 2)", () => {
    const snapshot = {
      ...novembre.snapshot,
      bills: 0,
      unplanned: 0,
      rolloverCarried: 0,
      leftToSpend: 258000 - 39070 - 32917,
      leftover: 258000 - 39070 - 32917,
    };
    const eq = closeEquation(snapshot, M("2026-11"));
    expect(eq.terms.map((t) => t.label)).toEqual([
      "Revenus",
      "Dépenses au fil du mois",
      "Épargne",
    ]);
    expect(sum(eq.terms)).toBe(eq.result);
    expect(eq.spoken).toBe(
      "Revenus 2580 euros, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, reste du mois 1860 euros 13.",
    );
  });

  it("an empty month: no term at all, the result alone", () => {
    const snapshot = {
      ...novembre.snapshot,
      income: 0,
      bills: 0,
      spending: 0,
      savings: 0,
      unplanned: 0,
      carriedIn: 0,
      rolloverCarried: 0,
      leftToSpend: 0,
      leftover: 0,
    };
    const eq = closeEquation(snapshot, M("2026-11"));
    expect(eq.terms).toEqual([]);
    expect(eq.result).toBe(0);
    expect(eq.spoken).toBe("Reste du mois 0 euro.");
  });
});

describe("skippedRows (month-close.md § Step 2: _Pas ce mois-ci_, _68 € d’habitude_)", () => {
  it("décembre's two items left à valider, at their usual amount", () => {
    const { unresolved } = decembre();
    const rows = skippedRows({
      lineIds: unresolved,
      lines: W.lines,
      replacedOverrides: [],
    });
    expect(rows).toEqual([
      {
        lineId: X.lines.electricite,
        name: "Électricité",
        usual: 6800,
        meta: `68${NB}€ d’habitude`,
      },
      {
        lineId: X.lines.provision,
        name: "Provision assurance auto",
        usual: 2917,
        meta: `29,17${NB}€ d’habitude`,
      },
    ]);
  });

  it("a close stored before replacedOverrides existed uses the line's amount", () => {
    expect(
      skippedRows({ lineIds: [X.lines.electricite], lines: W.lines }),
    ).toEqual([
      {
        lineId: X.lines.electricite,
        name: "Électricité",
        usual: 6800,
        meta: `68${NB}€ d’habitude`,
      },
    ]);
  });

  it("a skip that replaced the owner's own override shows that amount", () => {
    expect(
      skippedRows({
        lineIds: [X.lines.electricite],
        lines: W.lines,
        replacedOverrides: [{ lineId: X.lines.electricite, amount: 7500 }],
      }),
    ).toEqual([
      {
        lineId: X.lines.electricite,
        name: "Électricité",
        usual: 7500,
        meta: `75${NB}€ d’habitude`,
      },
    ]);
  });

  it("a close from before Phase 5's effects lists none, and its equation still adds up", () => {
    const { effects: _effects, ...stored } = novembre;
    const parsed = monthCloseSchema.parse(stored);
    expect(
      skippedRows({
        lineIds: parsed.effects.skippedLineIds,
        lines: W.lines,
        replacedOverrides: parsed.effects.replacedOverrides,
      }),
    ).toEqual([]);
    const eq = closeEquation(parsed.snapshot, M("2026-11"));
    expect(eq.result).toBe(parsed.snapshot.leftover);
    expect(sum(eq.terms)).toBe(eq.result);
  });

  it("a line no longer known is left out", () => {
    expect(
      skippedRows({
        lineIds: [id("99")],
        lines: W.lines,
        replacedOverrides: [],
      }),
    ).toEqual([]);
  });
});

describe("dueBodyText (step 1's one sentence, C5)", () => {
  it("several items", () => {
    expect(dueBodyText(2)).toBe(
      `Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0${NB}€.`,
    );
  });
  it("one item, in the singular", () => {
    expect(dueBodyText(1)).toBe(
      `Pas encore confirmé. Si tu clôtures sans le valider, il compte pour 0${NB}€.`,
    );
  });
});

function sum(terms: { amount: number; sign: "+" | "−" }[]): number {
  return terms.reduce(
    (total, t) => total + (t.sign === "+" ? t.amount : -t.amount),
    0,
  );
}

/**
 * Décembre's close opened on 6 January 2027: the automatic lines logged
 * (Téléphone, Netflix, Prêt étudiant), Électricité and the provision left
 * à valider, nothing resolved in step 1.
 */
function decembre(): { snapshot: MonthSnapshot; unresolved: Id[] } {
  const input = buildMonthInput(W, M("2026-12"));
  const logged = automaticToLog(input, "2027-01-06" as IsoDate).map((e) =>
    tx({
      type: e.type,
      amount: e.amount,
      date: e.date,
      lineId: e.lineId,
      accountId: e.accountId ?? X.accounts.compteCourant,
      toAccountId: e.toAccountId,
      toPotId: e.toPotId,
      paidFromPotId: e.paidFromPotId,
      source: "automatic",
      occurrenceMonth: e.occurrenceMonth,
    }),
  );
  const preview = closePreview(
    { ...input, transactions: [...input.transactions, ...logged] },
    [],
  );
  return {
    snapshot: closeSnapshot(preview),
    unresolved: preview.unresolved.map((u) => u.lineId),
  };
}
