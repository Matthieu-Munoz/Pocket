// What Comptes shows (accounts.md § Android layout, § States), from the
// phone's data with the queue applied: _Virements à faire_, _Comptes_ (each
// savings account with its pots nested under it and _Non attribué_, audit
// A1), _Prêts_ (loans, then instalment purchases), the overflow's items and
// the dock's badge. Pure: the wording is `@pocket/shared`'s
// (`ui/accounts.ts`), the figures the engine's, all on the current budget
// month (`budgetMonthOf(today, rules)`), never the month on screen.
import {
  ACCOUNTS_COPY,
  type AccountKind,
  type AccountRowView,
  type AccountWithBalance,
  accountRowView,
  budgetMonthOf,
  type Cents,
  type ComptesBadge,
  comptesBadge,
  formatMoney,
  type Group,
  type GroupColor,
  type Id,
  type InstalmentView,
  type IsoDate,
  instalmentProgress,
  instalmentView,
  type Line,
  type LoanProgress,
  type LoanRowView,
  loanProgress,
  loanRowView,
  type MonthInput,
  type MonthKey,
  nestedPotSpoken,
  type PendingRowView,
  type PendingTransfer,
  type PotPace,
  type PotTileView,
  pendingExpenseName,
  pendingRowView,
  potTargetPace,
  potTileView,
  type Transaction,
  unassignedSpoken,
} from "@pocket/shared";
import type { AccountsData, PotWithAvailable } from "@/data/accounts-data";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";
import { rulesOrDefault } from "../plan/plan-data";
import type { Theme } from "../theme-map";

/** Each account type's avatar icon (pocket-components § Avatars). */
export const ACCOUNT_ICONS: Record<AccountKind, string> = {
  current: "account_balance",
  savings: "savings",
  mealVoucher: "restaurant",
  cash: "payments",
  loan: "request_quote",
};

/** A pot's avatar: the pocket shape on its group's fill; an account's: a circle. */
export type AvatarLook =
  | { kind: "pot"; icon: string; color: GroupColor | null }
  | { kind: "account"; icon: string };

export type PendingItem = {
  id: Id;
  pending: PendingTransfer;
  view: PendingRowView;
  /** The source's avatar. */
  avatar: AvatarLook;
  /** The destination's avatar, after the arrow (round 2, item 9). */
  target: AvatarLook;
  /** The pot the row draws on or feeds (its detail's amount cap). */
  potId: Id | null;
};

/**
 * _Non attribué_: what a savings account holds outside its pots (ink, no
 * avatar). Pots holding more than the account: the sentence _Les poches
 * dépassent le solde de 20 €._ instead, the excess unsigned, no balance
 * (accounts.md § Pots holding more than the account, audit item 14).
 */
export type UnassignedRow = {
  cents: Cents;
  label: string;
  /** _203,32 €_ (real: cents always); null for the over sentence. */
  balance: string | null;
  /** _Non attribué, 203 euros 32._, or the sentence. */
  spoken: string;
};

export type PotItem = {
  id: Id;
  pot: PotWithAvailable;
  view: PotTileView;
  pace: PotPace;
  avatar: Extract<AvatarLook, { kind: "pot" }>;
  /** The nested row's one focus stop: the tile's label with its account (pocket-components § Account row, Nested pots). */
  spoken: string;
};

export type AccountItem = {
  id: Id;
  account: AccountWithBalance;
  view: AccountRowView;
  icon: string;
  /**
   * A savings account's pots nested under its row, in its order of pots,
   * then _Non attribué_ when it holds money outside them; null without pots.
   */
  inAccount: { pots: PotItem[]; unassigned: UnassignedRow | null } | null;
};

export type LoanItem =
  | {
      kind: "loan";
      id: Id;
      account: AccountWithBalance;
      view: LoanRowView;
      progress: LoanProgress;
      /** The bar's fill: the loan's bill-line group accent. */
      accent: GroupColor | null;
    }
  | {
      kind: "instalment";
      id: Id;
      line: Line;
      view: InstalmentView;
      accent: GroupColor | null;
    };

/** A text colour by meaning: real money ink, planned and pending pencil. */
export type Tone = "ink" | "pencil" | "muted";

/**
 * The pot tile's parts (pocket-components § Pot tile, with the phase's rule:
 * _à reprendre_ is pending, so pencil, as the detail's owed note and the
 * dashed bar segment).
 */
export const POT_TILE_TONES = {
  account: "muted",
  balance: "ink",
  pending: "pencil",
} as const satisfies Record<string, Tone>;

export function toneColor(
  theme: Pick<Theme, "pocket" | "colors">,
  tone: Tone,
): string {
  switch (tone) {
    case "ink":
      return theme.pocket.ink;
    case "pencil":
      return theme.pocket.pencil;
    case "muted":
      return theme.colors.onSurfaceVariant;
  }
}

