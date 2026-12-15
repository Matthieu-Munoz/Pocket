// What Comptes and its details show (accounts.md), from the stored world and
// the engine's figures the loader computed: the sections in their order,
// each row's view from `@pocket/shared`'s Comptes wording, the details'
// facts. Pure.
import {
  ACCOUNT_KIND_LABELS,
  type AccountRowView,
  type AccountWithBalance,
  accountRowView,
  type Cents,
  checkedNote,
  formatMoney,
  formatMonth,
  type Group,
  type GroupColor,
  type Id,
  type InstalmentProgress,
  type InstalmentView,
  type IsoDate,
  instalmentView,
  type Line,
  type LoanProgress,
  type LoanRowView,
  loanRowView,
  type MonthKey,
  type MonthStartRule,
  monthName,
  monthsBetween,
  nestedPotSpoken,
  type PendingRowView,
  type PendingTransfer,
  type PotPace,
  type PotTileView,
  type PotWithBalance,
  parseMonthKey,
  pendingExpenseName,
  pendingRowView,
  potTileView,
  scheduleSummary,
  spokenMoney,
  type Transaction,
  unassignedSpoken,
} from "@pocket/shared";
import type { LeftoverMonths } from "./history";

/** The account, pot or loan shown in the detail (pane or page). */
export type Selection = { kind: "account" | "pot" | "loan"; id: Id } | null;

/** What the loader reads (load-accounts.ts); serializable. */
export type AccountsData = {
  today: IsoDate;
  /** Today's budget month (`budgetMonthOf(today, rules)`): the view helpers' reference month. */
  current: MonthKey;
  rules: MonthStartRule[];
  defaultAccountId: Id | null;
  /** Every account, archived ones too (loans included), in list order. */
  accounts: AccountWithBalance[];
  /** Every pot, archived ones too, with its balance and what it owes back. */
  pots: PotWithBalance[];
  groups: Group[];
  /** Every line, archived ones too. */
  lines: Line[];
  /** Live, not done, oldest first. */
  pending: PendingTransfer[];
  /** `potTargetPace` per active pot (none before setup's start day). */
  paces: Record<Id, PotPace>;
  /** `loanProgress` per active loan. */
  loans: Record<Id, LoanProgress>;
  /** `instalmentProgress` per active instalment line. */
  instalments: Record<Id, InstalmentProgress>;
  /** The pot-paid expenses pending transfers come from. */
  expenses: Record<Id, Pick<Transaction, "description" | "lineId" | "name">>;
  /** Done leftover transfers' months (`leftoverMonths`): _reste de novembre_ in a history. */
  leftovers: LeftoverMonths;
};

export const accountHref = (id: Id) => `/accounts/${id}`;
export const potHref = (id: Id) => `/accounts/pots/${id}`;
export const loanHref = (id: Id) => `/accounts/loans/${id}`;
/** Home's _Voir_ lands here (accounts.md § Entry points). */
export const PENDING_ANCHOR = "virements";

export function selectionHref(selection: NonNullable<Selection>): string {
  switch (selection.kind) {
    case "account":
      return accountHref(selection.id);
    case "pot":
      return potHref(selection.id);
    case "loan":
      return loanHref(selection.id);
  }
}

/** Pots carry no colour: their avatar sits on their savings line's group fill, Épargne's by default. */
const POT_COLOR: GroupColor = "mimosa";

/** _juillet_ within a year of `ref`, _juillet 2028_ beyond (as `@pocket/shared`'s Comptes wording). */
function monthText(month: MonthKey, ref: MonthKey): string {
  return Math.abs(monthsBetween(ref, month)) < 12
    ? monthName(parseMonthKey(month)[1], "long")
    : formatMonth(month, "long");
}

const active = <T extends { archivedAt: string | null }>(x: T) =>
  x.archivedAt === null;

