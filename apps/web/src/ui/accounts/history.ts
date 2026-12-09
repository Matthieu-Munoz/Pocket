// A detail's _Historique_ (accounts.md § Account detail): the operations on
// the account, pot or loan by day, newest first, each amount signed both ways
// as the money moved for that account (_+126,40 €_ in, _−12,40 €_ out). A
// transfer reads _Virement depuis Compte courant_ coming in, _Virement vers
// Voyage_ going out, and its second line says what it was: the savings line
// it settles, the month's leftover it moved (_reste de novembre_) or the pot
// it went into or came out of (`transferHistoryText`, shared with Android).
// Pure.
import {
  type Cents,
  type HistorySubject,
  type Id,
  type LeftoverMonths,
  type SignMode,
  spokenMoney,
  type Transaction,
  transferHistoryText,
} from "@pocket/shared";
import { dayLabel, newestFirst, relativeDay } from "@/ui/activity/days";
import {
  type ActivityWorld,
  type RowAvatar,
  rowView,
  type Segment,
  segmentsText,
} from "@/ui/activity/rows";

export {
  type HistorySubject,
  type LeftoverMonths,
  leftoverMonths,
} from "@pocket/shared";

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
    const transfer = transferHistoryText(tx, subject, world, leftovers);
    primary = transfer.primary;
    segments = transfer.secondary.map((text) => ({ text }));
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
