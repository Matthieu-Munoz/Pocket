// Everything Comptes and its details read, through the services (the only
// database code). Server only.
import "server-only";
import { schema } from "@pocket/db";
import {
  budgetMonthOf,
  type Id,
  type InstalmentProgress,
  type IsoDate,
  instalmentProgress,
  type LoanProgress,
  loanProgress,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  type PotPace,
  potTargetPace,
  type Transaction,
} from "@pocket/shared";
import { io } from "next/cache";
import { listOrder } from "@/server/api";
import { getDb } from "@/server/db";
import {
  loadBalanceInputs,
  withAccountBalances,
  withPotBalances,
} from "@/server/services/balances";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { loadWithRules } from "@/server/services/months";
import { getSettingsResponse } from "@/server/services/settings";
import { listTransactions } from "@/server/services/transactions";
import {
  allPendingTransfers,
  listPendingTransfers,
} from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import type { AccountsData, Selection } from "@/ui/accounts/accounts-view";
import { leftoverMonths } from "@/ui/accounts/history";
import { newestFirst } from "@/ui/activity/days";

const { accounts, pots } = schema;

/** How many operations a detail's _Historique_ shows. */
const HISTORY_LIMIT = 200;

/**
 * The stored world for Comptes: accounts (active and archived) with their
 * balances, pots with theirs and what they owe back, the live pending
 * transfers, and the engine's figures for today's budget month: each pot's
 * pace (`potTargetPace`), each loan's progress (`loanProgress`) and each
 * instalment line's (`instalmentProgress`, over every live row: the month's
 * input holds only that month's).
 */
export async function loadAccountsData(): Promise<AccountsData> {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const db = getDb();
  const today: IsoDate = serverToday();
  const [{ settings, rules: storedRules }, groups, active, archived, inputs] =
    await Promise.all([
      getSettingsResponse(db),
      listGroups(db, {}),
      listLines(db, {}),
      listLines(db, { archived: true }),
      loadBalanceInputs(db),
    ]);
  const [accountRows, potRows, { transfers: pending }, allPending] =
    await Promise.all([
      db
        .select()
        .from(accounts)
        .orderBy(...listOrder(accounts)),
      db
        .select()
        .from(pots)
        .orderBy(...listOrder(pots)),
      listPendingTransfers(db),
      allPendingTransfers(db),
    ]);
  const [allAccounts, allPots] = await Promise.all([
    withAccountBalances(db, accountRows, inputs),
    withPotBalances(db, potRows, inputs),
  ]);
  // Before setup's start day there is no rule: calendar months, no engine.
  const rules: MonthStartRule[] =
    storedRules.length > 0
      ? storedRules
      : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current: MonthKey = budgetMonthOf(today, rules);
  const lines = [...active.lines, ...archived.lines];

  const paces: Record<Id, PotPace> = {};
  const loans: Record<Id, LoanProgress> = {};
  const instalments: Record<Id, InstalmentProgress> = {};
  if (storedRules.length > 0) {
    const input = await loadWithRules(db, storedRules, current, today);
    for (const pot of input.pots) {
      if (pot.archivedAt === null) {
        paces[pot.id] = potTargetPace(pot, input, today);
      }
    }
    for (const loan of allAccounts) {
      if (loan.kind === "loan" && loan.archivedAt === null) {
        loans[loan.id] = loanProgress(loan, input, loan.balance);
      }
    }
    const every = { ...input, transactions: inputs.transactions };
    for (const line of active.lines) {
      if (line.instalmentCount !== null) {
        instalments[line.id] = instalmentProgress(line, every);
      }
    }
  }

  // The expense each pot payment comes from, for its detail's origin.
  const sources = new Set(
    pending.flatMap((p) =>
      p.sourceTransactionId === null ? [] : [p.sourceTransactionId],
    ),
  );
  const expenses: AccountsData["expenses"] = {};
  for (const tx of inputs.transactions) {
    if (sources.has(tx.id)) {
      expenses[tx.id] = {
        description: tx.description,
        lineId: tx.lineId,
        name: tx.name,
      };
    }
  }

  return {
    today,
    current,
    rules,
    defaultAccountId: (settings.defaultAccountId ?? null) as Id | null,
    accounts: allAccounts,
    pots: allPots,
    groups,
    lines,
    pending,
    paces,
    loans,
    instalments,
    expenses,
    leftovers: leftoverMonths(allPending),
  };
}

/**
 * A detail's _Historique_ (accounts.md § Account detail, § Pot detail, §
 * Loan detail): the operations on the account (either side), on the pot
 * (in or out), or a loan's payments (its bill line's rows and the
 * adjustments on it), newest first.
 */
export async function loadHistory(
  data: AccountsData,
  selection: Selection,
): Promise<Transaction[]> {
  if (selection === null) return [];
  const db = getDb();
  const rules = data.rules;
  const list = (query: Parameters<typeof listTransactions>[1]) =>
    listTransactions(db, { ...query, limit: HISTORY_LIMIT }, rules).then(
      (r) => r.transactions,
    );
  switch (selection.kind) {
    case "account":
      return list({ accountId: [selection.id] });
    case "pot":
      return (await list({ potId: [selection.id] })).filter(
        (tx) => tx.potId === selection.id || tx.toPotId === selection.id,
      );
    case "loan": {
      const line = data.lines.find((l) => l.loanAccountId === selection.id);
      const [payments, own] = await Promise.all([
        line ? list({ lineId: [line.id] }) : Promise.resolve([]),
        list({ accountId: [selection.id] }),
      ]);
      const unique = new Map([...payments, ...own].map((tx) => [tx.id, tx]));
      return [...unique.values()].sort(newestFirst);
    }
  }
}

/** A detail's subject still exists (archived ones are read in _Comptes archivés_). */
export function selectionExists(
  data: AccountsData,
  selection: NonNullable<Selection>,
): boolean {
  switch (selection.kind) {
    case "account":
      return data.accounts.some(
        (a) =>
          a.id === selection.id && a.kind !== "loan" && a.archivedAt === null,
      );
    case "pot":
      return data.pots.some(
        (p) => p.id === selection.id && p.archivedAt === null,
      );
    case "loan":
      return data.accounts.some(
        (a) =>
          a.id === selection.id && a.kind === "loan" && a.archivedAt === null,
      );
  }
}