/** Without the engine's figures (before setup's start day): the pot's own fields. */
export function paceOf(
  pot: PotWithBalance,
  data: Pick<AccountsData, "paces">,
): PotPace {
  return (
    data.paces[pot.id] ?? {
      monthly: 0,
      months: 0,
      targetAmount: pot.targetAmount,
      targetMonth: pot.targetMonth,
      projectedAtTarget: null,
      neededMonthly: null,
      reachedIn: null,
      fromBill: null,
    }
  );
}

export function loanProgressOf(
  loan: AccountWithBalance,
  data: AccountsData,
): LoanProgress {
  return (
    data.loans[loan.id] ?? {
      lineId: null,
      payment: null,
      dueDay: null,
      endMonth: null,
      made: null,
      total: null,
      remainingPayments: null,
      projectedEnd: null,
      paidOff: loan.balance <= 0,
    }
  );
}

const nameOf = (
  list: readonly { id: string; name: string }[],
  id: string | null,
) => (id === null ? null : (list.find((x) => x.id === id)?.name ?? null));

/** The group colour of a pot's savings line (its avatar's fill). */
export function potColor(
  pot: { id: Id },
  data: Pick<AccountsData, "lines" | "groups">,
): GroupColor {
  const line = data.lines.find(
    (l) => l.kind === "savings" && l.potId === pot.id && active(l),
  );
  const group = line && data.groups.find((g) => g.id === line.groupId);
  return group?.color ?? POT_COLOR;
}

/** The colour of the group a line is in (a loan's bar, an instalment's segments). */
function lineColor(lineId: Id | null, data: AccountsData): GroupColor | null {
  const line = data.lines.find((l) => l.id === lineId);
  return data.groups.find((g) => g.id === line?.groupId)?.color ?? null;
}

// ---- pending transfers ----

/** A pending row's avatar: the pot's icon on its fill, or the account's. */
export type PendingAvatar =
  | { kind: "pot"; icon: string; color: GroupColor }
  | { kind: "account"; account: AccountWithBalance["kind"] };

/**
 * What a pending transfer looks like wherever it is settled: Comptes' row
 * and, with one transfer, Home's banner (owner round 2, item 9).
 */
export type PendingLook = {
  transfer: PendingTransfer;
  view: PendingRowView;
  /** The source's avatar. */
  avatar: PendingAvatar;
  /** The destination's avatar, after the arrow (round 2, item 9). */
  target: PendingAvatar;
};

export type PendingItem = PendingLook & {
  /** The pot it draws on, for the amount's limit (`available + its own amount`). */
  pot: PotWithBalance | null;
  /** The pot-paid expense's amount, a `potRepay`'s ceiling. */
  expenseAmount: Cents | null;
};

/**
 * The part of the stored world a pending transfer's row reads (Comptes has
 * all of it; Home loads it for the banner's one transfer).
 */
export type PendingWorld = Pick<
  AccountsData,
  "current" | "lines" | "groups" | "expenses"
> & {
  accounts: readonly Pick<AccountWithBalance, "id" | "name" | "kind">[];
  pots: readonly { id: Id; name: string; icon: string }[];
};

/**
 * The words a pending transfer's row needs: the pot, the other side, the
 * expense (its detail's name) and what the row's why calls it
 * (`pendingExpenseName`: its name, description or line), null when none.
 */
export function pendingNames(
  p: PendingTransfer,
  data: PendingWorld,
): {
  pot: string;
  account: string;
  expense: string | null;
  forExpense: string | null;
} {
  const potId = p.fromPotId ?? p.toPotId;
  const otherAccount = p.fromPotId !== null ? p.toAccountId : p.fromAccountId;
  const source =
    p.sourceTransactionId === null
      ? null
      : data.expenses[p.sourceTransactionId];
  const expense = source
    ? (source.description ??
      nameOf(data.lines, source.lineId) ??
      source.name ??
      "Hors plan")
    : null;
  return {
    pot: nameOf(data.pots, potId) ?? "",
    account: nameOf(data.accounts, otherAccount) ?? "",
    expense,
    forExpense: pendingExpenseName(
      source,
      source ? nameOf(data.lines, source.lineId) : null,
    ),
  };
}

