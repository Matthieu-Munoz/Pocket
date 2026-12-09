// A transfer in an account's or pot's _Historique_ (accounts.md § Account
// detail), once for both apps. Its first line says where the money went or
// came from (_Virement depuis Compte courant_ coming in, _Virement vers
// Voyage_ going out); its second says what it was: the savings line it
// settles, else the month's leftover it moved (_reste de novembre_, from the
// done `leftoverToPot` pending transfer whose `transferTransactionId` is this
// transfer), else, on an account, the pot on that account's side; then its
// description. It never repeats a name the first line already says, nor the
// pot's own name on that pot's detail. Pure.
import type { Id, MonthKey } from "../domain/primitives";
import { parseMonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { monthName } from "../format/dates";

/** Whose history the row is in. */
export type HistorySubject = { kind: "account" | "pot" | "loan"; id: Id };

/** A transfer's id → the closed month whose leftover it moved (a done `leftoverToPot`). */
export type LeftoverMonths = Record<Id, MonthKey>;

/** The names a transfer's lines can say. */
export type HistoryNames = {
  accounts: readonly { id: string; name: string }[];
  pots: readonly { id: string; name: string }[];
  lines: readonly { id: string; name: string }[];
};

export type TransferHistoryText = {
  primary: string;
  /** The second line's pieces, in order (joined with _, _); none: no second line. */
  secondary: string[];
};

type TransferFields = Pick<
  Transaction,
  | "id"
  | "accountId"
  | "potId"
  | "toAccountId"
  | "toPotId"
  | "lineId"
  | "description"
>;

const nameOf = (
  list: readonly { id: string; name: string }[],
  id: string | null,
) => (id === null ? null : (list.find((x) => x.id === id)?.name ?? null));

/** The transfers a month close's leftover became once _C’est fait_ (pending transfers as stored, done ones included). */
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

/** Whether the transfer comes into the subject (else it leaves it). */
function comesIn(tx: TransferFields, subject: HistorySubject): boolean {
  return subject.kind === "pot"
    ? tx.toPotId === subject.id
    : tx.toAccountId === subject.id && tx.accountId !== subject.id;
}

/** A transfer's two lines in its subject's history. */
export function transferHistoryText(
  tx: TransferFields,
  subject: HistorySubject,
  names: HistoryNames,
  leftovers: LeftoverMonths = {},
): TransferHistoryText {
  const into = comesIn(tx, subject);
  const other = into
    ? (nameOf(names.pots, tx.potId) ?? nameOf(names.accounts, tx.accountId))
    : (nameOf(names.pots, tx.toPotId) ??
      nameOf(names.accounts, tx.toAccountId));
  const primary = other
    ? `${into ? "Virement depuis" : "Virement vers"} ${other}`
    : "Virement";
  const month = leftovers[tx.id as Id];
  const sidePot =
    subject.kind === "account"
      ? nameOf(names.pots, into ? tx.toPotId : tx.potId)
      : null;
  const what =
    nameOf(names.lines, tx.lineId) ??
    (month ? `reste de ${monthName(parseMonthKey(month)[1], "long")}` : null) ??
    sidePot;
  // On a pot's own history its name says nothing more.
  const own = subject.kind === "pot" ? nameOf(names.pots, subject.id) : null;
  const secondary = [
    what === other || what === own ? null : what,
    tx.description,
  ].flatMap((text) => (text ? [text] : []));
  return { primary, secondary };
}
