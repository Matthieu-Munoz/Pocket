// The finish round's stress month (AUDIT/finish): the example world with
// every edge value at once, so one capture shows how the screens hold them.
//
// `stressAdditions()`: the example world plus records with new ids only, so
// a store that already holds the example world (the phone's dev seed,
// `pocket://dev/seed-local?stress=1`) takes them without a conflict:
// - Compte joint, a current account at −1 500 € with a 30-character name;
// - LDD, a savings account holding 123 456,78 € (six digits);
// - a 30-character spending line with a sliver of progress (2 € of 400 €);
// - Coiffeur spent exactly to its plan, Sorties far over (330 € for 60 €);
// - an expense with a 30-character name.
//
// `stressWorld()`: those, and the example world's own records pushed to the
// edge as well (the browser's store is seeded fresh): Compte courant
// negative, Livret A at six digits, a long account and pot name.
import type { Id, IsoDate } from "../domain/primitives";
import {
  type ExampleWorld,
  exampleWorld,
  exampleIds as X,
} from "./example-world";

const uid = (hex: string) =>
  `01939a00-0000-7000-8000-${hex.padStart(12, "0")}` as Id;

/** A deep copy (the fixtures are plain JSON data; no DOM or Node types here). */
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export const STRESS = {
  jointName: "Compte joint Banque Populaire",
  lddName: "Livret développement durable",
  lineName: "Vêtements et chaussures hiver",
  expenseName: "Abonnement magazine trimestre",
  accountName: "Carte titres-restaurant Swile+",
  potName: "Provision assurance auto 2027",
  ids: {
    joint: uid("1f1"),
    ldd: uid("1f2"),
    line: uid("4f1"),
  },
} as const;

export function stressAdditions(): ExampleWorld {
  const w: ExampleWorld = clone(exampleWorld);
  const courant = w.accounts.find((a) => a.id === X.accounts.compteCourant);
  const livret = w.accounts.find((a) => a.id === X.accounts.livretA);
  const cadeaux = w.lines.find((l) => l.id === X.lines.cadeaux);
  const template = w.transactions.find(
    (t) => t.type === "expense" && t.date === "2026-12-06" && t.lineId,
  );
  if (!courant || !livret || !cadeaux || !template)
    throw new Error("the example world changed: update stress-world.ts");
  const last = Math.max(...w.accounts.map((a) => a.sortOrder));
  w.accounts.push(
    {
      ...clone(courant),
      id: STRESS.ids.joint,
      name: STRESS.jointName,
      startingBalance: -150_000,
      sortOrder: last + 1,
    },
    {
      ...clone(livret),
      id: STRESS.ids.ldd,
      name: STRESS.lddName,
      startingBalance: 12_345_678,
      sortOrder: last + 2,
    },
  );
  w.lines.push({
    ...clone(cadeaux),
    id: STRESS.ids.line,
    name: STRESS.lineName,
    amount: 40_000,
    sortOrder: cadeaux.sortOrder + 1,
  });
  const spend = (
    hex: string,
    lineId: Id | null,
    amount: number,
    date: string,
    name: string | null = null,
  ) => {
    w.transactions.push({
      ...clone(template),
      id: uid(hex),
      lineId,
      amount,
      date: date as IsoDate,
      name,
      source: "manual",
      occurrenceMonth: null,
      accountId: X.accounts.compteCourant,
    });
  };
  spend("6f1", X.lines.coiffeur, 2_500, "2026-12-07"); // exactly full
  spend("6f2", STRESS.ids.line, 200, "2026-12-08"); // a sliver
  spend("6f3", X.lines.sorties, 25_000, "2026-12-09", "Anniversaire de Léa"); // far over
  spend("6f4", null, 1_899, "2026-12-09", STRESS.expenseName);
  return w;
}

export function stressWorld(): ExampleWorld {
  const w = stressAdditions();
  const byId = <T extends { id: Id }>(list: T[], id: Id): T => {
    const found = list.find((x) => x.id === id);
    if (!found) throw new Error(`stress-world: no ${id}`);
    return found;
  };
  const livret = byId(w.accounts, X.accounts.livretA);
  const delta = 12_345_678 - livret.startingBalance;
  livret.startingBalance = 12_345_678;
  byId(w.pots, X.pots.epargneGenerale).startingBalance += delta;
  byId(w.accounts, X.accounts.compteCourant).startingBalance = -150_000;
  byId(w.accounts, X.accounts.carteTitresRestaurant).name = STRESS.accountName;
  byId(w.pots, X.pots.provision).name = STRESS.potName;
  return w;
}