/** A pending transfer's row view and its two avatars, source → destination. */
export function pendingLook(
  p: PendingTransfer,
  data: PendingWorld,
): PendingLook {
  const potId = p.fromPotId ?? p.toPotId;
  const pot = data.pots.find((x) => x.id === potId) ?? null;
  const accountAvatar = (id: Id): PendingAvatar => ({
    kind: "account",
    account: data.accounts.find((a) => a.id === id)?.kind ?? "current",
  });
  const potAvatar: PendingAvatar | null = pot
    ? { kind: "pot", icon: pot.icon, color: potColor(pot, data) }
    : null;
  return {
    transfer: p,
    view: pendingRowView(p, pendingNames(p, data), data.current),
    avatar:
      p.fromPotId !== null && potAvatar
        ? potAvatar
        : accountAvatar(p.fromAccountId),
    target:
      p.toPotId !== null && potAvatar
        ? potAvatar
        : accountAvatar(p.toAccountId),
  };
}

export function pendingItem(
  p: PendingTransfer,
  data: AccountsData,
  expenseAmount: Cents | null = null,
): PendingItem {
  const pot =
    p.fromPotId === null
      ? null
      : (data.pots.find((x) => x.id === p.fromPotId) ?? null);
  return { ...pendingLook(p, data), pot, expenseAmount };
}

// ---- Comptes ----

export type AccountItem = {
  account: AccountWithBalance;
  view: AccountRowView;
  href: string;
};
export type PotItem = {
  pot: PotWithBalance;
  view: PotTileView;
  color: GroupColor;
  href: string;
  /**
   * Nested under its account (pocket-components § Account row, Nested
   * pots): the tile's label with the account, _Poche Voyage, dans Livret A,
   * 1800 euros, …_
   */
  nestedSpoken: string;
};
/** What a savings account holds outside its pots (ink, no avatar). */
export type Unassigned = {
  amount: Cents;
  /**
   * The pots hold more than the account (Phase 7, audit item 14): the row is
   * the sentence _Les poches dépassent le solde de 20 €._, no figure on
   * the amount column; null otherwise.
   */
  excess: string | null;
  /** _Non attribué, 203 euros 32._, or the sentence. */
  spoken: string;
};
/**
 * An account on Comptes with its parts (accounts.md § Android layout, A1):
 * its pots in its order, then _Non attribué_ when it holds money outside
 * them, so the rows add up to its balance.
 */
export type ComptesAccount = AccountItem & {
  pots: PotItem[];
  /** Null without a pot, or when the pots hold the whole balance. */
  unassigned: Unassigned | null;
};
export type LoanItem = {
  loan: AccountWithBalance;
  view: LoanRowView;
  color: GroupColor | null;
  href: string;
};
export type InstalmentItem = {
  line: Line;
  view: InstalmentView;
  color: GroupColor | null;
  /** Its line in Plan, whose editor shows the full progress. */
  href: string;
};

export type ComptesView = {
  pending: PendingItem[];
  /** The accounts, each with its pots nested (no _Poches_ section). */
  accounts: ComptesAccount[];
  /** Any pot on the page: _Créer une poche_ follows _Ajouter un compte_. */
  hasPots: boolean;
  /**
   * No pot at all: the savings account the empty state sits under
   * (_Pas encore de poche_ with _Créer une poche_); null with pots, or
   * without a savings account (the empty state then closes the list).
   */
  emptyPotsUnder: Id | null;
  /** Savings accounts a pot can be created in. */
  canCreatePot: boolean;
  loans: LoanItem[];
  instalments: InstalmentItem[];
  /** No loan: the _Prêts_ section is hidden and _Ajouter un prêt_ moves to the overflow. */
  hasLoans: boolean;
};

