// What the account, pot and loan details show (accounts.md § Account detail,
// § Pot detail, § Loan detail), from the phone's data with the queue applied.
// Pure. History rows reuse Activity's row text (`rowText`) with the amount
// signed both ways for the balance shown (+ in, − out: 03-typography § Money).
import {
  ACCOUNT_KIND_LABELS,
  type AccountWithBalance,
  type Cents,
  checkedNote,
  formatMoney,
  formatMonth,
  type Id,
  type IsoDate,
  joinSegments,
  type Line,
  type LoanProgress,
  type LoanRowView,
  loanProgress,
  loanRowView,
  type MonthKey,
  monthName,
  monthsBetween,
  type PotPace,
  type PotTileView,
  parseMonthKey,
  potTargetPace,
  potTileView,
  type ScheduleSegment,
  scheduleSegments,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import type { AccountsData, PotWithAvailable } from "@/data/accounts-data";
import type { LocalData } from "@/data/view";
import { ACTIVITY_COPY } from "../activity/copy";
import {
  groupByDay,
  type RowText,
  rowContext,
  rowText,
  spokenDay,
} from "../activity/days";
import { rulesOrDefault } from "../plan/plan-data";
import {
  ACCOUNT_ICONS,
  type AvatarLook,
  currentInput,
  type PendingItem,
  pendingItem,
  potAvatar,
} from "./comptes-model";

/** History rows shown on a detail: the latest, Activity has the rest. */
export const HISTORY_MAX = 100;

export type HistoryRow = { tx: Transaction; text: RowText };
export type HistoryDay = { key: string; label: string; rows: HistoryRow[] };

/** "Virement depuis" (accounts.md § Copy: _Virement depuis Compte courant_). */
const TRANSFER_FROM = "Virement depuis";

/**
 * Days of rows, newest first, each with its signed move (`delta`, null:
 * not on this balance) and, for a transfer coming in, _Virement depuis …_.
 */
function history(
  data: LocalData,
  today: IsoDate,
  delta: (tx: Transaction) => Cents | null,
  incomingFrom?: (tx: Transaction) => string | null,
): HistoryDay[] {
  const rules = rulesOrDefault(data.rules, today);
  const ctx = rowContext({ ...data, rules }, today);
  const shown = data.transactions
    .filter((tx) => tx.deletedAt === null && delta(tx) !== null)
    .sort((a, b) =>
      a.date !== b.date
        ? b.date.localeCompare(a.date)
        : b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, HISTORY_MAX);
  return groupByDay(shown, today).map((day) => ({
    key: day.key,
    label: day.label,
    rows: day.transactions.map((tx) => {
      const base = rowText(tx, ctx, data.delivery[tx.id]);
      const cents = delta(tx) ?? 0;
      const from = incomingFrom?.(tx) ?? null;
      const primary = from ? `${TRANSFER_FROM} ${from}` : base.primary;
      return {
        tx,
        text: {
          ...base,
          primary,
          amount: { cents, sign: "ledger", neutral: false },
          spoken: `${primary}, ${spokenMoney(cents, { sign: "ledger" })}, ${spokenDay(tx.date, today)}.`,
        },
      };
    }),
  }));
}

const live = (tx: Transaction) => tx.deletedAt === null && !tx.beforePocket;

/** How a row moves an account's balance (`accountBalance`'s rule), or null. */
export function accountDelta(tx: Transaction, accountId: Id): Cents | null {
  if (!live(tx)) return null;
  let delta: Cents | null = null;
  if (tx.accountId === accountId) {
    switch (tx.type) {
      case "expense":
      case "transfer":
        delta = -tx.amount;
        break;
      default:
        delta = tx.amount;
    }
  }
  if (tx.type === "transfer" && tx.toAccountId === accountId)
    delta = (delta ?? 0) + tx.amount;
  return delta;
}

/** How a row moves a pot (`potBalance`'s rule), or null. */
export function potDelta(tx: Transaction, potId: Id): Cents | null {
  if (!live(tx)) return null;
  if (tx.type === "transfer") {
    if (tx.potId !== potId && tx.toPotId !== potId) return null;
    return (
      (tx.toPotId === potId ? tx.amount : 0) -
      (tx.potId === potId ? tx.amount : 0)
    );
  }
  if (tx.type === "adjustment" && tx.potId === potId) return tx.amount;
  return null;
}

/** A transfer's source as words: the pot it left, else its account. */
function sourceName(tx: Transaction, data: LocalData): string | null {
  if (tx.potId !== null) {
    const pot = data.pots.find((p) => p.id === tx.potId);
    if (pot) return pot.name;
  }
  return data.accounts.find((a) => a.id === tx.accountId)?.name ?? null;
}

// ---- account ----

export type InAccountPot = {
  id: Id;
  name: string;
  balance: Cents;
  /** _dont 180 € à reprendre_ (pencil). */
  owedNote: string | null;
  avatar: Extract<AvatarLook, { kind: "pot" }>;
};

export type AccountDetail = {
  account: AccountWithBalance;
  /** _Compte épargne_. */
  kindLabel: string;
  icon: string;
  isDefault: boolean;
  /** _Vérifié le 10 déc._ */
  checked: string | null;
  /** Savings accounts with pots: the pots, then _Non attribué_. */
  inAccount: { pots: InAccountPot[]; unassigned: Cents } | null;
  history: HistoryDay[];
};

export function accountDetail(
  data: LocalData,
  acc: AccountsData,
  accountId: Id,
  today: IsoDate,
): AccountDetail | null {
  const account = acc.accounts.find((a) => a.id === accountId);
  if (!account) return null;
  const groups = new Map(data.groups.map((g) => [g.id, g]));
  const pots = acc.pots.filter((p) => p.accountId === account.id);
  const owed = (p: PotWithAvailable) =>
    p.owedBack > 0 ? `dont ${formatMoney(p.owedBack)} à reprendre` : null;
  const inAccount =
    account.kind === "savings" && pots.length > 0
      ? {
          pots: pots.map((p) => ({
            id: p.id,
            name: p.name,
            balance: p.balance,
            owedNote: owed(p),
            avatar: potAvatar(p, data.lines, groups),
          })),
          unassigned:
            account.balance - pots.reduce((sum, p) => sum + p.balance, 0),
        }
      : null;
  return {
    account,
    kindLabel: ACCOUNT_KIND_LABELS[account.kind],
    icon: ACCOUNT_ICONS[account.kind],
    isDefault: account.id === data.settings.defaultAccountId,
    checked: checkedNote(acc.checkedOn[account.id] ?? null),
    inAccount,
    history: history(
      data,
      today,
      (tx) => accountDelta(tx, account.id),
      (tx) =>
        tx.type === "transfer" &&
        tx.toAccountId === account.id &&
        tx.accountId !== account.id
          ? sourceName(tx, data)
          : null,
    ),
  };
}

// ---- pot ----

export type FedByLine = {
  lineId: Id;
  name: string;
  /** _200 € par mois_ (pencil). */
  amount: string;
  /** _Tous les mois, versé le 5_ (no mode, no bounds, as the design's). */
  schedule: string;
};

export type PaysLine = {
  lineId: Id;
  name: string;
  /** _350 € en juillet_ (the bill's next occurrence), else its schedule. */
  text: string;
  /** The row's text and spoken label: _Assurance auto, 350 € en juillet_. */
  label: string;
};

export type PotDetail = {
  pot: PotWithAvailable;
  view: PotTileView;
  pace: PotPace;
  avatar: Extract<AvatarLook, { kind: "pot" }>;
  /** The pot's _virements à faire_ (out of it or into it). */
  pending: PendingItem[];
  fedBy: FedByLine[];
  pays: PaysLine[];
  history: HistoryDay[];
  current: MonthKey;
};

/** _juillet_ within a year of `ref`, _juillet 2028_ beyond (as `potTileView`). */
function monthText(month: MonthKey, ref: MonthKey): string {
  return Math.abs(monthsBetween(ref, month)) < 12
    ? monthName(parseMonthKey(month)[1], "long")
    : formatMonth(month, "long");
}

/** A schedule without the mode (_Tous les mois, versé le 5_: accounts.md § Pot detail). */
function shortSchedule(line: Line, current: MonthKey): string {
  const segments: ScheduleSegment[] = scheduleSegments(line, {
    month: current,
    current,
  }).filter((s) => s.kind !== "mode" && s.kind !== "bounds");
  return joinSegments(segments);
}

export function potDetail(
  data: LocalData,
  acc: AccountsData,
  potId: Id,
  today: IsoDate,
): PotDetail | null {
  const pot = acc.pots.find((p) => p.id === potId);
  if (!pot) return null;
  const { current, input } = currentInput(data, today);
  const groups = new Map(data.groups.map((g) => [g.id, g]));
  const pace = potTargetPace(pot, input, today);
  const account = data.accounts.find((a) => a.id === pot.accountId);
  const view = potTileView(pot, pace, account?.name ?? "", { current });
  const live = (l: Line) =>
    l.archivedAt === null && (l.endMonth === null || l.endMonth >= current);
  const fedBy = data.lines
    .filter((l) => l.kind === "savings" && l.potId === pot.id && live(l))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => ({
      lineId: l.id,
      name: l.name,
      amount: `${formatMoney(l.amount)} par mois`,
      schedule: shortSchedule(l, current),
    }));
  const pays = data.lines
    .filter((l) => l.paidFromPotId === pot.id && live(l))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => {
      const text =
        pace.fromBill === l.id &&
        pace.targetAmount !== null &&
        pace.targetMonth !== null
          ? `${formatMoney(pace.targetAmount)} en ${monthText(pace.targetMonth, current)}`
          : shortSchedule(l, current);
      return { lineId: l.id, name: l.name, text, label: `${l.name}, ${text}` };
    });
  return {
    pot,
    view,
    pace,
    avatar: potAvatar(pot, data.lines, groups),
    pending: acc.pending
      .filter((p) => p.fromPotId === pot.id || p.toPotId === pot.id)
      .map((p) => pendingItem(p, data, current)),
    fedBy,
    pays,
    history: history(
      data,
      today,
      (tx) => potDelta(tx, pot.id),
      (tx) =>
        tx.type === "transfer" && tx.toPotId === pot.id && tx.potId !== pot.id
          ? sourceName(tx, data)
          : null,
    ),
    current,
  };
}

