import { expect, it } from "vitest";
import { addDays, type IsoDate, type MonthKey } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { accountsBundle } from "../../views/accounts";
import { transactionsOf } from "../../views/rows";
import {
  checkedDate,
  datedHistory,
  dayReading,
  upcomingView,
  visibilityChange,
} from "./account";

const state = stateFromWorld(W);
const b = accountsBundle(state, { today: W.today });
const today = W.today;
it("never blames an unchecked account and names another year only when needed", () => {
  expect(checkedDate(null, today)).toBeNull();
  expect(checkedDate(today, today)).toBe("vérifié aujourd’hui");
  expect(checkedDate(addDays(today, -1), today)).toBe("vérifié hier");
  expect(checkedDate("2026-11-29" as IsoDate, today)).toBe(
    "vérifié le 29 nov.",
  );
  expect(checkedDate("2025-11-29" as IsoDate, today)).toBe(
    "vérifié le 29 nov. 2025",
  );
});
it("reads the two points today separately, naming actual movements and planned spending", () => {
  const now = {
    day: today,
    real: true,
    balance: 148235,
    items: [],
    undated: 0,
  };
  expect(dayReading(now, today)).toMatchObject({
    title: "Aujourd’hui",
    spoken: "Aujourd’hui, 1482 euros 35",
    detail: "Aucun mouvement",
  });
  const planned = { ...now, real: false, balance: 129000, undated: -19235 };
  expect(dayReading(planned, today)).toMatchObject({
    title: "Prévu au 10 déc.",
    detail: "Dépenses du plan",
  });
  const items = [
    { id: "1", label: "Salaire", amount: 240000 },
    { id: "2", label: "Loyer", amount: -78000 },
    { id: "3", label: "Eau", amount: -2000 },
  ];
  const reading = dayReading({ ...now, day: addDays(today, -5), items }, today);
  expect(reading.title).toBe("Samedi 5 décembre");
  expect(reading.detail).toBe("Salaire +2 400 €, Loyer −780 € et 1 de plus");
  expect(reading.spoken).toContain("Eau, moins 20 euros");
  expect(
    dayReading({ ...planned, day: addDays(today, 5) }, today).spoken,
  ).toContain("Mardi 15 décembre, prévu 1290 euros");
});
it("names an undated amount only once and keeps real rows off the forecast", () => {
  const items = [{ id: "one", label: "Eau", amount: -11 }];
  const actual = { day: today, balance: 10000, real: true, items, undated: 0 };
  const end = { ...actual, real: false, balance: 9986, undated: -3 };
  const upcoming = upcomingView({ points: [actual, end], undated: -3 }, today);
  expect(upcoming?.rows.map((r) => r.amount)).toEqual([-11, -3]);
  expect(upcoming?.rows[1]).toMatchObject({
    day: null,
    label: "Dépenses du plan",
  });
  expect(upcoming?.heading).toBe("D’ici au 10 décembre");
  expect(upcomingView({ points: [actual], undated: 0 }, today)).toBeNull();
});
it("keeps the newest ten past operations with links and no duplicated date", () => {
  const rows = transactionsOf(state);
  const subject = { kind: "account" as const, id: X.accounts.compteCourant };
  const history = datedHistory(subject, rows, b);
  expect(history.more).toBe(true);
  expect(history.rows).toHaveLength(10);
  expect(history.rows[0]?.day).toBe(today);
  expect(history.rows.every((r) => rows.some((t) => t.id === r.id))).toBe(true);
  expect(history.rows.some((r) => r.dayLabel === null)).toBe(true);
  const pot = datedHistory({ kind: "pot", id: X.pots.voyage }, rows, b);
  expect(pot.rows.some((r) => r.amount === 20000)).toBe(true);
  expect(pot.rows.some((r) => r.id === X.transactions.billetsDeTrain)).toBe(
    false,
  );
});
it("offers no choice for the main account and keeps a star even with both Home lists full", () => {
  const savings = b.accounts.find((a) => a.id === X.accounts.livretA);
  const main = b.accounts.find((a) => a.id === b.defaultAccountId);
  if (!savings || !main) throw Error("missing account");
  expect(visibilityChange(main, b.defaultAccountId, [])).toBeNull();
  const off = { ...savings, starred: false };
  expect(visibilityChange(off, b.defaultAccountId, [])).toEqual({
    command: { type: "account.star", id: savings.id, body: { starred: true } },
    message: "L’accueil est plein : retire un compte d’abord",
  });
  expect(visibilityChange(off, b.defaultAccountId, [off.id])?.message).toBe(
    "Ajouté à l’accueil",
  );
  expect(
    visibilityChange({ ...off, starred: true }, b.defaultAccountId, [])
      ?.message,
  ).toBe("Retiré de l’accueil");
});

it("distinguishes leftover money from an ordinary deposit on both sides", () => {
  const rows = transactionsOf(state);
  const pot = datedHistory({ kind: "pot", id: X.pots.voyage }, rows, b);
  const savings = datedHistory(
    { kind: "account", id: X.accounts.livretA },
    rows,
    b,
  );
  expect(pot.rows[0]?.label).toBe("Reste de novembre");
  expect(pot.rows[0]?.spoken).toContain("Reste de novembre");
  expect(pot.rows[1]?.label).toBe("Depuis Compte courant");
  expect(
    savings.rows.find((r) => r.id === X.transactions.virementResteNovembre)
      ?.label,
  ).toBe("Reste de novembre, Voyage");
  expect(
    savings.rows.find((r) => r.id === X.transactions.virementVoyage)?.label,
  ).toBe("Voyage");
});

it("elides de before août in leftover history", () => {
  const august = {
    ...b,
    leftovers: {
      [X.transactions.virementResteNovembre]: "2026-08" as MonthKey,
    },
  };
  const history = datedHistory(
    { kind: "pot", id: X.pots.voyage },
    transactionsOf(state),
    august,
  );
  expect(history.rows[0]?.label).toBe("Reste d’août");
});

it("opens a planned row's line on its month, or the transfer to make (AC-46)", () => {
  const point = (items: { id: string; transfer?: true }[]) => ({
    points: [
      {
        day: addDays(today, 1),
        real: false,
        balance: 0,
        undated: 0,
        items: items.map((i) => ({ label: "x", amount: -100, ...i })),
      },
    ],
    undated: -500,
  });
  const line = X.lines.electricite;
  const id = X.pendingTransfers.voyageBilletsDeTrain;
  const rows = upcomingView(
    point([
      { id: `${line}:2027-01` },
      { id: `${line}:2027-01:pot` },
      { id, transfer: true },
    ]),
    today,
  )?.rows.map((r) => r.opens);
  expect(rows).toEqual([
    { kind: "line", id: line, month: "2027-01" },
    { kind: "line", id: line, month: "2027-01" },
    { kind: "pending", id },
    null,
  ]);
});

it("names an older purchase by its description, as Activité does", () => {
  const tx = transactionsOf(state).find((t) => t.type === "expense");
  if (!tx) throw Error("no expense");
  const main = { kind: "account" as const, id: X.accounts.compteCourant };
  const label = (over: Partial<typeof tx>) =>
    datedHistory(main, [{ ...tx, accountId: main.id, ...over }], b).rows[0]
      ?.label;
  const old = { name: null, description: "Pharmacie", lineId: null };
  expect(label(old)).toBe("Pharmacie");
  expect(label({ ...old, name: "Doliprane" })).toBe("Doliprane");
  expect(label({ ...old, description: null })).toBe("Dépense hors plan");
});
