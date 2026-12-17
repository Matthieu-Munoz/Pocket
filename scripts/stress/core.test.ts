// node --test scripts/stress/core.test.ts
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import {
  CLOCK_PLAN,
  centsFromSpoken,
  centsFromText,
  datedAfter,
  differences,
  findNode,
  findTab,
  heroFigure,
  judge,
  type LiveTx,
  outboxSettled,
  parseUi,
  pick,
  planOf,
  rng,
  rowFigures,
  STRESS_BASE_CENTS,
  savedSign,
  stressCents,
  stressIndex,
  tappable,
  typedAmount,
  type UiNode,
  WEIGHTS,
  type WriteLog,
} from "./core.ts";

// The shared package's sources import each other without an extension.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.startsWith(".")) throw error;
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {}
      }
      throw error;
    }
  },
});
// What both apps' Home says: the heading's label and the figure's.
const { figureView, monthSwitcherText } = await import(
  "../../packages/shared/src/index.ts"
);

describe("the plan", () => {
  it("is the same for the same seed, and uses every action", () => {
    const a = rng(42);
    const b = rng(42);
    const first = Array.from({ length: 500 }, () => pick(a));
    assert.deepEqual(
      first,
      Array.from({ length: 500 }, () => pick(b)),
    );
    assert.deepEqual([...new Set(first)].sort(), Object.keys(WEIGHTS).sort());
  });
});

describe("--plan", () => {
  it("random has no fixed steps, clock has its own", () => {
    assert.equal(planOf("random", { noClock: false }), null);
    assert.equal(planOf("random", { noClock: true }), null);
    assert.equal(planOf("clock", { noClock: false }), CLOCK_PLAN);
  });

  it("refuses an unknown plan, naming the two", () => {
    for (const name of ["clok", "Clock", "", "toString"]) {
      assert.throws(
        () => planOf(name, { noClock: false }),
        /unknown --plan .*random.*clock/,
      );
    }
  });

  it("refuses the clock's plan with --no-clock: nothing of it would run", () => {
    assert.throws(() => planOf("clock", { noClock: true }), /--no-clock/);
  });
});

describe("the clock's plan", () => {
  it("writes offline under each wrong clock, before and after a kill, and ends online on the right one", () => {
    let offline = false;
    let wrong: string | null = null;
    let killed = false;
    const written = new Set<string>();
    for (const action of CLOCK_PLAN) {
      if (action === "airplaneOn") offline = true;
      if (action === "airplaneOff") offline = false;
      if (action === "clockJump" || action === "clockPast") {
        wrong = action;
        killed = false;
      }
      if (action === "clockBack") wrong = null;
      if (action === "forceStop") killed = true;
      if (action === "add" && offline && wrong) {
        written.add(`${wrong} ${killed ? "killed" : "open"}`);
      }
    }
    assert.deepEqual([...written].sort(), [
      "clockJump killed",
      "clockJump open",
      "clockPast killed",
      "clockPast open",
    ]);
    assert.equal(offline, false);
    assert.equal(wrong, null);
  });
});

describe("the amounts", () => {
  it("name each write and read back", () => {
    assert.equal(stressCents(0), STRESS_BASE_CENTS);
    assert.equal(stressCents(7), 432_107);
    assert.equal(stressIndex(432_107), 7);
    assert.equal(stressIndex(1_200), null);
    assert.equal(typedAmount(432_107), "4321,07");
    assert.throws(() => stressCents(10_000));
  });

  it("read from the apps' text, narrow spaces and minus sign included", () => {
    assert.equal(centsFromText("4 321,07 €"), 432_107);
    assert.equal(centsFromText("Reste 785,65 € à dépenser"), 78_565);
    assert.equal(centsFromText("−12,00 €"), -1_200);
    assert.equal(centsFromText("rien"), null);
  });
});