export function accountItem(
  account: AccountWithBalance,
  data: Pick<AccountsData, "defaultAccountId"> & {
    pots: readonly { accountId: Id; archivedAt: string | null }[];
  },
): AccountItem {
  return {
    account,
    view: accountRowView(account, {
      isDefault: account.id === data.defaultAccountId,
      potCount: data.pots.filter((p) => p.accountId === account.id && active(p))
        .length,
    }),
    href: accountHref(account.id),
  };
}

/** The part of the stored world a pot's row reads (Comptes, setup step 3). */
export type PotWorld = Pick<
  AccountsData,
  "current" | "paces" | "lines" | "groups"
> & { accounts: readonly { id: Id; name: string }[] };

export function potItem(pot: PotWithBalance, data: PotWorld): PotItem {
  const account = nameOf(data.accounts, pot.accountId) ?? "";
  const view = potTileView(pot, paceOf(pot, data), account, {
    current: data.current,
  });
  return {
    pot,
    view,
    color: potColor(pot, data),
    href: potHref(pot.id),
    nestedSpoken: nestedPotSpoken(view),
  };
}

/** _Non attribué_ under an account's pots: null when there is none to show. */
export function unassignedOf(
  account: { balance: Cents },
  pots: readonly { balance: Cents }[],
): Unassigned | null {
  if (pots.length === 0) return null;
  const amount = account.balance - pots.reduce((sum, p) => sum + p.balance, 0);
  if (amount === 0) return null;
  if (amount < 0) {
    return {
      amount,
      excess: `Les poches dépassent le solde de ${formatMoney(-amount as Cents)}.`,
      spoken: `Les poches dépassent le solde de ${spokenMoney(-amount as Cents)}.`,
    };
  }
  return {
    amount,
    excess: null,
    spoken: unassignedSpoken(amount),
  };
}

export function loanItem(
  loan: AccountWithBalance,
  data: AccountsData,
): LoanItem {
  const progress = loanProgressOf(loan, data);
  return {
    loan,
    view: loanRowView(loan, progress, data.current),
    color: lineColor(progress.lineId, data),
    href: loanHref(loan.id),
  };
}

/**
 * Comptes in its order (accounts.md § Android layout): pending, accounts
 * with their pots nested, loans.
 */
export function comptesView(
  data: AccountsData,
  pending: readonly PendingTransfer[] = data.pending,
): ComptesView {
  const accounts = data.accounts.filter((a) => a.kind !== "loan" && active(a));
  const loans = data.accounts.filter((a) => a.kind === "loan" && active(a));
  const pots = data.pots.filter(
    (p) =>
      active(p) &&
      // Its account archived: the pot goes with it.
      accounts.some((a) => a.id === p.accountId),
  );
  const instalments = data.lines.filter(
    (l) =>
      active(l) &&
      l.instalmentCount !== null &&
      data.instalments[l.id] !== undefined,
  );
  const loanItems = loans.map((loan) => loanItem(loan, data));
  const firstSavings = accounts.find((a) => a.kind === "savings");
  return {
    pending: pending.map((p) => pendingItem(p, data)),
    accounts: accounts.map((a) => {
      const inside = pots.filter((p) => p.accountId === a.id);
      return {
        ...accountItem(a, data),
        pots: inside.map((p) => potItem(p, data)),
        unassigned: unassignedOf(a, inside),
      };
    }),
    hasPots: pots.length > 0,
    emptyPotsUnder: pots.length === 0 && firstSavings ? firstSavings.id : null,
    canCreatePot: firstSavings !== undefined,
    loans: loanItems,
    instalments: instalments.map((line) => {
      const progress = data.instalments[line.id] as InstalmentProgress;
      return {
        line,
        view: instalmentView(progress, line.name, "full", {
          current: data.current,
        }),
        color: lineColor(line.id, data),
        href: `/plan?line=${line.id}`,
      };
    }),
    hasLoans: loanItems.length > 0,
  };
}

// ---- details ----