export type ComptesMenuItem = "archived" | "addLoan";

export type ComptesModel = {
  /** The current budget month (the helpers' reference month). */
  current: MonthKey;
  pending: PendingItem[];
  /** The accounts, each savings account with its pots nested in it. */
  accounts: AccountItem[];
  /** Any pot at all (without: _Pas encore de poche_ under the list). */
  hasPots: boolean;
  /** Loans, then instalment lines (pocket-components § Loan row, Variants). */
  loans: LoanItem[];
  /** _Prêts_ shows only with a loan or an instalment purchase. */
  showLoans: boolean;
  /** The header's `more_vert`: _Comptes archivés_, and _Ajouter un prêt_ when _Prêts_ is hidden. */
  menu: ComptesMenuItem[];
  badge: ComptesBadge;
};

/** The current budget month and its engine input (rules default to the 1st before setup). */
export function currentInput(
  data: LocalData,
  today: IsoDate,
): { current: MonthKey; input: MonthInput } {
  const rules = rulesOrDefault(data.rules, today);
  const current = budgetMonthOf(today, rules);
  const withRules = { ...data, rules };
  const input = monthInputFor(withRules, current, today) ?? {
    // The cache starts later than the current month (never on a real
    // bootstrap): the plan alone still answers the pace and progress.
    month: current,
    range: { start: today, end: today, days: 1 },
    rules,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    transactions: data.transactions,
    carried: data.carried,
    pendingTransfers: data.pendingTransfers,
    pots: data.pots,
    accounts: data.accounts.map(({ balance: _b, ...a }) => a),
    closes: data.closes,
  };
  return { current, input: input as MonthInput };
}

function byId<T extends { id: Id }>(items: readonly T[]): Map<Id, T> {
  return new Map(items.map((item) => [item.id, item]));
}

/** The group a pot is drawn in: its savings line's, else the bill it pays. */
export function potGroup(
  potId: Id,
  lines: readonly Line[],
  groups: Map<Id, Group>,
): Group | null {
  const feeding =
    lines.find(
      (l) => l.kind === "savings" && l.potId === potId && l.archivedAt === null,
    ) ?? lines.find((l) => l.kind === "savings" && l.potId === potId);
  const paying = lines.find((l) => l.paidFromPotId === potId);
  const line = feeding ?? paying;
  return (line && groups.get(line.groupId)) ?? null;
}

export function potAvatar(
  pot: { id: Id; icon: string },
  lines: readonly Line[],
  groups: Map<Id, Group>,
): Extract<AvatarLook, { kind: "pot" }> {
  return {
    kind: "pot",
    icon: pot.icon,
    color: potGroup(pot.id, lines, groups)?.color ?? null,
  };
}

/**
 * What an expense is called in a pending transfer's detail: its description,
 * else its line, else its own name (owner round, item 4), else none.
 */
export function expenseName(
  tx: Transaction | undefined,
  lines: Map<Id, Line>,
): string | null {
  if (!tx) return null;
  if (tx.description) return tx.description;
  const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
  return line?.name ?? tx.name ?? null;
}

/**
 * A savings account's pots, in the order given (the account's order of pots),
 * and what it holds outside them, so the parts add up to its balance
 * (accounts.md § Data: Σ its pots + unassigned). Null for an account with no
 * pot or that isn't a savings account. The account detail's _Dans ce compte_
 * and Comptes' nested rows.
 */
export function inAccount<P extends { accountId: Id; balance: Cents }>(
  account: { id: Id; kind: AccountKind; balance: Cents },
  pots: readonly P[],
): { pots: P[]; unassigned: Cents } | null {
  if (account.kind !== "savings") return null;
  const inside = pots.filter((p) => p.accountId === account.id);
  if (inside.length === 0) return null;
  return {
    pots: inside,
    unassigned: account.balance - inside.reduce((sum, p) => sum + p.balance, 0),
  };
}

/** _Non attribué_'s row; null when nothing is outside the pots. */
function unassignedRow(cents: Cents): UnassignedRow | null {
  if (cents === 0) return null;
  if (cents < 0) {
    const excess = -cents as Cents;
    return {
      cents,
      label: ACCOUNTS_COPY.potsOver(excess),
      balance: null,
      spoken: ACCOUNTS_COPY.potsOverSpoken(excess),
    };
  }
  const label = ACCOUNTS_COPY.unassigned;
  return {
    cents,
    label,
    balance: formatMoney(cents, { centsMode: "always" }),
    spoken: unassignedSpoken(cents),
  };
}

/** The nested row's label: `@pocket/shared`'s, the same on the web. */
export { nestedPotSpoken };

