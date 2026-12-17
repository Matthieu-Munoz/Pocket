// Comptes' data from the local state: what `load-accounts.ts` reads, the
// same shapes (every account and pot with its balance, each pot's pace, each
// loan's and instalment's progress, the expenses behind pending transfers,
// the leftovers' months). Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { PotWithBalance } from "../api/pots";
import { closedMonthsOf } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  monthOf,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { budgetMonthOf, type MonthStartRule } from "../engine/calendar";
import {
  instalmentProgress,
  loanProgress,
  potTargetPace,
} from "../engine/pots";
import type {
  InstalmentProgress,
  LoanProgress,
  PotPace,
} from "../engine/types";
import type { LocalState } from "../local/types";
import { type LeftoverMonths, leftoverMonths } from "../ui/history";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { balanceInputs, withAccountBalances, withPotBalances } from "./rows";
import {
  allPendingTransfersOf,
  listGroupsOf,
  listLinesOf,
  listPendingTransfersOf,
  settingsResponseOf,
} from "./services";
import { inListOrder } from "./support";

export type AccountsBundle = {
  today: IsoDate;
  current: MonthKey;
  rules: MonthStartRule[];
  /** The months closed, not reopened: where a change of _Début du mois_ can start. */
  closed: MonthKey[];
  defaultAccountId: Id | null;
  /** Every account, archived ones too, in list order. */
  accounts: AccountWithBalance[];
  /** Every pot, archived ones too, in list order. */
  pots: PotWithBalance[];
  groups: Group[];
  lines: Line[];
  /** Still to do, oldest first. */
  pending: PendingTransfer[];
  paces: Record<Id, PotPace>;
  loans: Record<Id, LoanProgress>;
  instalments: Record<Id, InstalmentProgress>;
  /** The expense behind each pending transfer. */
  expenses: Record<
    Id,
    Pick<Transaction, "description" | "lineId" | "name" | "date" | "amount">
  >;
  leftovers: LeftoverMonths;
};

export function accountsBundle(
  state: LocalState,
  options: Parameters<typeof accountsBundleOnce>[1],
): AccountsBundle {
  return inReadScope(state, () => accountsBundleOnce(state, options));
}

// accountsBundle, outside its read scope.
function accountsBundleOnce(
  state: LocalState,
  { today }: { today: IsoDate },
): AccountsBundle {
  const { settings, rules: stored } = settingsResponseOf(state);
  const inputs = balanceInputs(state);
  const accounts = withAccountBalances(
    inListOrder(state.all("account")),
    inputs,
  );
  const pots = withPotBalances(inListOrder(state.all("pot")), inputs);
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const active = listLinesOf(state).lines;
  const lines = [...active, ...listLinesOf(state, { archived: true }).lines];

  const paces: Record<Id, PotPace> = {};
  const loans: Record<Id, LoanProgress> = {};
  const instalments: Record<Id, InstalmentProgress> = {};
  if (stored.length > 0) {
    const input = monthInputWithRules(state, stored, current);
    for (const pot of input.pots) {
      if (pot.archivedAt === null)
        paces[pot.id] = potTargetPace(pot, input, today);
    }
    for (const loan of accounts) {
      if (loan.kind === "loan" && loan.archivedAt === null) {
        loans[loan.id] = loanProgress(loan, input, loan.balance, today);
      }
    }
    const every = { ...input, transactions: inputs.transactions };
    for (const line of active) {
      if (line.instalmentCount !== null)
        instalments[line.id] = instalmentProgress(line, every);
    }
  }

  const pending = listPendingTransfersOf(state).transfers;
  const sources = new Set(
    pending.flatMap((p) =>
      p.sourceTransactionId === null ? [] : [p.sourceTransactionId],
    ),
  );
  const expenses: AccountsBundle["expenses"] = {};
  for (const tx of inputs.transactions) {
    if (sources.has(tx.id)) {
      expenses[tx.id] = {
        date: tx.date,
        amount: tx.amount,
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
    closed: closedMonthsOf(state),
    defaultAccountId: settings.defaultAccountId,
    accounts,
    pots,
    groups: listGroupsOf(state),
    lines,
    pending,
    paces,
    loans,
    instalments,
    expenses,
    leftovers: leftoverMonths(allPendingTransfersOf(state)),
  };
}
