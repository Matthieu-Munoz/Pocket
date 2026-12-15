// Comptes' data for the example world on Thursday 10 December 2026, computed
// with the engine as the loader does (load-accounts.ts): tests of the views.
import {
  accountBalance,
  budgetMonthOf,
  buildMonthInput,
  type Id,
  instalmentProgress,
  liveClosedMonths,
  loanProgress,
  loanRemaining,
  potBalance,
  potTargetPace,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import type { AccountsData } from "./accounts-view";
import { leftoverMonths } from "./history";

export function seedAccountsData(): AccountsData {
  const today = W.today;
  const current = budgetMonthOf(today, W.rules);
  const input = buildMonthInput(W, current);
  const txs = W.transactions.filter((t) => !t.beforePocket && !t.deletedAt);
  const loanLines = W.lines.filter((l) => l.loanAccountId !== null);
  const accounts = W.accounts.map((a) => ({
    ...a,
    balance:
      a.kind === "loan"
        ? loanRemaining(a, txs, loanLines)
        : accountBalance(a, txs),
  }));
  const starts = new Map(W.accounts.map((a) => [a.id, a.startingDate]));
  const undone = W.pendingTransfers.filter((p) => p.doneAt === null);
  const pots = W.pots.map((p) => ({
    ...p,
    ...potBalance(p, txs, undone, starts.get(p.accountId) ?? today),
  }));
  const paces: AccountsData["paces"] = {};
  for (const pot of input.pots)
    paces[pot.id] = potTargetPace(pot, input, today);
  const loans: AccountsData["loans"] = {};
  for (const loan of accounts.filter((a) => a.kind === "loan")) {
    loans[loan.id] = loanProgress(loan, input, loan.balance, today);
  }
  const every = { ...input, lines: W.lines, transactions: txs };
  const instalments: AccountsData["instalments"] = {};
  for (const line of W.lines.filter((l) => l.instalmentCount !== null)) {
    instalments[line.id] = instalmentProgress(line, every);
  }
  const expenses: AccountsData["expenses"] = {};
  for (const p of undone) {
    const tx = txs.find((t) => t.id === p.sourceTransactionId);
    if (tx)
      expenses[tx.id as Id] = {
        description: tx.description,
        lineId: tx.lineId,
        name: tx.name,
      };
  }
  return {
    today,
    current,
    rules: W.rules,
    closed: [...liveClosedMonths(W.closes)],
    defaultAccountId: W.settings.defaultAccountId,
    accounts,
    pots,
    groups: W.groups,
    lines: W.lines,
    pending: undone,
    paces,
    loans,
    instalments,
    expenses,
    leftovers: leftoverMonths(W.pendingTransfers),
  };
}