/** A pending transfer as a row: the pot on either side, the account on the other. */
export function pendingItem(
  p: PendingTransfer,
  data: Pick<
    LocalData,
    "pots" | "accounts" | "lines" | "groups" | "transactions"
  >,
  current: MonthKey,
): PendingItem {
  const pots = byId(data.pots);
  const accounts = byId(data.accounts);
  const lines = byId(data.lines);
  const groups = byId(data.groups);
  const outOfPot = p.fromPotId !== null || p.toPotId === null;
  const potId = p.fromPotId ?? p.toPotId;
  const pot = potId === null ? undefined : pots.get(potId);
  const accountId = outOfPot ? p.toAccountId : p.fromAccountId;
  const account = accounts.get(accountId);
  const source = data.transactions.find((t) => t.id === p.sourceTransactionId);
  const line = source?.lineId == null ? undefined : lines.get(source.lineId);
  const view = pendingRowView(
    p,
    {
      pot: pot?.name ?? "",
      account: account?.name ?? "",
      expense: expenseName(source, lines),
      // The why's name: the expense's name, description or line (round 2, item 9).
      forExpense: pendingExpenseName(source, line?.name ?? null),
    },
    current,
  );
  // Source → destination (pocket-components § Pending transfer row).
  const accountAvatar = (id: Id): AvatarLook => ({
    kind: "account",
    icon: ACCOUNT_ICONS[accounts.get(id)?.kind ?? "current"],
  });
  const potLook = pot ? potAvatar(pot, data.lines, groups) : null;
  const avatar: AvatarLook =
    outOfPot && potLook ? potLook : accountAvatar(p.fromAccountId);
  const target: AvatarLook =
    !outOfPot && potLook ? potLook : accountAvatar(p.toAccountId);
  return { id: p.id, pending: p, view, avatar, target, potId: potId ?? null };
}

/** Setup's Poches step uses the account headers, pot rows and remainder
 * without building loan progress or a list of transfers to confirm. */
export function nestedAccountRows(
  data: LocalData,
  acc: Pick<AccountsData, "accounts" | "pots">,
  today: IsoDate,
  { current, input } = currentInput(data, today),
  groups = byId(data.groups),
): AccountItem[] {
  const accountsById = byId(data.accounts);
  const defaultId = data.settings.defaultAccountId;

  const potItem = (pot: PotWithAvailable): PotItem => {
    const pace = potTargetPace(pot, input, today);
    const view = potTileView(
      pot,
      pace,
      accountsById.get(pot.accountId)?.name ?? "",
      { current },
    );
    return {
      id: pot.id,
      pot,
      pace,
      view,
      avatar: potAvatar(pot, data.lines, groups),
      spoken: nestedPotSpoken(view),
    };
  };

  return acc.accounts.map((account): AccountItem => {
    const nested = inAccount(account, acc.pots);
    return {
      id: account.id,
      account,
      view: accountRowView(account, {
        isDefault: account.id === defaultId,
        potCount: acc.pots.filter((p) => p.accountId === account.id).length,
      }),
      icon: ACCOUNT_ICONS[account.kind],
      inAccount: nested && {
        pots: nested.pots.map(potItem),
        unassigned: unassignedRow(nested.unassigned),
      },
    };
  });
}

/** Comptes' sections from the phone's data. */
export function comptesModel(
  data: LocalData,
  acc: AccountsData,
  today: IsoDate,
): ComptesModel {
  const month = currentInput(data, today);
  const { current, input } = month;
  const groups = byId(data.groups);
  const pending = acc.pending.map((p) => pendingItem(p, data, current));
  const accounts = nestedAccountRows(data, acc, today, month, groups);

  const lineAccent = (line: Line | undefined) =>
    (line && groups.get(line.groupId)?.color) ?? null;

  const loans: LoanItem[] = acc.loans.map((loan) => {
    const progress = loanProgress(loan, input, loan.balance, today);
    const line =
      progress.lineId === null
        ? undefined
        : data.lines.find((l) => l.id === progress.lineId);
    return {
      kind: "loan",
      id: loan.id,
      account: loan,
      progress,
      view: loanRowView(loan, progress, current),
      accent: lineAccent(line),
    };
  });
  const instalments: LoanItem[] = data.lines
    .filter(
      (l) =>
        l.kind === "bill" &&
        l.instalmentCount !== null &&
        l.archivedAt === null,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((line) => ({
      kind: "instalment",
      id: line.id,
      line,
      view: instalmentView(instalmentProgress(line, input), line.name, "full", {
        current,
      }),
      accent: lineAccent(line),
    }));
  const allLoans = [...loans, ...instalments];
  const showLoans = allLoans.length > 0;

  return {
    current,
    pending,
    accounts,
    hasPots: accounts.some((a) => a.inAccount !== null),
    loans: allLoans,
    showLoans,
    menu: showLoans ? ["archived"] : ["archived", "addLoan"],
    badge: comptesBadge(acc.pending),
  };
}
