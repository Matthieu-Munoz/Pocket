// Test-only data for the data layer: a `GET bootstrap` answer built from the
// example world (today Thursday 10 December 2026), and transaction bodies.
// Imported by *.test.ts files only.
import type {
  BootstrapResponse,
  Id,
  IsoDate,
  MonthKey,
  TransactionUpsert,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";

export { X as ids };

/** A test id: `tid(1)` → `00000000-0000-7000-8000-000000000001`. */
export const tid = (n: number | string) =>
  `00000000-0000-7000-8000-${String(n).padStart(12, "0")}` as Id;
export const date = (s: string) => s as IsoDate;
export const month = (s: string) => s as MonthKey;

/** Balances from the plan (Task L1); the others keep their starting balance. */
const BALANCES: Record<Id, number> = {
  [X.accounts.compteCourant]: 148235,
  [X.accounts.livretA]: 620000,
  [X.accounts.pretAuto]: 324000,
  [X.accounts.pretEtudiant]: 123500,
};
const POT_BALANCES: Record<Id, { balance: number; owedBack: number }> = {
  [X.pots.voyage]: { balance: 180000, owedBack: 18000 },
};

/** A fresh copy each call: tests may change it. */
export function bootstrapFixture(): BootstrapResponse {
  const excluded = new Set(W.baselineExcludes);
  const bootstrap: BootstrapResponse = {
    today: W.today,
    serverTime: "2026-12-10T08:00:00.000Z",
    months: Array.from({ length: 13 }, (_, i) =>
      month(i === 0 ? "2025-12" : `2026-${String(i).padStart(2, "0")}`),
    ),
    settings: W.settings,
    rules: W.rules,
    accounts: W.accounts.map((account) => ({
      ...account,
      balance: BALANCES[account.id] ?? account.startingBalance,
    })),
    pots: W.pots.map((pot) => ({
      ...pot,
      ...(POT_BALANCES[pot.id] ?? {
        balance: pot.startingBalance,
        owedBack: 0,
      }),
    })),
    groups: W.groups,
    lines: W.lines.filter((line) => !excluded.has(line.id)),
    overrides: W.overrides,
    transactions: W.transactions.filter(
      (tx) => !(tx.lineId && excluded.has(tx.lineId)),
    ),
    tags: W.tags,
    pendingTransfers: W.pendingTransfers,
    carried: W.carried,
    closes: W.closes,
  };
  return structuredClone(bootstrap);
}

/** A 12,90 € expense on Animaux from Compte courant, today. */
export function upsertBody(
  overrides: Partial<TransactionUpsert> = {},
): TransactionUpsert {
  return {
    type: "expense",
    amount: 1290,
    date: date("2026-12-10"),
    countsFor: null,
    accountId: X.accounts.compteCourant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: X.lines.animaux,
    description: "Croquettes",
    paidFromPotId: null,
    tags: [],
    ...overrides,
  };
}
