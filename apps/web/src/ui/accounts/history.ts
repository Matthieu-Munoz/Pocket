// A detail's _Historique_ (accounts.md § Account detail): the operations on
// the account, pot or loan by day, newest first, each amount signed both ways
// as the money moved for that account (_+126,40 €_ in, _−12,40 €_ out). A
// transfer reads _Virement depuis Compte courant_ coming in, _Virement vers
// Voyage_ going out. Pure.
import {
  type Cents,
  type Id,
  type SignMode,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import { dayLabel, relativeDay } from "@/ui/activity/days";
import {
  type ActivityWorld,
  type RowAvatar,
  rowView,
  segmentsText,
} from "@/ui/activity/rows";

export type HistorySubject = { kind: "account" | "pot" | "loan"; id: Id };

export type HistoryRow = {
  id: Id;
  avatar: RowAvatar;
  primary: string;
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

/** _Virement depuis Compte courant_ coming in, _Virement vers Voyage_ going out. */
function transferPrimary(
  tx: Transaction,
  subject: HistorySubject,
  world: ActivityWorld,
): string {
  const into =
    subject.kind === "pot"
      ? tx.toPotId === subject.id
      : tx.toAccountId === subject.id && tx.accountId !== subject.id;
  if (into) {
    const from =
      nameOf(world.pots, tx.potId) ?? nameOf(world.accounts, tx.accountId);
    return from ? `Virement depuis ${from}` : "Virement";
  }
  const to =
    nameOf(world.pots, tx.toPotId) ?? nameOf(world.accounts, tx.toAccountId);
  return to ? `Virement vers ${to}` : "Virement";
}

export function historyRow(
  tx: Transaction,
  subject: HistorySubject,
  world: ActivityWorld,
): HistoryRow {
  const view = rowView(tx, world);
  const { cents, sign } = movement(tx, subject);
  const primary =
    tx.type === "transfer" ? transferPrimary(tx, subject, world) : view.primary;
  const secondary =
    tx.type === "transfer"
      ? (tx.description ?? "")
      : segmentsText(view.secondary);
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
    secondary,
    cents,
    sign,
    label: `${spoken.join(", ")}.`,
  };
}

/** The rows by day, newest first, as the server sends them. */
export function historyDays(
  txs: readonly Transaction[],
  subject: HistorySubject,
  world: ActivityWorld,
): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (const tx of txs) {
    const last = days[days.length - 1];
    const row = historyRow(tx, subject, world);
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
