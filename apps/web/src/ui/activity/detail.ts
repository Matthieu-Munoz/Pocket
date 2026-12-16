// The transaction detail's text (activity.md § Transaction detail): the
// subtitle under the amount, the read-only rows, and when it was added.
// Pure.
import {
  ACCOUNTS_COPY,
  countedMonthOf,
  formatDayMonth,
  type IsoDate,
  NBSP,
  type PendingTransfer,
  POCKET_TIME_ZONE,
  potPaymentLine,
  type Transaction,
  type TransactionType,
  todayIn,
} from "@pocket/shared";
import type { IconName } from "@/ui/system/icon-names";
import { transferHref } from "../accounts/comptes-links";
import { BEFORE_POCKET, monthTitle, relativeDay } from "./days";
import {
  type ActivityWorld,
  countsForOther,
  isBeforePocket,
  rowNameOf,
} from "./rows";

export const TYPE_WORDS: Record<TransactionType, string> = {
  expense: "Dépense",
  income: "Revenu",
  refund: "Remboursement",
  transfer: "Virement",
  adjustment: "Ajustement de solde",
};

/**
 * _Dépense, mardi 8 décembre_ (_hier_, _aujourd’hui_ for the last two
 * days). A named operation with no line, whose title is its own name, says
 * it is outside the plan: _Dépense hors plan, mercredi 9 décembre_
 * (_Remboursement hors plan, …_, _Revenu hors plan, …_).
 */
export function detailSubtitle(
  tx: Transaction,
  today: IsoDate,
  world?: Pick<ActivityWorld, "lines">,
): string {
  const outside = world
    ? rowNameOf(tx, world)?.lead != null &&
      !world.lines.some((l) => l.id === tx.lineId)
    : false;
  const type = outside
    ? `${TYPE_WORDS[tx.type]} hors plan`
    : TYPE_WORDS[tx.type];
  return `${type}, ${relativeDay(tx.date, today)}`;
}

/** _21:14_: the time of day in Paris. */
function parisTime(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("hour")}:${get("minute")}`;
}

/** _Ajoutée le 8 déc. à 21:14_, or _Enregistrée toute seule le 5 déc._ for an automatic entry. */
export function addedText(tx: Transaction): string {
  const at = new Date(tx.createdAt);
  const day = formatDayMonth(todayIn(POCKET_TIME_ZONE, at));
  return tx.source === "automatic"
    ? `Enregistrée toute seule le ${day}`
    : `Ajoutée le ${day} à ${parisTime(at)}`;
}

export type DetailRow = {
  icon: IconName;
  /** The row's label; null for a sentence on its own. */
  label: string | null;
  value: string;
};

/**
 * The read-only rows: _Compte_ (_De_ and _Vers_ for a transfer; _Avant
 * Pocket_ in place of an account), _Description_, _Étiquettes_, _Compte
 * pour_ only when it isn't the date's month, the pot it was paid with, and
 * the savings line a transfer settles.
 */
export function detailRows(tx: Transaction, world: ActivityWorld): DetailRow[] {
  const account = (id: string | null) =>
    world.accounts.find((a) => a.id === id)?.name ?? null;
  const pot = (id: string | null) =>
    world.pots.find((p) => p.id === id)?.name ?? null;
  const place = (accountId: string | null, potId: string | null) =>
    [account(accountId), pot(potId)].filter(Boolean).join(", ");

  const rows: DetailRow[] = [];
  // A named operation on a line is titled by its name: _Ligne_ says which
  // line, with its group's icon (the avatar shows the name's emoji).
  const line = world.lines.find((l) => l.id === tx.lineId);
  if (line && rowNameOf(tx, world)?.lead === line.name) {
    const group = world.groups.find((g) => g.id === line.groupId);
    rows.push({
      icon: (group?.icon ?? "receipt_long") as IconName,
      label: "Ligne",
      value: line.name,
    });
  }
  if (tx.type === "transfer") {
    rows.push({
      icon: tx.potId ? "savings" : "account_balance",
      label: "De",
      value: place(tx.accountId, tx.potId),
    });
    rows.push({
      icon: tx.toPotId ? "savings" : "account_balance",
      label: "Vers",
      value: place(tx.toAccountId, tx.toPotId),
    });
  } else if (tx.beforePocket) {
    rows.push({ icon: "history", label: "Compte", value: BEFORE_POCKET });
  } else {
    rows.push({
      icon: "account_balance",
      label: "Compte",
      value: place(tx.accountId, tx.type === "adjustment" ? tx.potId : null),
    });
  }
  if (!tx.beforePocket && isBeforePocket(tx, world)) {
    // On its account, and counted nowhere: the first month's balances hold it.
    rows.push({ icon: "history", label: null, value: BEFORE_POCKET });
  }
  if (tx.description) {
    rows.push({ icon: "notes", label: "Description", value: tx.description });
  }
  if (tx.tags.length > 0) {
    rows.push({ icon: "sell", label: "Étiquettes", value: tx.tags.join(", ") });
  }
  const otherMonth = countsForOther(tx, world);
  if (otherMonth) {
    rows.push({
      icon: "event_repeat",
      label: "Compte pour",
      value: monthTitle(otherMonth, world.today),
    });
  }
  const paidWith = pot(tx.paidFromPotId);
  if (paidWith) {
    rows.push({
      icon: "savings",
      label: null,
      value: `Payée avec la poche ${paidWith}`,
    });
  }
  if (tx.type === "transfer" && line) {
    const month = countedMonthOf(tx, world);
    rows.push({
      icon: "savings",
      label: null,
      value: `Épargne${NBSP}: ${line.name}, ${monthTitle(month, world.today).toLowerCase()}`,
    });
  }
  return rows;
}

/** Where Comptes lists the pending transfers (Home's _Voir_ goes there too). */
export const PENDING_HREF = transferHref();

export type PendingNote = {
  /** The pending transfer. */
  id: string;
  /** Pencil: _180 € à reprendre de la poche Voyage_. */
  text: string;
  href: string;
  /** _Voir le virement à faire_. */
  action: string;
};

/**
 * A pot-paid expense's pending transfer while it waits (activity.md
 * § Transaction detail): _180 € à reprendre de la poche Voyage_ and the way
 * to it on Comptes. Null once done or deleted, or for any other operation.
 */
export function pendingNote(
  tx: Transaction,
  pending: readonly PendingTransfer[],
  world: Pick<ActivityWorld, "pots">,
): PendingNote | null {
  if (tx.paidFromPotId === null) return null;
  const repay = pending.find(
    (p) =>
      p.kind === "potRepay" &&
      p.sourceTransactionId === tx.id &&
      p.doneAt === null &&
      p.deletedAt === null,
  );
  if (!repay) return null;
  const pot = world.pots.find((p) => p.id === repay.fromPotId);
  const line = pot
    ? potPaymentLine(
        { fromPot: repay.amount, fromBudget: 0 },
        pot.name,
        repay.amount,
      )
    : null;
  if (!line) return null;
  return {
    id: repay.id,
    text: line.text,
    href: transferHref(repay.id),
    action: ACCOUNTS_COPY.viewPending,
  };
}
