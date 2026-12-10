// Test support for close.test.ts and reports.test.ts (engine-close lane,
// Phase 5). The example world keeps novembre only as its stored snapshot; this
// gives it the transactions behind docs/design/screens/month-close.md#the-example,
// so the engine can recompute it. Not exported from the engine index.
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import {
  type ExampleWorld,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import type { MonthInput } from "./types";

const A = X.accounts;
const L = X.lines;
const P = X.pots;

export const NOV = "2026-11" as MonthKey;
export const DEC = "2026-12" as MonthKey;

let seq = 0;
/** A fresh id in a range the fixture doesn't use (0b…). */
export function testId(): Id {
  seq += 1;
  return `01939a00-0000-7000-8000-0b${seq.toString(16).padStart(10, "0")}` as Id;
}

/** A live manual expense of 10 € on Compte courant dated 20 November, unless overridden. */
export function tx(
  fields: Partial<Omit<Transaction, "date">> & { date?: string },
): Transaction {
  const at = `${fields.date ?? "2026-11-20"}T18:00:00.000Z`;
  return {
    id: testId(),
    type: "expense",
    amount: 1000 as Cents,
    date: "2026-11-20" as IsoDate,
    accountId: A.compteCourant,
    countsFor: null,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    createdAt: at,
    updatedAt: at,
    ...fields,
  } as Transaction;
}

/** A live potRepay for a pot-paid expense, not done. */
export function potRepay(
  expense: Transaction,
  amount: number,
  potId: Id,
): PendingTransfer {
  return {
    id: testId(),
    kind: "potRepay",
    fromAccountId: A.livretA,
    fromPotId: potId,
    toAccountId: A.compteCourant,
    toPotId: null,
    amount: amount as Cents,
    sourceTransactionId: expense.id,
    sourceMonth: null,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
    createdAt: expense.createdAt,
    updatedAt: expense.createdAt,
  };
}

const settled = (
  lineId: Id,
  type: Transaction["type"],
  amount: number,
  date: string,
  extra: Partial<Transaction> = {},
) =>
  tx({
    lineId,
    type,
    amount: amount as Cents,
    date: date as IsoDate,
    source: "due",
    occurrenceMonth: NOV,
    ...extra,
  });

/**
 * Novembre's rows (5 nov. → 4 déc.) behind the month-close example: income,
 * bills and savings at plan except Électricité (71,20 €, left out with
 * `electricite: false`: still _à valider_), the spending lines' real figures
 * and six hors plan expenses for 512,05 €. Billets de train (pot-paid, dated
 * 1 December) is already in the world and counts for novembre at 0.
 */
export function novembreTransactions(
  opts: { electricite?: boolean } = {},
): Transaction[] {
  const savings = (lineId: Id, potId: Id, amount: number, date: string) =>
    settled(lineId, "transfer", amount, date, {
      toAccountId: A.livretA,
      toPotId: potId,
    });
  return [
    settled(L.salaire, "income", 240000, "2026-11-05"),
    settled(L.titresRestaurant, "income", 18000, "2026-11-05", {
      accountId: A.carteTitresRestaurant,
    }),
    settled(L.loyer, "expense", 78000, "2026-11-05"),
    ...(opts.electricite === false
      ? []
      : [settled(L.electricite, "expense", 7120, "2026-11-10")]),
    settled(L.pretAuto, "expense", 21600, "2026-11-10"),
    settled(L.telephone, "expense", 1599, "2026-11-12"),
    settled(L.netflix, "expense", 1349, "2026-11-15"),
    settled(L.pretEtudiant, "expense", 9500, "2026-11-15"),
    savings(L.voyage, P.voyage, 20000, "2026-11-05"),
    savings(L.epargneGenerale, P.epargneGenerale, 10000, "2026-11-05"),
    savings(L.provision, P.provision, 2917, "2026-11-28"),
    tx({
      lineId: L.courses,
      amount: 8000 as Cents,
      date: "2026-11-08" as IsoDate,
    }),
    tx({
      lineId: L.courses,
      amount: 6130 as Cents,
      date: "2026-11-22" as IsoDate,
    }),
    tx({ lineId: L.carburant, amount: 7200 as Cents }),
    tx({ lineId: L.sorties, amount: 4850 as Cents }),
    tx({ lineId: L.animaux, amount: 3890 as Cents }),
    tx({ lineId: L.cadeaux, amount: 9000 as Cents }),
    ...[20000, 12000, 9000, 5000, 3205, 2000].map((amount) =>
      tx({ amount: amount as Cents, date: "2026-11-25" as IsoDate }),
    ),
  ];
}

/**
 * The example world with novembre's rows. `reopened`: novembre's close
 * removed and the 12 € added after it left out (the world as on 5 December,
 * Électricité still to validate); otherwise novembre stays closed and the
 * 12 € is there (Électricité validated at close).
 */
export function worldWithNovembre(
  opts: { reopened: boolean; extra?: Transaction[]; drop?: Id[] } = {
    reopened: false,
  },
): ExampleWorld {
  const drop = new Set<Id>(opts.drop ?? []);
  if (opts.reopened) drop.add(X.transactions.horsPlanApresCloture);
  return {
    ...W,
    transactions: [
      ...W.transactions.filter((t) => !drop.has(t.id)),
      ...novembreTransactions({ electricite: !opts.reopened }),
      ...(opts.extra ?? []),
    ],
    closes: opts.reopened ? W.closes.filter((c) => c.month !== NOV) : W.closes,
  };
}

export function inputOf(world: ExampleWorld, month: MonthKey): MonthInput {
  return buildMonthInput(world, month);
}
