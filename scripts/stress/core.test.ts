// node --test scripts/stress/core.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  centsFromSpoken,
  centsFromText,
  datedAfter,
  differences,
  findNode,
  heroFigure,
  judge,
  outboxSettled,
  parseUi,
  pick,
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
} from "./core.ts";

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

describe("the verdict", () => {
  it("passes when every saved write landed once and unknown ones at most once", () => {
    const v = judge(
      [
        { n: 0, cents: stressCents(0), seen: "saved" },
        { n: 1, cents: stressCents(1), seen: "unknown" },
        { n: 2, cents: stressCents(2), seen: "unknown" },
      ],
      [stressCents(0), stressCents(1), 1_200],
    );
    assert.equal(v.ok, true);
    assert.equal(v.landed, 2);
    assert.equal(v.unknownLanded, 1);
    assert.equal(v.unknownMissing, 1);
  });

  it("fails on a lost write, a doubled one, or one the run never made", () => {
    const v = judge(
      [
        { n: 0, cents: stressCents(0), seen: "saved" },
        { n: 1, cents: stressCents(1), seen: "unknown" },
      ],
      [stressCents(1), stressCents(1), stressCents(9)],
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.lost, [0]);
    assert.deepEqual(v.doubled, [1]);
    assert.deepEqual(v.strangers, [9]);
  });

  it("fails on a write the app refused that landed all the same", () => {
    const v = judge(
      [{ n: 0, cents: stressCents(0), seen: "refused" }],
      [stressCents(0)],
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.ghosts, [0]);
    assert.equal(
      judge([{ n: 0, cents: stressCents(0), seen: "refused" }], []).ok,
      true,
    );
  });

  it("lists the figures that differ, to the cent", () => {
    assert.deepEqual(
      differences(
        { "leftToSpend 2026-12": 78_565, "account a": 100 },
        { "leftToSpend 2026-12": 78_564, "account b": 5 },
      ),
      [
        { name: "account a", truth: 100, seen: null },
        { name: "account b", truth: null, seen: 5 },
        { name: "leftToSpend 2026-12", truth: 78_565, seen: 78_564 },
      ],
    );
  });
});

describe("a transaction dated after today", () => {
  it("fails the verdict: the clock jump's writes once the clock is back (R4)", () => {
    const live = [
      { amount: stressCents(0), date: "2026-12-10" },
      { amount: stressCents(1), date: "2030-06-15" },
    ];
    const future = datedAfter(live, "2026-12-10");
    assert.deepEqual(future, [{ amount: stressCents(1), date: "2030-06-15" }]);
    const v = judge(
      [
        { n: 0, cents: stressCents(0), seen: "saved" },
        { n: 1, cents: stressCents(1), seen: "saved" },
      ],
      live.map((t) => t.amount),
      future,
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.future, future);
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
  const labels = [
    "Compte courant, compte par défaut, solde 1234 euros 56.",
    "Livret A, épargne, 2 poches, solde 1234 euros 10.",
    "Poche Voyage, 850 euros, objectif 1200 euros en juin.",
    "Prêt auto, reste à payer 3240 euros, 216 euros par mois, fin en mars 2028.",
    "Reste à dépenser : 785 euros 65, jusqu’au 4 janvier.",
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

  it("reads the hero of the month shown to the cent, and only that month's", () => {
    assert.equal(heroFigure(labels, null), 78_565);
    const october = [
      "Reste à dépenser en octobre : 412 euros 37.",
      "Mois précédent",
    ];
    assert.equal(heroFigure(october, "octobre"), 41_237);
    assert.equal(heroFigure(october, "novembre"), null);
    // 49 cents off is off: no rounding to the euro.
    assert.deepEqual(
      differences(
        { "month 2026-10": 41_286 },
        { "month 2026-10": heroFigure(october, "octobre") as number },
      ),
      [{ name: "month 2026-10", truth: 41_286, seen: 41_237 }],
    );
    assert.equal(
      heroFigure(
        [
          "Reste du mois de novembre : 120 euros 04. Clôturé, envoyé à la poche Voyage.",
        ],
        "novembre",
      ),
      12_004,
    );
    assert.equal(
      heroFigure(["Reste du mois d’août : moins 3 euros 50. Clôturé."], "août"),
      -350,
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
    const v = judge(
      [],
      [stressCents(10), stressCents(9), stressCents(100), stressCents(2)],
    );
    assert.deepEqual(v.strangers, [2, 9, 10, 100]);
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
      "Synchroniser mes appareils",
      "Verrouiller Pocket",
      "Supprimer",
      "Se déconnecter",
      "Clôturer décembre",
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