// ---- loan ----

export type LoanDetail = {
  loan: AccountWithBalance;
  view: LoanRowView;
  progress: LoanProgress;
  /** The loan's bill line: _Modifier la mensualité_ opens it. */
  lineId: Id | null;
  checked: string | null;
  /** _Paiements_: payments on the loan's lines (−) and its adjustments. */
  payments: HistoryDay[];
};

export function loanDetail(
  data: LocalData,
  acc: AccountsData,
  loanId: Id,
  today: IsoDate,
): LoanDetail | null {
  const loan = acc.loans.find((a) => a.id === loanId);
  if (!loan) return null;
  const { current, input } = currentInput(data, today);
  const progress = loanProgress(loan, input, loan.balance);
  const lineIds = new Set(
    data.lines.filter((l) => l.loanAccountId === loan.id).map((l) => l.id),
  );
  return {
    loan,
    view: loanRowView(loan, progress, current),
    progress,
    lineId: progress.lineId,
    checked: checkedNote(acc.checkedOn[loan.id] ?? null),
    payments: history(data, today, (tx) => {
      if (!live(tx)) return null;
      if (tx.lineId !== null && lineIds.has(tx.lineId)) {
        if (tx.type === "expense") return -tx.amount;
        if (tx.type === "refund") return tx.amount;
      }
      if (tx.type === "adjustment" && tx.accountId === loan.id)
        return tx.amount;
      return null;
    }),
  };
}

/** _Ajustement de solde_ etc. come from Activity's copy: re-exported for the screens. */
export const HISTORY_COPY = ACTIVITY_COPY;