export type AccountDetail = {
  item: AccountItem;
  /** _Compte épargne_. */
  kind: string;
  /** _Vérifié le 10 déc._ */
  checked: string | null;
  /** Savings accounts: _Dans ce compte_, its pots then _Non attribué_. */
  inside: {
    pots: PotItem[];
    /** The account's balance not in a pot (ink, no avatar). */
    unassigned: Cents;
  } | null;
};

export function accountDetail(
  data: AccountsData,
  id: Id,
): AccountDetail | null {
  const account = data.accounts.find((a) => a.id === id && a.kind !== "loan");
  if (!account) return null;
  const pots = data.pots.filter((p) => p.accountId === id && active(p));
  return {
    item: accountItem(account, data),
    kind: ACCOUNT_KIND_LABELS[account.kind],
    checked: checkedNote(account.checkedOn),
    inside:
      account.kind === "savings" && pots.length > 0
        ? {
            pots: pots.map((p) => potItem(p, data)),
            unassigned:
              account.balance - pots.reduce((sum, p) => sum + p.balance, 0),
          }
        : null,
  };
}

export type FeedingLine = {
  line: Line;
  /** _200 € par mois_ (pencil). */
  amount: string;
  /** _Tous les mois, versé le 5_. */
  meta: string;
  color: GroupColor;
  icon: string;
};

export type PotDetail = {
  item: PotItem;
  /** Pending transfers in or out of this pot. */
  pending: PendingItem[];
  /** _Alimentée par_: its savings lines. */
  fedBy: FeedingLine[];
  /** _Sert à payer_: the bills it pays (a set-aside pot). */
  pays: { line: Line; text: string }[];
  /** _Changer l’épargne_ opens this savings line's editor. */
  savingsLineId: Id | null;
};

export function potDetail(
  data: AccountsData,
  id: Id,
  pending: readonly PendingTransfer[] = data.pending,
): PotDetail | null {
  const pot = data.pots.find((p) => p.id === id && active(p));
  if (!pot) return null;
  const item = potItem(pot, data);
  const pace = paceOf(pot, data);
  const ctx = { month: data.current, current: data.current };
  const fedBy = data.lines
    .filter((l) => l.kind === "savings" && l.potId === id && active(l))
    .map((line) => {
      const group = data.groups.find((g) => g.id === line.groupId);
      return {
        line,
        amount: `${formatMoney(line.amount)} par mois`,
        meta: scheduleSummary(line, ctx),
        color: group?.color ?? POT_COLOR,
        icon: group?.icon ?? "savings",
      };
    });
  const pays = data.lines
    .filter((l) => l.kind === "bill" && l.paidFromPotId === id && active(l))
    .map((line) => {
      const next =
        pace.fromBill === line.id &&
        pace.targetAmount !== null &&
        pace.targetMonth !== null
          ? `, ${formatMoney(pace.targetAmount)} en ${monthText(pace.targetMonth, data.current)}`
          : "";
      return { line, text: `${line.name}${next}` };
    });
  return {
    item,
    pending: pending
      .filter((p) => p.fromPotId === id || p.toPotId === id)
      .map((p) => pendingItem(p, data)),
    fedBy,
    pays,
    savingsLineId: fedBy[0]?.line.id ?? null,
  };
}

export type LoanDetail = {
  item: LoanItem;
  /** _Modifier la mensualité_ opens this bill line's editor. */
  lineId: Id | null;
  checked: string | null;
};

export function loanDetail(data: AccountsData, id: Id): LoanDetail | null {
  const loan = data.accounts.find(
    (a) => a.id === id && a.kind === "loan" && active(a),
  );
  if (!loan) return null;
  const item = loanItem(loan, data);
  return {
    item,
    lineId:
      loanProgressOf(loan, data).lineId ??
      data.lines.find((l) => l.loanAccountId === id && active(l))?.id ??
      null,
    checked: checkedNote(loan.checkedOn),
  };
}
