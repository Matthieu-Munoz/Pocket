// What waits in the pocket's mouth (docs/design/screens/home.md § What waits;
// pocket-objects.md § Slip; 09-content.md § Home, Slips).
import { describe, expect, it } from "vitest";
import type { DueItem } from "../../api/months";
import type { Id, IsoDate, MonthKey } from "../../domain/primitives";
import {
  type SlipInput,
  slipChoices,
  slipsView,
  transferAmountSheet,
} from "./slips";

const id = (n: number) =>
  `0193a5b2-7c00-7000-8000-${String(n).padStart(12, "0")}` as Id;
const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
/** Amounts use no-break spaces; the tests compare with plain ones. */
const plain = (s: string | null | undefined) =>
  s?.replace(/[\u00a0\u202f]/g, " ");

const ELEC = id(1);
const GAZ = id(2);
const bill = (over: Partial<DueItem> = {}): DueItem => ({
  lineId: ELEC,
  kind: "bill",
  month: m("2026-12"),
  dueDate: d("2026-12-10"),
  planned: 6800,
  actual: null,
  status: "due",
  automatic: false,
  transactionId: null,
  ...over,
});
const names = [
  { id: ELEC, name: "Électricité" },
  { id: GAZ, name: "Gaz" },
];
const repay = {
  id: id(10),
  kind: "potRepay" as const,
  amount: 18000,
  pot: "Voyage",
  out: true,
  expense: "Billets de train",
  month: m("2026-11"),
  since: d("2026-12-01"),
};
const ALL_TIPS = ["figure", "colour", "purchase"] as const;

const nothing: SlipInput = {
  kind: "current",
  month: m("2026-12"),
  monthOver: false,
  today: d("2026-12-10"),
  forecast: 50785,
  restart: false,
  due: [],
  lines: names,
  monthToClose: null,
  checkIn: null,
  transfers: [],
  sync: null,
  tipsSeen: ALL_TIPS,
  mouse: false,
  later: [],
};
const everything: SlipInput = {
  ...nothing,
  forecast: -5215,
  restart: true,
  due: [bill()],
  monthToClose: m("2026-11"),
  checkIn: { week: d("2026-12-07"), spent: 18900, unplanned: 3 },
  transfers: [repay],
  sync: { words: true, unsent: 3, expired: true },
  tipsSeen: [],
};
const slips = (over: Partial<SlipInput> = {}) =>
  slipsView({ ...nothing, ...over });
const only = (over: Partial<SlipInput>) => {
  const { all, front } = slips(over);
  expect(all).toHaveLength(1);
  if (!front) throw new Error("no slip");
  return {
    ...front,
    title: plain(front.title),
    detail: plain(front.detail),
    spoken: plain(front.spoken),
  };
};

describe("which slips wait", () => {
  it("everything at once, in home.md's order", () => {
    expect(slipsView(everything).all.map((s) => s.key)).toEqual([
      "words",
      "unsent",
      "session",
      "restart",
      "short",
      "due",
      "tip",
      "close",
      "checkin",
      "transfer",
    ]);
  });

  it("nothing waiting: no slip", () => {
    expect(slips()).toEqual({ front: null, behind: [], rest: 0, all: [] });
  });

  it("with sync off, the first three don't exist", () => {
    const { all } = slipsView({ ...everything, sync: null });
    expect(all[0]?.key).toBe("restart");
  });

  it("the oldest bill first; not one that logs itself, nor one still to come", () => {
    const { all } = slips({
      due: [
        bill(),
        bill({ lineId: GAZ, dueDate: d("2026-12-08") }),
        bill({ automatic: true }),
        bill({ dueDate: d("2026-12-12"), status: "upcoming" }),
        bill({ status: "settled" }),
        bill({ status: "skipped" }),
      ],
    });
    expect(all.map((s) => s.title)).toEqual(["Gaz", "Électricité"]);
  });

  it("one tip at a time, after a short month and bills, before the rest", () => {
    const tips = (tipsSeen: SlipInput["tipsSeen"]) =>
      slips({
        tipsSeen,
        forecast: -100,
        due: [bill()],
        transfers: [repay],
      }).all;
    expect(tips([]).map((s) => s.key)).toEqual([
      "short",
      "due",
      "tip",
      "transfer",
    ]);
    expect(tips([])[2]?.title).toBe("Voici ton reste");
    expect(tips(["figure"])[2]?.title).toBe("La couleur, c’est ce qu’il reste");
    expect(plain(tips(["figure", "colour"])[2]?.title)).toBe(
      "Envie d’un achat ?",
    );
    expect(tips(ALL_TIPS).map((s) => s.key)).not.toContain("tip");
  });

  it("a month is short below zero only", () => {
    expect(slips({ forecast: 0 }).all).toEqual([]);
    expect(slips({ forecast: -1 }).all.map((s) => s.key)).toEqual(["short"]);
  });

  it("none for a future or closed month", () => {
    for (const kind of ["future", "closed"] as const) {
      expect(slipsView({ ...everything, kind }).all).toEqual([]);
    }
  });

  it("only the close slip for a past month still open, once it is over", () => {
    const past = {
      ...everything,
      kind: "pastOpen" as const,
      month: m("2026-11"),
      monthOver: true,
    };
    expect(slipsView(past).all.map((s) => s.key)).toEqual(["close"]);
    expect(slipsView({ ...past, monthOver: false }).all).toEqual([]);
  });

  it("_Plus tard_ hides only the slips that allow it", () => {
    const all = slipsView(everything).all.map((s) => s.id);
    const left = slipsView({ ...everything, later: all }).all;
    expect(left.map((s) => s.key)).toEqual([
      "words",
      "unsent",
      "session",
      "short",
      "due",
      "tip",
      "transfer",
    ]);
  });

  it("_Plus tard_ on one month or week doesn't hide the next one", () => {
    const { all } = slips({ monthToClose: m("2026-11") });
    const later = all.map((s) => s.id);
    expect(slips({ monthToClose: m("2026-11"), later }).all).toEqual([]);
    expect(slips({ monthToClose: m("2026-12"), later }).all).toHaveLength(1);
  });

  it("every slip has its own id", () => {
    const { all } = slipsView({
      ...everything,
      due: [bill(), bill({ month: m("2026-11") }), bill({ lineId: GAZ })],
      transfers: [repay, { ...repay, id: id(11) }],
    });
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  });
});

