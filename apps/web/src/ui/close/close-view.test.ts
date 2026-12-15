import {
  automaticToLog,
  buildMonthInput,
  type Cents,
  closeBundle,
  closePreview,
  closeSnapshot,
  type Id,
  type IsoDate,
  type MonthClose,
  type MonthInfo,
  type MonthKey,
  type PendingTransfer,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { ownMonthWorld } from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
// The engine's test kit isn't exported from @pocket/shared; its novembre rows
// are month-close.md's example (as the close service's tests read them).
import {
  inputOf,
  NOV,
  tx,
  worldWithNovembre,
} from "../../../../../packages/shared/src/engine/close.testkit";
import {
  bannerTarget,
  type ClosePot,
  closeDataOf,
  closedPlanAmounts,
  closeHeroLink,
  closeTable,
  differenceText,
  focusAfterDue,
  heroBreakdownHref,
  homeMonthToClose,
  keptOrSentText,
  lateChangeHref,
  leftoverChoiceView,
  openSkipped,
  potsLastUsedFirst,
  reopenedHref,
  returnAfterClose,
  stepsOf,
  titleFocusRequested,
} from "./close-view";

const L = exampleIds.lines;
const P = exampleIds.pots;
const lines = exampleWorld.lines;
/** Compares text with plain spaces (the views use no-break ones). */
const s = (v: unknown): unknown =>
  JSON.parse(JSON.stringify(v ?? null).replace(/[\u00a0\u202f]/g, " "));

/** Novembre as on 5 December, Électricité validated at 71,20 € (the example). */
const preview = closePreview(
  inputOf(worldWithNovembre({ reopened: true }), NOV),
  [{ lineId: L.electricite, resolution: "validated", amount: 7120 as Cents }],
);

const voyage: ClosePot = {
  id: P.voyage as Id,
  name: "Voyage",
  balance: 167360 as Cents,
  available: 167360 as Cents,
  targetAmount: 300000 as Cents,
};
const provision: ClosePot = {
  id: P.provision as Id,
  name: "Provision assurance auto",
  balance: 11668 as Cents,
  available: 11668 as Cents,
  targetAmount: null,
};

describe("the close table (month-close.md § Web layout, Close line row)", () => {
  const table = closeTable(closeSnapshot(preview), lines, NOV);

  it("kinds in plan order, real (ink) and planned (pencil), then Hors plan", () => {
    expect(
      s(
        s(table.kinds.map((k) => [k.label, k.real, k.planned, k.headingLevel])),
      ),
    ).toEqual([
      ["Revenus", "2 580,00 €", "2 580 €", 3],
      ["Dépenses à date fixe", "1 191,68 €", "1 188,48 €", 3],
      ["Dépenses au fil du mois", "390,70 €", "475 €", 3],
      ["Épargne", "329,17 €", "329,17 €", 3],
    ]);
    // Hors plan reads like the kinds (C3): rien de prévu where a plan goes.
    expect(s(table.unplanned)).toEqual({
      label: "Hors plan",
      real: "512,05 €",
      planned: "rien de prévu",
      meta: "6 dépenses",
    });
  });

  it("shows lines that differ, every spending line and rollover lines; the rest waits under Toutes les lignes", () => {
    const charges = table.kinds.find((k) => k.label === "Dépenses à date fixe");
    expect(charges?.shown.map((r) => r.name)).toEqual(["Électricité"]);
    expect(charges?.hidden.length).toBeGreaterThan(0);
    const spending = table.kinds.find(
      (k) => k.label === "Dépenses au fil du mois",
    );
    expect(spending?.hidden).toEqual([]);
    expect(
      s(
        s(
          spending?.shown.map((r) => [r.name, r.real, r.planned, r.difference]),
        ),
      ),
    ).toEqual([
      ["Courses", "141,30 €", "150 €", "8,70 € de moins que prévu"],
      ["Carburant", "72,00 €", "80 €", "8 € de moins que prévu"],
      ["Sorties", "48,50 €", "60 €", "11,50 € de moins que prévu"],
      ["Coiffeur", "0,00 €", "25 €", "Rien dépensé"],
      ["Animaux", "38,90 €", "40 €", "1,10 € de moins que prévu"],
      ["Cadeaux", "90,00 €", "120 €", "30 € reportés sur décembre"],
    ]);
    expect(spending?.shown.find((r) => r.name === "Cadeaux")?.icon).toBe(
      "redo",
    );
    expect(table.hiddenCount).toBeGreaterThan(0);
  });

  it("a line over its plan carries Home's `+20 €` tag in the Prévu column (round 2, item 7); others none", () => {
    const rows = table.kinds.flatMap((k) => [...k.shown, ...k.hidden]);
    const row = (name: string) => rows.find((r) => r.name === name);
    expect(s(row("Électricité")?.overTag)).toBe("+3,20 €");
    expect(row("Électricité")?.over).toBe(true);
    expect(row("Courses")?.overTag).toBeNull();
    expect(row("Courses")?.over).toBe(false);
    expect(row("Cadeaux")?.overTag).toBeNull();
    const sorties = closeTable(
      {
        ...closeSnapshot(preview),
        lines: closeSnapshot(preview).lines.map((l) =>
          l.lineId === L.sorties ? { ...l, actual: 8000 as Cents } : l,
        ),
      },
      lines,
      NOV,
    )
      .kinds.flatMap((k) => k.shown)
      .find((r) => r.name === "Sorties");
    expect(s(sorties?.overTag)).toBe("+20 €");
    expect(s(sorties?.difference)).toBe("20 € de plus que prévu");
  });

  it("each row links to Activity for its line and month", () => {
    const courses = table.kinds
      .flatMap((k) => k.shown)
      .find((r) => r.name === "Courses");
    expect(courses?.href).toBe(
      `/activity?month=2026-11&from=2026-11-05&to=2026-12-04&line=${L.courses}`,
    );
    expect(table.unplannedHref).toBe(
      "/activity?month=2026-11&from=2026-11-05&to=2026-12-04&unplanned=1",
    );
  });

  it("a totals-only snapshot shows the kinds without lines", () => {
    const octobre = exampleWorld.closes.find((c) => c.month === "2026-10");
    if (!octobre) throw new Error("no octobre close");
    const t = closeTable(
      { ...octobre.snapshot, lines: [] },
      lines,
      "2026-10" as MonthKey,
    );
    expect(t.kinds.every((k) => k.shown.length === 0)).toBe(true);
    expect(t.hiddenCount).toBe(0);
  });
});

describe("differences in words (pocket-components § Close line row)", () => {
  const row = (
    kind: "spending" | "bill",
    planned: number,
    actual: number,
    rolloverCarry = 0,
  ) => ({
    lineId: L.courses as Id,
    kind,
    planned: planned as Cents,
    actual: actual as Cents,
    rolloverCarry: rolloverCarry as Cents,
  });
  it("more, less, as planned, nothing spent, rollover both ways", () => {
    expect(s(differenceText(row("bill", 6800, 7120), NOV).text)).toBe(
      "3,20 € de plus que prévu",
    );
    expect(s(differenceText(row("bill", 6800, 6800), NOV).text)).toBe(
      "Comme prévu",
    );
    expect(s(differenceText(row("spending", 2500, 0), NOV).text)).toBe(
      "Rien dépensé",
    );
    expect(
      s(s(differenceText(row("spending", 12000, 13000, -1000), NOV))),
    ).toEqual({
      text: "10 € en moins sur décembre",
      icon: "redo",
    });
  });
});

describe("the leftover choice (pocket-components § Leftover choice)", () => {
  it("positive: Mettre dans une poche, then Garder pour décembre; nothing pre-selected", () => {
    const view = leftoverChoiceView({
      leftover: 12640 as Cents,
      alreadySent: null,
      month: NOV,
      pots: [voyage],
    });
    expect(s(view.title)).toBe("Que faire des 126,40 € ?");
    expect(
      s(s(view.options.map((o) => [o.value, o.label, o.consequence]))),
    ).toEqual([
      [
        "pot",
        "Mettre dans une poche",
        "Un virement à faire du compte courant vers la poche.",
      ],
      [
        "carry",
        "Garder pour décembre",
        "126,40 € de plus à dépenser en décembre.",
      ],
    ]);
    expect(s(view.potLine(voyage))).toBe("Voyage : 1 800,00 € sur 3 000 €");
    // The seed on 10 December: 180 € still to take back from Voyage. The
    // line is its balance after the move (month-close.md step 3, as on the
    // pot tile), the same figure as Android, not what it can still cover.
    expect(
      s(
        view.potLine({
          ...voyage,
          balance: 392400 as Cents,
          available: 374400 as Cents,
        }),
      ),
    ).toBe("Voyage : 4 050,40 € sur 3 000 €");
  });

  it("negative: Garder first, then Couvrir avec une poche; a short pot covers what it has", () => {
    const view = leftoverChoiceView({
      leftover: -15000 as Cents,
      alreadySent: null,
      month: NOV,
      pots: [voyage, provision],
    });
    expect(s(view.title)).toBe("Comment couvrir ces 150 € ?");
    expect(s(view.options.map((o) => o.label))).toEqual([
      "Garder pour décembre",
      "Couvrir avec une poche",
    ]);
    expect(s(view.options[0]?.consequence)).toBe(
      "150,00 € de moins à dépenser en décembre.",
    );
    expect(s(view.potLine(provision))).toBe(
      "La poche Provision assurance auto couvre 116,68 €, les 33,32 € restants sont gardés pour décembre.",
    );
    expect(s(view.potLine(voyage))).toBeNull();
  });

  it("zero: Rien à reporter, no choice", () => {
    const view = leftoverChoiceView({
      leftover: 0 as Cents,
      alreadySent: null,
      month: NOV,
      pots: [voyage],
    });
    expect(s(view.title)).toBe("Rien à reporter.");
    expect(view.options).toEqual([]);
  });

  it("no pots: the pot option is disabled with Crée d’abord une poche", () => {
    const view = leftoverChoiceView({
      leftover: 12640 as Cents,
      alreadySent: null,
      month: NOV,
      pots: [],
    });
    expect(view.options[0]).toMatchObject({
      value: "pot",
      disabled: true,
      note: "Crée d’abord une poche",
    });
  });

  it("a reclose after a done transfer chooses only the difference", () => {
    const view = leftoverChoiceView({
      leftover: 13640 as Cents,
      alreadySent: { potId: P.voyage as Id, amount: 12640 as Cents },
      month: NOV,
      pots: [voyage],
    });
    expect(s(view.alreadySent)).toBe(
      "Déjà mis dans la poche Voyage : 126,40 €",
    );
    expect(view.amount).toBe(1000);
    expect(s(view.title)).toBe("Que faire des 10 € ?");
  });

  it("a reclose after a done cover reads Déjà couvert par la poche (wave 5d)", () => {
    const view = leftoverChoiceView({
      leftover: -5000 as Cents,
      alreadySent: { potId: P.voyage as Id, amount: -15000 as Cents },
      month: NOV,
      pots: [voyage],
    });
    expect(s(view.alreadySent)).toBe(
      "Déjà couvert par la poche Voyage : 150,00 €",
    );
    expect(view.amount).toBe(10000);
  });
});

describe("the closed summary's leftover line", () => {
  const close = exampleWorld.closes.find((c) => c.month === NOV) as MonthClose;
  it("Mis dans la poche Voyage / Gardé pour décembre : 126,40 €", () => {
    expect(s(keptOrSentText(close, [voyage]))).toBe("Mis dans la poche Voyage");
    expect(
      s(s(keptOrSentText({ ...close, leftoverChoice: { kind: "carry" } }, []))),
    ).toBe("Gardé pour décembre : 126,40 €");
    expect(keptOrSentText({ ...close, leftoverChoice: null }, [])).toBeNull();
  });

  it("closed again after a done transfer: Gardé pour décembre says only the difference", () => {
    const sent = {
      id: "01939a00-0000-7000-8000-0000000009f1" as Id,
      createdAt: "2026-12-05T09:00:00.000Z",
      updatedAt: "2026-12-07T09:00:00.000Z",
      kind: "leftoverToPot" as const,
      fromAccountId: null,
      fromPotId: null,
      toAccountId: null,
      toPotId: P.voyage as Id,
      amount: 10000 as Cents,
      sourceTransactionId: null,
      sourceMonth: NOV,
      doneAt: "2026-12-07T09:00:00.000Z",
      transferTransactionId: null,
      deletedAt: null,
    } as unknown as PendingTransfer;
    const again = {
      ...close,
      closedAt: "2026-12-09T09:00:00.000Z",
      leftoverChoice: { kind: "carry" as const },
    };
    // 126,40 − 100 already in Voyage.
    expect(s(keptOrSentText(again, [], [sent]))).toBe(
      "Gardé pour décembre : 26,40 €",
    );
    // Not done, deleted, another month's, or this close's own: not counted.
    for (const other of [
      { ...sent, doneAt: null },
      { ...sent, deletedAt: "2026-12-08T09:00:00.000Z" },
      { ...sent, sourceMonth: "2026-10" },
      { ...sent, createdAt: "2026-12-09T09:00:00.000Z" },
    ] as PendingTransfer[]) {
      expect(s(keptOrSentText(again, [], [other]))).toBe(
        "Gardé pour décembre : 126,40 €",
      );
    }
  });
});

describe("pots for the select", () => {
  it("the pot the last close used first", () => {
    expect(
      potsLastUsedFirst([provision, voyage], P.voyage as Id).map((p) => p.id),
    ).toEqual([P.voyage, P.provision]);
    expect(
      potsLastUsedFirst([provision, voyage], null).map((p) => p.id),
    ).toEqual([P.provision, P.voyage]);
  });
});

describe("steps", () => {
  it("three with due items, two without", () => {
    expect(stepsOf(1)).toEqual([
      "Toujours à valider",
      "Lignes",
      "Reste du mois",
    ]);
    expect(stepsOf(0)).toEqual(["Lignes", "Reste du mois"]);
  });
});

describe("Home's links to the close (home.md § States)", () => {
  const nov = "2026-11" as MonthKey;
  it("a past open month: Clôturer novembre; a closed one: Voir la clôture", () => {
    expect(closeHeroLink("pastOpen", nov, true)).toEqual({
      label: "Clôturer novembre",
      href: "/close/2026-11",
    });
    expect(closeHeroLink("closed", nov, true)).toEqual({
      label: "Voir la clôture",
      href: "/close/2026-11",
    });
    expect(closeHeroLink("current", nov, false)).toBeNull();
    expect(closeHeroLink("future", nov, false)).toBeNull();
  });
  it("a past month an account is still in: no Clôturer yet", () => {
    expect(closeHeroLink("pastOpen", nov, false)).toBeNull();
  });
  it("the breakdown's close rows open the close", () => {
    expect(heroBreakdownHref(nov)).toBe("/close/2026-11");
  });
});

describe("Home's banner, Novembre est terminé (home.md § Banners)", () => {
  const info = (month: string, status: "open" | "closed") =>
    ({
      month: month as MonthKey,
      range: { start: "2026-01-01", end: "2026-01-31", days: 31 },
      status,
      current: false,
      lateChange: null,
    }) as MonthInfo;
  const today = "2026-12-10" as IsoDate;

  it("the earliest past month not closed, from the months list", () => {
    const months = ["2026-07", "2026-08", "2026-09", "2026-10"].map((m) =>
      info(m, "closed"),
    );
    expect(
      homeMonthToClose(
        [...months, info("2026-11", "open"), info("2026-12", "open")],
        exampleWorld,
        today,
      ),
    ).toBe("2026-11");
    expect(
      homeMonthToClose(
        [...months, info("2026-11", "closed"), info("2026-12", "open")],
        exampleWorld,
        today,
      ),
    ).toBeNull();
  });

  it("_Clôturer_ opens that month's close; ✕ hides it for the session, per month", () => {
    expect(bannerTarget("monthToClose", NOV)).toEqual({
      href: "/close/2026-11",
      key: "close:2026-11",
      storage: "session",
    });
    expect(bannerTarget("pendingTransfers", null, "t1|t2")).toEqual({
      href: "/accounts#virements",
      key: "t1|t2",
      storage: "local",
    });
  });
});

describe("Plan on a closed month (plan.md § States)", () => {
  const close = exampleWorld.closes.find((c) => c.month === NOV) as MonthClose;
  it("a line's amount is the snapshot's planned; a line the snapshot lacks doesn't show", () => {
    const planned = closedPlanAmounts(close);
    expect(planned?.get(L.cadeaux as Id)).toBe(12000);
    expect(planned?.has("01939a00-0000-7000-8000-0bffffffffff" as Id)).toBe(
      false,
    );
  });
  it("a totals-only snapshot: null, Plan keeps today's plan", () => {
    expect(
      closedPlanAmounts({
        ...close,
        snapshot: { ...close.snapshot, lines: [] },
      }),
    ).toBeNull();
  });
});

describe("after the close (wave 5d, decision 5)", () => {
  const origin = "http://localhost:3000";
  it("returns to the page the close was opened from", () => {
    expect(returnAfterClose(`${origin}/?month=2026-11`, origin)).toBe(
      "/?month=2026-11",
    );
    expect(returnAfterClose(`${origin}/ahead?view=year`, origin)).toBe(
      "/ahead?view=year",
    );
  });
  it("Home when it can't tell: no entry, another site, another close", () => {
    expect(returnAfterClose(null, origin)).toBe("/");
    expect(returnAfterClose("about:blank", origin)).toBe("/");
    expect(returnAfterClose("https://example.com/", origin)).toBe("/");
    expect(returnAfterClose(`${origin}/close/2026-10`, origin)).toBe("/");
  });
  it("only the app's own screens: Plan, Activity, Comptes, À venir, reports", () => {
    for (const path of [
      "/plan?month=2026-11",
      "/activity?month=2026-11&afterClose=1",
      "/accounts",
      "/accounts/abc",
      "/ahead",
      "/reports",
      "/subscriptions",
      "/settings",
    ]) {
      expect(returnAfterClose(`${origin}${path}`, origin)).toBe(path);
    }
  });
  it("never the sign-in, the setup or a close: Home instead", () => {
    for (const path of [
      "/login",
      "/login?next=/plan",
      "/setup",
      "/setup/accounts",
      "/close",
      "/close/2026-11",
      "/closed",
      "/api/months",
      "/add",
      "/planner",
      "/unknown",
    ]) {
      expect(returnAfterClose(`${origin}${path}`, origin)).toBe("/");
    }
  });
});

describe("focus on the close's steps (wave 5d)", () => {
  it("the last due item leaving step 1 puts focus on Lignes' heading", () => {
    expect(focusAfterDue(3, 0, true)).toBe("close-lines");
  });
  it("not while items are left, nor when there were none, nor over a focused control", () => {
    expect(focusAfterDue(3, 2, true)).toBeNull();
    expect(focusAfterDue(0, 0, true)).toBeNull();
    expect(focusAfterDue(1, 0, false)).toBeNull();
  });
  it("a reopen asks that month's steps, once, to focus their h1", () => {
    expect(reopenedHref(NOV)).toBe("/close/2026-11?reopened=1");
    expect(titleFocusRequested(new URLSearchParams("reopened=1"))).toBe(true);
    expect(titleFocusRequested(new URLSearchParams(""))).toBe(false);
    expect(titleFocusRequested(new URLSearchParams("reopened=0"))).toBe(false);
  });
});

describe("the late change's link (wave 5d, decision 1)", () => {
  it("opens Activity on the month's operations added after its close", () => {
    expect(lateChangeHref(NOV)).toBe("/activity?month=2026-11&afterClose=1");
  });
});

// Audit round, lane web-months, Task WM1: the table ends with its equation
// and keeps the items skipped at close as rows of their kind (C3, C5).
// Figures from the round's Review Focus 2.
describe("the close's equation (month-close.md § Step 2, § Web layout)", () => {
  it("novembre: 2 580 − 1 191,68 − 390,70 − 329,17 − 512,05 − 30 = 126,40 €, in the Réel column", () => {
    const { equation } = closeTable(closeSnapshot(preview), lines, NOV);
    expect(s(equation.rows)).toEqual([
      { label: "Revenus", amount: "2 580,00 €", result: false },
      { label: "Dépenses à date fixe", amount: "− 1 191,68 €", result: false },
      { label: "Dépenses au fil du mois", amount: "− 390,70 €", result: false },
      { label: "Épargne", amount: "− 329,17 €", result: false },
      { label: "Hors plan", amount: "− 512,05 €", result: false },
      { label: "Reporté sur décembre", amount: "− 30,00 €", result: false },
      { label: "Reste du mois", amount: "126,40 €", result: true },
    ]);
    expect(equation.spoken).toBe(
      "Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40.",
    );
  });

  it("the seed's closed novembre adds up the same, and lists no skipped row", () => {
    const novembre = exampleWorld.closes.find(
      (c) => c.month === NOV,
    ) as MonthClose;
    const t = closeTable(novembre.snapshot, lines, NOV, novembre.effects);
    expect(s(t.equation.rows.at(-1))).toEqual({
      label: "Reste du mois",
      amount: "126,40 €",
      result: true,
    });
    expect(t.kinds.flatMap((k) => k.shown).some((r) => r.skipped)).toBe(false);
  });

  it("décembre on 6 January: + 18 € carried from novembre, the two items skipped at 0 €, 777,82 €", () => {
    const dec = decembreOn6January();
    const t = closeTable(closeSnapshot(dec), lines, DEC, skippedOf(dec));
    expect(s(t.equation.rows)).toEqual([
      { label: "Revenus", amount: "2 580,00 €", result: false },
      { label: "Reporté de novembre", amount: "+ 18,00 €", result: false },
      { label: "Dépenses à date fixe", amount: "− 1 120,48 €", result: false },
      { label: "Dépenses au fil du mois", amount: "− 252,20 €", result: false },
      { label: "Épargne", amount: "− 300,00 €", result: false },
      { label: "Hors plan", amount: "− 42,50 €", result: false },
      { label: "Reporté sur janvier", amount: "− 105,00 €", result: false },
      { label: "Reste du mois", amount: "777,82 €", result: true },
    ]);
    expect(t.equation.spoken).toContain(
      ", plus reporté de novembre 18 euros, ",
    );
    const skipped = t.kinds.flatMap((k) =>
      k.shown
        .filter((r) => r.skipped)
        .map((r) => [
          k.label,
          r.name,
          r.real,
          r.planned,
          r.difference,
          r.usual,
        ]),
    );
    expect(s(skipped)).toEqual([
      [
        "Dépenses à date fixe",
        "Électricité",
        "0,00 €",
        "0 €",
        "Pas ce mois-ci",
        "68 € d’habitude",
      ],
      [
        "Épargne",
        "Provision assurance auto",
        "0,00 €",
        "0 €",
        "Pas ce mois-ci",
        "29,17 € d’habitude",
      ],
    ]);
    // Always shown, never folded under Toutes les lignes; no tag, no overspend.
    expect(
      t.kinds.flatMap((k) => k.hidden).some((r) => r.name === "Électricité"),
    ).toBe(false);
    const elec = t.kinds
      .flatMap((k) => k.shown)
      .find((r) => r.name === "Électricité");
    expect(elec?.overTag).toBeNull();
    expect(elec?.over).toBe(false);
    expect(elec?.icon).toBeNull();
  });

  it("a skipped line keeps the usual amount its own override set (effects.replacedOverrides)", () => {
    const dec = decembreOn6January();
    const t = closeTable(closeSnapshot(dec), lines, DEC, {
      skippedLineIds: [L.electricite as Id],
      replacedOverrides: [
        { lineId: L.electricite as Id, amount: 7500 as Cents },
      ],
    });
    const elec = t.kinds
      .flatMap((k) => k.shown)
      .find((r) => r.name === "Électricité");
    expect(s(elec?.usual)).toBe("75 € d’habitude");
    // Not skipped: a plain row.
    const provision = t.kinds
      .flatMap((k) => [...k.shown, ...k.hidden])
      .find((r) => r.name === "Provision assurance auto");
    expect(provision?.skipped).toBe(false);
    expect(provision?.usual).toBeNull();
  });

  it("an open month skips what is still à valider, each line once, sorted as the server records it", () => {
    const dec = decembreOn6January();
    expect(openSkipped(dec).skippedLineIds).toEqual(
      [L.electricite, L.provision].sort(),
    );
    // No override of the owner's: the usual amount is the line's (skippedRows).
    expect(openSkipped(dec).replacedOverrides).toEqual([]);
  });

  it("a skipped line's usual amount is the owner's own override for the month, as on Android", () => {
    const dec = decembreOn6January();
    const overrides = [
      { lineId: L.electricite as Id, month: DEC, amount: 7500 },
      { lineId: L.provision as Id, month: DEC, amount: 0 },
      {
        lineId: L.electricite as Id,
        month: "2026-11" as MonthKey,
        amount: 9900,
      },
    ];
    expect(openSkipped(dec, overrides).replacedOverrides).toEqual([
      { lineId: L.electricite, amount: 7500 },
    ]);
  });
});

const DEC = "2026-12" as MonthKey;

/**
 * Décembre's close opened on 6 January 2027: the automatic lines logged
 * (Téléphone, Netflix, Prêt étudiant), Électricité and the provision left
 * à valider, nothing resolved in step 1 (as the shared tests build it).
 */
function decembreOn6January() {
  const input = buildMonthInput(exampleWorld, DEC);
  const logged = automaticToLog(input, "2027-01-06" as IsoDate).map((e) =>
    tx({
      type: e.type,
      amount: e.amount,
      date: e.date,
      lineId: e.lineId,
      accountId: e.accountId ?? (exampleIds.accounts.compteCourant as Id),
      toAccountId: e.toAccountId,
      toPotId: e.toPotId,
      paidFromPotId: e.paidFromPotId,
      source: "automatic",
      occurrenceMonth: e.occurrenceMonth,
    }),
  );
  return closePreview(
    { ...input, transactions: [...input.transactions, ...logged] },
    [],
  );
}

/** An open month's skipped items, as the test expects them. */
function skippedOf(p: ReturnType<typeof closePreview>) {
  return {
    skippedLineIds: p.unresolved.map((u) => u.lineId as Id),
    replacedOverrides: p.unresolved.map((u) => ({
      lineId: u.lineId as Id,
      amount: u.planned,
    })),
  };
}

describe("closeDataOf (the close page on the local store)", () => {
  const state = stateFromWorld(exampleWorld);
  const today = "2026-12-10" as IsoDate;

  it("reads the seed's novembre as closed, décembre as not over", () => {
    const nov = closeDataOf(
      closeBundle(state, { today, month: "2026-11" as MonthKey }),
    );
    expect(nov.kind).toBe("closed");
    if (nov.kind !== "closed") return;
    expect(nov.close.month).toBe("2026-11");
    expect(nov.latestClosed).toBe("2026-11");
    const dec = closeDataOf(
      closeBundle(state, { today, month: "2026-12" as MonthKey }),
    );
    expect(s(dec)).toEqual({
      kind: "notOver",
      month: "2026-12",
      text: "Décembre se termine le 4 janvier.",
    });
  });

  it("a line's link covers its account's own dates for the month (owner round 3, §4)", () => {
    const tenth = "2027-01-10" as IsoDate;
    const dec = closeBundle(stateFromWorld(ownMonthWorld(10)), {
      today: tenth,
      month: DEC,
    });
    if (dec.kind !== "open") throw new Error(dec.kind);
    const t = closeTable(
      closeSnapshot(dec.preview),
      dec.lines,
      DEC,
      undefined,
      dec.calendar,
    );
    const hrefOf = (id: Id) =>
      t.kinds
        .flatMap((k) => [...k.shown, ...k.hidden])
        .find((r) => r.lineId === id)?.href;
    expect(hrefOf(L.courses as Id)).toBe(
      `/activity?month=2026-12&from=2026-12-10&to=2027-01-09&line=${L.courses}`,
    );
    expect(hrefOf(L.sorties as Id)).toBe(
      `/activity?month=2026-12&from=2026-12-05&to=2027-01-04&line=${L.sorties}`,
    );
  });

  it("lists the pot the last close sent its leftover to first", () => {
    const voyageFirst = closeDataOf({
      kind: "open",
      month: "2026-11" as MonthKey,
      today,
      lines: [],
      pots: [provision, voyage],
      lastPotId: P.voyage as Id,
      preview,
      firstMonth: false,
      rules: [],
      calendar: exampleWorld,
      groups: [],
      accounts: [],
      defaultAccountId: null,
      overrides: [],
    });
    expect(
      voyageFirst.kind === "open" && voyageFirst.pots.map((p) => p.id),
    ).toEqual([P.voyage, P.provision]);
  });
});