describe("the screen", () => {
  const xml = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" class="android.widget.FrameLayout" content-desc="" clickable="false" focused="false" bounds="[0,0][1080,2400]">
<node index="1" text="Enregistrer" class="android.widget.Button" content-desc="" clickable="true" focused="false" bounds="[40,2000][1040,2140]" />
<node index="2" text="4321,07" class="android.widget.EditText" content-desc="Montant" clickable="true" focused="true" bounds="[40,300][1040,420]" />
<node index="3" text="L&apos;Épicerie &amp; co" class="android.widget.TextView" content-desc="" clickable="false" focused="false" bounds="[0,500][10,510]" />
</node></hierarchy>`;

  it("finds a node by text or description, with its centre", () => {
    const nodes = parseUi(xml);
    assert.equal(nodes.length, 4);
    const save = findNode(nodes, "Enregistrer");
    assert.deepEqual(save?.bounds, [40, 2000, 1040, 2140]);
    assert.equal(findNode(nodes, "Montant")?.focused, true);
    assert.equal(
      findNode(nodes, /Épicerie & co/)?.cls,
      "android.widget.TextView",
    );
    assert.equal(findNode(nodes, "Absent"), null);
  });
});

/** Write `n` of a run, saved 15 s after the one before it, on 10 December. */
const START = Date.parse("2026-12-10T18:00:00.000Z");
const DAY = "2026-12-10";
const write = (
  n: number,
  seen: WriteLog["seen"] = "saved",
  cents = stressCents(n),
): WriteLog => ({ n, cents, seen, at: START + n * 15_000, days: [DAY] });
/** The transaction write `n` made, as the relay has it. */
const landed = (n: number, patch: Partial<LiveTx> = {}): LiveTx => ({
  id: `t${n}`,
  amount: stressCents(n),
  date: DAY,
  createdAt: new Date(START + n * 15_000 + 300).toISOString(),
  source: "manual",
  ...patch,
});

describe("the verdict", () => {
  it("passes when every saved write landed once and unknown ones at most once", () => {
    const v = judge(
      [write(0), write(1, "unknown"), write(2, "unknown")],
      [landed(0), landed(1), landed(3, { id: "due", source: "automatic" })],
      DAY,
    );
    assert.equal(v.ok, true);
    assert.equal(v.landed, 2);
    assert.equal(v.unknownLanded, 1);
    assert.equal(v.unknownMissing, 1);
  });

  it("fails on a lost write, a doubled one, or one the run never made", () => {
    const v = judge(
      [write(0), write(1, "unknown")],
      [landed(1), landed(1, { id: "twice" }), landed(9, { id: "other" })],
      DAY,
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.lost, [0]);
    assert.deepEqual(v.doubled, [1]);
    assert.deepEqual(v.strangers, [{ amount: stressCents(9), date: DAY }]);
  });

  it("fails on a write the app refused that landed all the same", () => {
    const v = judge([write(0, "refused")], [landed(0)], DAY);
    assert.equal(v.ok, false);
    assert.deepEqual(v.ghosts, [0]);
    assert.equal(judge([write(0, "refused")], [], DAY).ok, true);
  });

  it("what the Pocket held before the run is not the run's", () => {
    const old = landed(0, { id: "old", createdAt: "2026-12-09T10:00:00.000Z" });
    const v = judge([write(0)], [old, landed(0)], DAY, new Set(["old"]));
    assert.equal(v.ok, true);
    assert.deepEqual(judge([], [old], DAY, new Set(["old"])).strangers, []);
  });

  it("a key lost: the write is wrong, with what was typed and saved, neither lost nor doubled (G-6)", () => {
    const v = judge(
      [write(6), write(20), write(60), write(62)],
      [
        landed(6),
        landed(20, { amount: 42_120 }), // 4321,20 saved as 421,20
        landed(60),
        landed(62, { amount: 432_160 }), // 4321,62 saved as 4321,6
      ],
      DAY,
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.wrongAmount, [
      { n: 20, typed: 432_120, saved: 42_120 },
      { n: 62, typed: 432_162, saved: 432_160 },
    ]);
    assert.deepEqual(v.lost, []);
    assert.deepEqual(v.doubled, []);
    assert.deepEqual(v.strangers, []);
    assert.equal(v.landed, 4);
  });

  it("an amount no lost key explains is wrong too, found by when it was saved", () => {
    const v = judge(
      [write(0), write(1)],
      [landed(0), landed(1, { amount: 7 })],
      DAY,
    );
    assert.deepEqual(v.wrongAmount, [{ n: 1, typed: 432_101, saved: 7 }]);
    assert.deepEqual(v.lost, []);
  });

  it("a write saved twice is doubled even when one lost a key", () => {
    const v = judge(
      [write(0), write(1)],
      [landed(0), landed(1), landed(1, { id: "b", amount: 43_201 })],
      DAY,
    );
    assert.deepEqual(v.doubled, [1]);
    assert.equal(v.ok, false);
  });

  it("a date that isn't the real day fails, past or future, its creation time wrong as well (G-5)", () => {
    const v = judge(
      [write(0), write(1), write(2)],
      [
        landed(0),
        landed(1, {
          date: "2023-06-16",
          createdAt: "2023-06-16T10:00:00.000Z",
        }),
        landed(2, {
          date: "2030-06-15",
          createdAt: "2030-06-15T10:00:00.000Z",
        }),
      ],
      DAY,
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.wrongDate, [
      { n: 1, days: [DAY], saved: "2023-06-16" },
      { n: 2, days: [DAY], saved: "2030-06-15" },
    ]);
    assert.deepEqual(v.lost, []);
    assert.deepEqual(v.strangers, []);
  });

  it("a save around midnight may carry either day", () => {
    const w = { ...write(0), days: [DAY, "2026-12-11"] };
    const tx = landed(0, { date: "2026-12-11" });
    assert.equal(judge([w], [tx], "2026-12-11").ok, true);
  });

  it("lists the figures that differ, to the cent", () => {
    assert.deepEqual(
      differences(
        { "month 2026-12": 78_565, "account a": 100 },
        { "month 2026-12": 78_564, "account b": 5 },
      ),
      [
        { name: "account a", truth: 100, seen: null },
        { name: "account b", truth: null, seen: 5 },
        { name: "month 2026-12", truth: 78_565, seen: 78_564 },
      ],
    );
  });
});

describe("a transaction dated after today", () => {
  it("fails the verdict, the automatic entries too: the clock jump's writes once the clock is back (R4)", () => {
    const entry = landed(5, {
      id: "auto",
      amount: 78_000,
      date: "2029-07-05",
      source: "automatic",
    });
    assert.deepEqual(datedAfter([landed(0), entry], DAY), [
      { amount: 78_000, date: "2029-07-05" },
    ]);
    const v = judge([write(0)], [landed(0), entry], DAY);
    assert.equal(v.ok, false);
    assert.deepEqual(v.future, [{ amount: 78_000, date: "2029-07-05" }]);
    assert.deepEqual(v.strangers, []);
  });
});

describe("the tabs", () => {
  const at = (desc: string, y: number, text = ""): UiNode => ({
    text,
    desc,
    cls: "android.view.ViewGroup",
    focused: false,
    clickable: true,
    bounds: [0, y, 100, y + 50],
  });
  it("finds a tab with a badge, never a row of that name (G-8)", () => {
    const nodes = [
      at("Comptes", 100),
      at("Comptes, 2 virements à faire", 2200),
      at("Accueil", 2200),
    ];
    assert.equal(
      findTab(nodes, "Comptes")?.desc,
      "Comptes, 2 virements à faire",
    );
    assert.equal(findTab(nodes, "Accueil")?.desc, "Accueil");
    assert.equal(
      findTab([at("Compte courant, solde 1 euro", 900)], "Comptes"),
      null,
    );
    assert.equal(outboxSettled([nodes[1] as UiNode]), true);
  });
});

describe("the figures the apps show, read to the cent", () => {
  it("reads a spoken amount, sign and centimes included", () => {
    assert.equal(centsFromSpoken("solde 1234 euros 56."), 123_456);
    assert.equal(centsFromSpoken("solde 1234 euros."), 123_400);
    assert.equal(centsFromSpoken("solde moins 48 euros 05"), -4_805);
    assert.equal(centsFromSpoken("50 centimes"), 50);
    assert.equal(centsFromSpoken("1 euro"), 100);
    assert.equal(centsFromSpoken("0 euro"), 0);
    assert.equal(centsFromSpoken("rien"), null);
  });

  const rows = [
    { key: "account Compte courant", kind: "account", name: "Compte courant" },
    { key: "account Livret A", kind: "account", name: "Livret A" },
    { key: "pot Voyage", kind: "pot", name: "Voyage" },
    { key: "loan Prêt auto", kind: "loan", name: "Prêt auto" },
  ] as const;
  it("reads current account, savings and debt rows without the timeline or monthly amounts", () => {
    assert.deepEqual(
      rowFigures(
        [
          "Compte courant, moins 145562 euros 18. Ouvrir le compte",
          "Compte courant, jour par jour, 10 euros",
          "Épargne, Livret A, 6200 euros. Ouvrir le compte",
          "Poche Voyage, 1800 euros sur 3000 euros",
          "Prêt auto, reste 3240 euros à payer, fini en mars 2028",
        ],
        rows,
      ),
      {
        "account Compte courant": -14556218,
        "account Livret A": 620000,
        "pot Voyage": 180000,
        "loan Prêt auto": 324000,
      },
    );
  });
  const labels = [
    "Compte courant, compte par défaut, solde 1234 euros 56.",
    "Livret A, épargne, 2 poches, solde 1234 euros 10.",
    "Poche Voyage, 850 euros, objectif 1200 euros en juin.",
    "Prêt auto, reste à payer 3240 euros, 216 euros par mois, fin en mars 2028.",
    "Reste à dépenser 507 euros 85. Voir le calcul.",
  ];

  it("reads each balance from its own row, never from another row's figure", () => {
    const seen = rowFigures(labels, rows);
    assert.deepEqual(seen, {
      "account Compte courant": 123_456,
      "account Livret A": 123_410,
      "pot Voyage": 85_000,
      "loan Prêt auto": 324_000,
    });
    // The relay says Livret A = 1 234,56 €: Compte courant's figure doesn't pass for it.
    assert.deepEqual(
      differences(
        { "account Livret A": 123_456 },
        {
          "account Livret A": seen["account Livret A"] as number,
        },
      ),
      [{ name: "account Livret A", truth: 123_456, seen: 123_410 }],
    );
  });

  it("a row missing, or two rows of one name that disagree, is a difference", () => {
    const seen = rowFigures(
      [...labels, "Livret A, épargne, solde 12 euros."],
      rows,
    );
    assert.ok(Number.isNaN(seen["account Livret A"]));
    assert.equal(
      "account Absent" in
        rowFigures(labels, [
          { key: "account Absent", kind: "account", name: "Absent" },
        ]),
      false,
    );
  });

  type Heading = Parameters<typeof monthSwitcherText>[3];
  type Figure = Parameters<typeof figureView>[0];
  const rules = [{ fromMonth: "2025-01", startDay: 5 }];
  /** Home's labels for a month, as both apps build them on 13 December. */
  const home = (
    month: string,
    kind: Figure["kind"],
    cents: number,
    heading: Heading = {},
    close: unknown = null,
  ) => [
    "Mois précédent",
    monthSwitcherText(month, "2026-12-13", rules, heading).spoken,
    "Reste à dépenser",
    figureView({
      kind,
      month,
      range: { start: `${month}-05`, end: "2027-01-04" },
      figures: { forecast: cents, leftToSpend: cents },
      plannedMargin: 58_235,
      close,
      lateChange: heading?.lateChange ?? null,
      pots: [{ id: "p", name: "Voyage" }],
      pace: null,
    } as unknown as Figure).spoken,
    "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
  ];

  it("reads Home's figure for the current month, above, at and below zero", () => {
    const december = home("2026-12", "current", 50_785);
    // The words themselves, so a change of copy shows here.
    assert.deepEqual(
      december.slice(1, 4).map((s) => s.replace(/\s/g, " ")),
      [
        "Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois.",
        "Reste à dépenser",
        "Reste à dépenser, 507 euros 85. Voir le calcul.",
      ],
    );
    assert.equal(heroFigure(december, null), 50_785);
    assert.equal(heroFigure(home("2026-12", "current", 0), null), 0);
    // Short: the label carries the minus.
    assert.equal(heroFigure(home("2026-12", "current", -5215), null), -5215);
    for (const status of ["hors ligne", "hors ligne · 2 en attente", "envoi…"])
      assert.equal(
        heroFigure(home("2026-12", "current", 50_785, { status }), null),
        50_785,
      );
  });

  it("reads a past month's figure, to the cent, and only that month's", () => {
    const october = home("2026-10", "pastOpen", 41_237);
    assert.equal(heroFigure(october, "octobre"), 41_237);
    // Still on October: neither November's figure nor the current month's.
    assert.equal(heroFigure(october, "novembre"), null);
    assert.equal(heroFigure(october, null), null);
    // 49 cents off is off: no rounding to the euro.
    assert.deepEqual(
      differences(
        { "month 2026-10": 41_286 },
        { "month 2026-10": heroFigure(october, "octobre") as number },
      ),
      [{ name: "month 2026-10", truth: 41_286, seen: 41_237 }],
    );
    const november = home(
      "2026-11",
      "closed",
      12_004,
      { closed: true, lateChange: -1200 },
      {
        snapshot: { leftover: 12_004 },
        leftoverChoice: { kind: "pot", potId: "p" },
      },
    );
    assert.equal(heroFigure(november, "novembre"), 12_004);
    const august = home("2025-08", "pastOpen", -350);
    assert.equal(heroFigure(august, "août"), -350);
    // Two figures on the screen that disagree: no figure.
    assert.ok(
      Number.isNaN(
        heroFigure([...october, "Il restait 12 euros."], "octobre") as number,
      ),
    );
  });
});

describe("the reviewers' nits (wave 7b, core C3)", () => {
  const node = (text: string, desc = ""): UiNode => ({
    text,
    desc,
    cls: "android.widget.TextView",
    focused: false,
    clickable: true,
    bounds: [0, 0, 10, 10],
  });

  it("strangers are sorted as numbers, not as text", () => {
    const v = judge([], [landed(10), landed(9), landed(100), landed(2)], DAY);
    assert.deepEqual(
      v.strangers.map((t) => stressIndex(t.amount)),
      [2, 9, 10, 100],
    );
  });

  it("a write is saved only on a positive sign: Add's snackbar, never Add merely gone", () => {
    assert.equal(savedSign([]), false);
    assert.equal(savedSign([node("Accueil"), node("Décembre")]), false);
    assert.equal(
      savedSign([node("Courses : reste 13 €"), node("Annuler")]),
      true,
    );
    assert.equal(
      savedSign([
        node("Enregistrée sur le téléphone. Envoi dès que possible."),
      ]),
      true,
    );
    assert.equal(savedSign([node("Sorties : 4 € de dépassement")]), true);
    assert.equal(savedSign([node("Boulangerie enregistrée")]), true);
    assert.equal(savedSign([node("Électricité validée : 71,20 €")]), true);
  });

  it("tapAround never taps a leaving, destructive or locking control", () => {
    for (const label of [
      "Annuler",
      "Synchroniser mes appareils",
      "Verrouiller Pocket",
      "Supprimer",
      "Se déconnecter",
      "Clôturer décembre",
      "C’est fait",
      "C'est fait",
    ]) {
      assert.equal(tappable(node(label)), false, label);
      assert.equal(tappable(node("", label)), false, label);
    }
    assert.equal(tappable(node("Plan")), true);
    assert.equal(tappable({ ...node("Plan"), clickable: false }), false);
  });

  it("settled: Home shown and nothing waits to go (no en attente, envoi… or non envoyée)", () => {
    const home = [node("Accueil"), node("Comptes")];
    assert.equal(outboxSettled([]), false);
    assert.equal(outboxSettled([node("Nouvelle dépense")]), false);
    assert.equal(outboxSettled(home), true);
    for (const pending of [
      "Décembre · hors ligne · 2 en attente",
      "Décembre · envoi…",
      "Décembre · 1 non envoyée",
      "Décembre · 3 non envoyées",
    ]) {
      assert.equal(outboxSettled([...home, node(pending)]), false, pending);
    }
  });
});
