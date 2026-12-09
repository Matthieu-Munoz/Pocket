// A detail's _Historique_ (accounts.md § Account detail): the operations on
// the account, pot or loan by day, newest first, each amount signed both ways
// as the money moved for that account (_+126,40 €_ in, _−12,40 €_ out). A
// transfer reads _Virement depuis Compte courant_ coming in, _Virement vers
// Voyage_ going out, and its second line says what it was: the savings line
// it settles, the month's leftover it moved (_reste de novembre_) or the pot
// it went into or came out of. Pure.
import {
  type Cents,
  type Id,
  type MonthKey,
  monthName,
  type PendingTransfer,
  parseMonthKey,
  type SignMode,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import { dayLabel, newestFirst, relativeDay } from "@/ui/activity/days";
import {
  type ActivityWorld,
  type RowAvatar,
  rowView,
  type Segment,
  segmentsText,
} from "@/ui/activity/rows";

export type HistorySubject = { kind: "account" | "pot" | "loan"; id: Id };

/** A transfer's id → the closed month whose leftover it moved (a done `leftoverToPot`). */
export type LeftoverMonths = Record<Id, MonthKey>;

export type HistoryRow = {
  id: Id;
  avatar: RowAvatar;
  primary: string;
  /** The second line's pieces, each meta icon after its words (pocket-components § Transaction row). */
  segments: Segment[];
  /** The second line as one string. */
  secondary: string;
  cents: Cents;
  sign: SignMode;
  /** One sentence: _Virement depuis Compte courant, plus 126 euros 40, reste de novembre, lundi 7 décembre._ */
  label: string;
};

export type HistoryDay = { date: string; label: string; rows: HistoryRow[] };

const nameOf = (
  list: readonly { id: string; name: string }[],
  id: string | null,
) => (id === null ? null : (list.find((x) => x.id === id)?.name ?? null));

/** The transfers a month close's leftover became once _C’est fait_ (pending transfers as stored). */
export function leftoverMonths(
  pending: readonly PendingTransfer[],
): LeftoverMonths {
  const months: LeftoverMonths = {};
  for (const p of pending) {
    if (
      p.kind === "leftoverToPot" &&
      p.doneAt !== null &&
      p.transferTransactionId !== null &&
      p.sourceMonth !== null
    ) {
      months[p.transferTransactionId as Id] = p.sourceMonth;
    }
  }
  return months;
}

/** The amount as it moved the subject: in is +, out is −. */
export function movement(
  tx: Transaction,
  subject: HistorySubject,
): { cents: Cents; sign: SignMode } {
  const ledger = (cents: Cents) => ({ cents, sign: "ledger" as const });
  if (tx.type === "adjustment") return ledger(tx.amount);
  if (tx.type === "transfer") {
    const into =
      subject.kind === "pot"
        ? tx.toPotId === subject.id
        : tx.toAccountId === subject.id;
    const outOf =
      subject.kind === "pot"
        ? tx.potId === subject.id
        : tx.accountId === subject.id;
    // Between two pots of one account: the account doesn't move.
    if (into && outOf) return { cents: tx.amount, sign: "none" };
    return ledger(into ? tx.amount : -tx.amount);
  }
  if (tx.type === "expense") return ledger(-tx.amount);
  return ledger(tx.amount);
}

const comesIn = (tx: Transaction, subject: HistorySubject) =>
  subject.kind === "pot"
    ? tx.toPotId === subject.id
    : tx.toAccountId === subject.id && tx.accountId !== subject.id;

/** _Virement depuis Compte courant_ coming in, _Virement vers Voyage_ going out. */
function transferPrimary(
  tx: Transaction,
  subject: HistorySubject,
  world: ActivityWorld,
): { text: string; name: string | null } {
  if (comesIn(tx, subject)) {
    const from =
      nameOf(world.pots, tx.potId) ?? nameOf(world.accounts, tx.accountId);
    return { text: from ? `Virement depuis ${from}` : "Virement", name: from };
  }
  const to =
    nameOf(world.pots, tx.toPotId) ?? nameOf(world.accounts, tx.toAccountId);
  return { text: to ? `Virement vers ${to}` : "Virement", name: to };
}

/**
 * What the transfer was (accounts.md § Account detail: _…, Épargne Voyage_,
 * _…, reste de novembre_): the savings line it settles, else the leftover it
 * moved, else, on an account, the pot on its side; never the name the first
 * line or the pot's own detail already says. Then its description.
 */
function transferSecondary(
  tx: Transaction,
  subject: HistorySubject,
  world: ActivityWorld,
  leftovers: LeftoverMonths,
  said: string | null,
): Segment[] {
  const month = leftovers[tx.id as Id];
  const sidePot =
    subject.kind === "account"
      ? nameOf(world.pots, comesIn(tx, subject) ? tx.toPotId : tx.potId)
      : null;
  const what =
    nameOf(world.lines, tx.lineId) ??
    (month ? `reste de ${monthName(parseMonthKey(month)[1], "long")}` : null) ??
    sidePot;
  // On a pot's own history its name says nothing more.
  const own = subject.kind === "pot" ? nameOf(world.pots, subject.id) : null;
  const parts = [what === said || what === own ? null : what, tx.description];
  return parts.flatMap((text) => (text ? [{ text }] : []));
}

export function historyRow(
  tx: Transaction,
  subject: HistorySubject,
  world: ActivityWorld,
  leftovers: LeftoverMonths = {},
): HistoryRow {
  const view = rowView(tx, world);
  const { cents, sign } = movement(tx, subject);
  let primary = view.primary;
  let segments = view.secondary;
  if (tx.type === "transfer") {
    const title = transferPrimary(tx, subject, world);
    primary = title.text;
    segments = transferSecondary(tx, subject, world, leftovers, title.name);
  }
  const secondary = segmentsText(segments);
  // The words are said as shown; the icons are decorative.
  const spoken = [
    primary,
    spokenMoney(cents, { sign }),
    ...(secondary ? [secondary] : []),
    relativeDay(tx.date, world.today),
  ];
  return {
    id: tx.id as Id,
    avatar: view.avatar,
    primary,
    segments,
    secondary,
    cents,
    sign,
    label: `${spoken.join(", ")}.`,
  };
}

/** The rows by day, in Activity's order (newest first, as the list API sends them). */
export function historyDays(
  txs: readonly Transaction[],
  subject: HistorySubject,
  world: ActivityWorld,
  leftovers: LeftoverMonths = {},
): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (const tx of [...txs].sort(newestFirst)) {
    const last = days[days.length - 1];
    const row = historyRow(tx, subject, world, leftovers);
    if (last && last.date === tx.date) last.rows.push(row);
    else
      days.push({
        date: tx.date,
        label: dayLabel(tx.date, world.today),
        rows: [row],
      });
  }
  return days;
}