describe("how many show", () => {
  const transfers = (n: number) =>
    slips({
      transfers: Array.from({ length: n }, (_, i) => ({
        ...repay,
        id: id(20 + i),
      })),
    });

  it.each([
    [1, 0, 0],
    [2, 1, 0],
    [3, 2, 0],
    // From the fourth, the last place is the count: _et 2 autres_.
    [4, 1, 2],
    [5, 1, 3],
  ])("%i waiting: %i named behind, %i counted", (n, behind, rest) => {
    const view = transfers(n);
    expect(view.behind).toHaveLength(behind);
    expect(view.rest).toBe(rest);
    expect(view.all).toHaveLength(n);
    expect(view.front).toBe(view.all[0]);
    expect(1 + view.behind.length + view.rest).toBe(n);
  });
});

describe("the words of each slip", () => {
  const sync = { words: false, unsent: 0, expired: false };

  it("the 12 words", () => {
    expect(only({ sync: { ...sync, words: true } })).toMatchObject({
      title: "Note tes 12 mots",
      detail: "Ils ouvrent ton budget ailleurs",
      button: "Les noter",
      more: {
        text: "Sans eux, un téléphone perdu emporte ton budget.",
        choices: [],
      },
      action: { kind: "words" },
    });
  });

  it("operations not sent", () => {
    expect(only({ sync: { ...sync, unsent: 3 } })).toMatchObject({
      title: "3 modifications pas envoyées",
      detail: "Elles sont gardées ici",
      button: "Réessayer",
      more: { opens: "unsent" },
      action: { kind: "retry" },
    });
    expect(only({ sync: { ...sync, unsent: 1 } })).toMatchObject({
      title: "1 modification pas envoyée",
      detail: "Elle est gardée ici",
    });
  });

  it("an expired session has nothing to add", () => {
    expect(only({ sync: { ...sync, expired: true } })).toMatchObject({
      title: "Reconnecte-toi",
      detail: "pour synchroniser",
      button: "Se reconnecter",
      more: null,
    });
  });

  it("the restart, put off for good", () => {
    expect(only({ restart: true })).toMatchObject({
      id: "restart",
      title: "Repartir d’aujourd’hui ?",
      detail: "Ton mois part de tes soldes",
      button: "Repartir",
      more: {
        text: "Ton mois part de ce que tu as sur tes comptes. Ton plan et tes opérations restent.",
        choices: [{ kind: "later", label: "Plus tard", forGood: true }],
      },
    });
  });

  it("a short month", () => {
    expect(only({ forecast: -5215 })).toMatchObject({
      title: "Le mois est trop juste",
      detail: "Prends sur une autre ligne",
      button: "Choisir",
      more: null,
      action: { kind: "cover", amount: 5215 },
    });
  });

  it("a bill: today, then its day once passed", () => {
    expect(only({ due: [bill()] })).toMatchObject({
      title: "Électricité",
      detail: "68 € aujourd’hui",
      button: "Valider",
      spoken: "Valider Électricité",
      more: {
        choices: [
          { kind: "edit", label: "Modifier" },
          { kind: "skip", label: "Pas ce mois-ci" },
        ],
      },
      action: {
        kind: "validate",
        lineId: ELEC,
        month: "2026-12",
        amount: 6800,
      },
    });
    const on = (dueDate: string, today: string, planned = 6800) =>
      only({ due: [bill({ dueDate: d(dueDate), planned })], today: d(today) })
        .detail;
    expect(on("2026-12-10", "2026-12-12")).toBe("68 € prévus le 10");
    expect(on("2026-12-01", "2026-12-12", 100)).toBe("1 € prévu le 1er");
    // A day alone would read as January's.
    expect(on("2026-12-28", "2027-01-02")).toBe("68 € prévus le 28 décembre");
  });

  it("distinguishes unresolved occurrences of the same bill in different years", () => {
    const { all } = slips({
      due: [bill(), bill({ dueDate: d("2027-12-10"), month: m("2027-12") })],
      today: d("2028-01-21"),
      month: m("2028-01"),
    });
    expect(all.map((item) => plain(item.detail))).toEqual([
      "68 € prévus le 10 décembre 2026",
      "68 € prévus le 10 décembre 2027",
    ]);
    expect(all.map((item) => plain(item.spoken))).toEqual([
      "Valider Électricité le 10 décembre 2026",
      "Valider Électricité le 10 décembre 2027",
    ]);
  });

  it("keeps the original year on a lone bill once its month comes round again", () => {
    const due = [bill({ dueDate: d("2026-12-28") })];
    expect(only({ due, today: d("2027-11-30") }).detail).toBe(
      "68 € prévus le 28 décembre",
    );
    expect(only({ due, today: d("2027-12-01") })).toMatchObject({
      detail: "68 € prévus le 28 décembre 2026",
      spoken: "Valider Électricité le 28 décembre 2026",
      action: { kind: "validate", lineId: ELEC, month: m("2026-12") },
    });
  });

  it("numbers namesakes in plan order, even after one is settled", () => {
    const lines = [
      { id: ELEC, name: "Électricité" },
      { id: GAZ, name: "Électricité" },
    ];
    const due = [bill({ lineId: GAZ }), bill({ dueDate: d("2026-12-09") })];
    const { all } = slips({ lines, due });
    expect(all.map((item) => item.title)).toEqual([
      "1 · Électricité",
      "2 · Électricité",
    ]);
    expect(all.map((item) => item.spoken)).toEqual([
      "Valider 1 · Électricité",
      "Valider 2 · Électricité",
    ]);
    expect(only({ lines, due: [bill({ lineId: GAZ })] })).toMatchObject({
      title: "2 · Électricité",
      action: { kind: "validate", lineId: GAZ, month: m("2026-12") },
    });
  });

  it("reserves existing names even when they already include a number", () => {
    const lines = [
      { id: ELEC, name: "Électricité" },
      { id: GAZ, name: "ÉLECTRICITÉ" },
      { id: id(3), name: "1 · Électricité" },
    ];
    const { all } = slips({
      lines,
      due: lines.map((line) => bill({ lineId: line.id })),
    });
    expect(all.map((item) => item.title)).toEqual([
      "2 · Électricité",
      "3 · ÉLECTRICITÉ",
      "1 · Électricité",
    ]);
  });

  it("reserves generated numbers against names with collapsed whitespace", () => {
    const lines = [
      { id: ELEC, name: "Tram" },
      { id: GAZ, name: "Tram" },
      { id: id(3), name: "1  · Tram" },
    ];
    const { all } = slips({
      lines,
      due: lines.map(({ id }) => bill({ lineId: id })),
    });
    expect(all.map((x) => x.title)).toEqual([
      "2 · Tram",
      "3 · Tram",
      "1  · Tram",
    ]);
  });

  it("a literal date in a bill name cannot duplicate a different bill's dated action", () => {
    const lines = [
      { id: ELEC, name: "Tram" },
      { id: GAZ, name: "Tram le 10 décembre 2025" },
    ];
    const due = [
      bill({ month: m("2025-12"), dueDate: d("2025-12-10") }),
      bill({ lineId: GAZ }),
    ];
    const { all } = slips({ lines, due });
    expect(all.map((x) => plain(x.spoken))).toEqual([
      "Valider Tram le 10 décembre 2025",
      "Valider Tram le 10 décembre 2025 le 10 décembre 2026",
    ]);
    expect(only({ lines, due: [bill({ lineId: GAZ })] }).spoken).toBe(
      all[1]?.spoken,
    );
  });

  it("the tips, with the mouse's own sentence", () => {
    expect(only({ tipsSeen: [] })).toMatchObject({
      detail: "Tout ce qui est prévu en est déjà retiré.",
      button: "Compris",
      more: null,
      action: { kind: "tip", tip: "figure" },
    });
    const last = { tipsSeen: ["figure", "colour"] as const };
    expect(only(last).detail).toBe(
      "Appuie longuement sur + pour le tester avant.",
    );
    expect(only({ ...last, mouse: true }).detail).toBe(
      "Survole Ajouter pour le tester avant.",
    );
  });

  it("a month to close, and the one to close before it", () => {
    expect(only({ monthToClose: m("2026-11") })).toMatchObject({
      title: "Novembre est terminé",
      detail: "Clôture-le en 10 secondes",
      button: "Clôturer",
      spoken: "Clôturer novembre",
      more: { choices: [{ kind: "later", label: "Plus tard" }] },
      action: { kind: "close", month: "2026-11" },
    });
    // Novembre shown while octobre isn't closed: octobre comes first.
    expect(
      only({
        kind: "pastOpen",
        month: m("2026-11"),
        monthOver: true,
        monthToClose: m("2026-10"),
      }),
    ).toMatchObject({
      title: "Novembre est terminé",
      detail: "Clôture d’abord octobre",
      spoken: "Clôturer octobre",
      action: { kind: "close", month: "2026-10" },
    });
  });

  it("the check-in: what to sort, else what was spent", () => {
    const checkIn = { week: d("2026-12-07"), spent: 18900, unplanned: 3 };
    expect(only({ checkIn })).toMatchObject({
      title: "Point de la semaine",
      detail: "3 dépenses à ranger",
      button: "Commencer",
      more: { choices: [{ kind: "later" }] },
      action: { kind: "checkIn", week: "2026-12-07" },
    });
    expect(only({ checkIn: { ...checkIn, unplanned: 1 } }).detail).toBe(
      "1 dépense à ranger",
    );
    expect(only({ checkIn: { ...checkIn, unplanned: 0 } }).detail).toBe(
      "189 € dépensés",
    );
  });

  it("a transfer out of a pot, with its why", () => {
    expect(only({ transfers: [repay] })).toMatchObject({
      title: "Reprendre 180 €",
      detail: "de la poche Voyage",
      button: "C’est fait",
      spoken: "C’est fait, 180 euros repris de la poche Voyage",
      more: {
        text: "Pour Billets de train, payé avec la poche. Depuis le 1er décembre.",
        choices: [{ kind: "ignore", label: "Ignorer" }],
      },
      action: { kind: "transfer", id: repay.id },
    });
    expect(only({ transfers: [{ ...repay, expense: null }] }).more?.text).toBe(
      "Depuis le 1er décembre.",
    );
  });

  it("a transfer into a pot, and one that covers a month", () => {
    const rest = {
      ...repay,
      kind: "leftoverToPot" as const,
      amount: 12640,
      out: false,
      expense: null,
      since: d("2026-12-05"),
    };
    expect(only({ transfers: [rest] })).toMatchObject({
      title: "Mettre 126,40 €",
      detail: "dans la poche Voyage",
      spoken: "C’est fait, 126 euros 40 mis dans la poche Voyage",
      more: { text: "Le reste de novembre. Depuis le 5 décembre." },
    });
    const cover = { ...rest, kind: "coverFromPot" as const, out: true };
    expect(only({ transfers: [cover] })).toMatchObject({
      title: "Reprendre 126,40 €",
      more: { text: "Pour couvrir novembre. Depuis le 5 décembre." },
    });
  });
});

describe("what a slip's detail offers", () => {
  const front = (over: Partial<SlipInput>) => {
    const slip = slips(over).front;
    if (!slip) throw new Error("no slip");
    return slip;
  };

  it("a transfer: another amount, then _Ignorer_", () => {
    expect(slipChoices(front({ transfers: [repay] }))).toEqual([
      { kind: "amount", label: "Autre montant" },
      { kind: "ignore", label: "Ignorer" },
    ]);
  });

  it("anything else: its own choices", () => {
    const close = front({ monthToClose: m("2026-11") });
    expect(slipChoices(close)).toEqual(close.more?.choices);
  });

  it("the sheet that corrects it says which transfer, and by how much", () => {
    const slip = front({ transfers: [repay] });
    const sheet = transferAmountSheet(slip, repay.amount);
    expect(sheet.title).toBe("Autre montant");
    expect(plain(sheet.note.text)).toBe("Reprendre 180 € de la poche Voyage");
    expect(sheet.note.spoken).toBe("Reprendre 180 euros de la poche Voyage");
    expect(plain(sheet.hint(15000) ?? "")).toBe("30 € de moins que prévu");
    expect(sheet.hint(repay.amount)).toBeNull();
    expect(sheet.hint(null)).toBeNull();
  });
});
