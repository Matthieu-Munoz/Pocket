// The transaction screen's content and the delete gesture's rules, pure
// (activity.md § Transaction detail, § Interactions; patterns § Deleting).
//
// - Read-only rows: _Ligne_ first when a name titles the screen (quick add §
//   Names everywhere), _Compte_ (or _De_ / _Vers_; _Avant Pocket_ in place
//   of an account), _Description_, _Étiquettes_, _Compte pour_ when it
//   differs from the date's month, _Payée avec_ when a pot paid.
// - A named operation: its name as the title, its emoji in the avatar; with
//   no line, _Dépense hors plan, mardi 8 décembre_ under the amount
//   (_Remboursement hors plan, …_).
// - The footer: _Ajoutée le 8 déc. à 21:14_ (Europe/Paris), or _Enregistrée
//   toute seule le 5 déc._ for an automatic entry.
// - A transfer that settles a savings line: _Épargne : Voyage, décembre_.
// - A pot payment whose pot hasn't been paid back yet: its pending transfer,
//   _180 € à reprendre de la poche Voyage_, with _C’est fait_ (the screen).
import {
  budgetMonthOf,
  capitalize,
  countedMonthOf,
  formatDayMonth,
  type Id,
  type IsoDate,
  makeIsoDate,
  monthWords,
  NBSP,
  POCKET_TIME_ZONE,
  potPaymentLine,
  rowRules,
  type Transaction,
} from "@pocket/shared";
import { canEditInAdd } from "../add/draft";
import { ACTIVITY_COPY as C } from "./copy";
import {
  namedOf,
  type RowAvatar,
  type RowContext,
  rowText,
  spokenDay,
} from "./days";

/**
 * The transaction a screen opens: from the phone's cache (queue applied),
 * else from a fetched older month (`fetched`).
 */
export function findDetail(
  id: Id,
  cached: readonly Transaction[],
  lookup: (id: Id) => Transaction | undefined,
): { tx: Transaction; fetched: boolean } | null {
  const tx = cached.find((t) => t.id === id);
  if (tx) return { tx, fetched: false };
  const older = lookup(id);
  return older ? { tx: older, fetched: true } : null;
}

/**
 * _Modifier_ and the tap-to-edit rows: only for what Add edits. Not an
 * adjustment (Correct balance edits it, Phase 4), and not a row fetched from
 * a month older than the cache: Add reads the cache, and the phone's
 * balances can't count an edit to a row they don't hold.
 */
export function canEditDetail(tx: Transaction, fetched: boolean): boolean {
  return !fetched && tx.deletedAt === null && canEditInAdd(tx);
}

/**
 * The transaction screen shows a row unless it is deleted; a deleted row
 * whose delete failed still opens, so its note offers _Réessayer_ and
 * _Supprimer_ (patterns § Offline). Otherwise: _Cet élément n’existe plus_.
 */
export function detailShown(
  tx: Transaction,
  delivery: "sent" | "queued" | "failed" | undefined,
): boolean {
  return tx.deletedAt === null || delivery === "failed";
}

/** The snackbar after a delete (09-content § Snackbars; § Add and transactions). */
export function deletedMessage(tx: Transaction): string {
  return tx.type === "expense" ? C.expenseDeleted : C.operationDeleted;
}

/** Past 40 % of the row's width, a release deletes (patterns § Deleting). */
export const SWIPE_THRESHOLD = 0.4;

/**
 * The haptic for a swipe that moved from `before` to `now` (dp, negative
 * end-to-start): `activate` crossing the threshold, `deactivate` back under.
 */
export function swipeCrossing(
  before: number,
  now: number,
  width: number,
): "activate" | "deactivate" | null {
  "worklet";
  const limit = -SWIPE_THRESHOLD * width;
  const was = before <= limit;
  const is = now <= limit;
  if (is && !was) return "activate";
  if (was && !is) return "deactivate";
  return null;
}

/**
 * A token's CSS `cubic-bezier(…)` as the four numbers Reanimated's
 * `Easing.bezier` takes (the `exit` token of the row's delete).
 */
export function cubicBezier(css: string): [number, number, number, number] {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (css.match(/-?[\d.]+/g) ?? []).map(
    Number,
  );
  return [x1, y1, x2, y2];
}

/** A timestamp's civil date and `HH:MM` in Europe/Paris. */
export function localStamp(iso: string): { date: IsoDate; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: makeIsoDate(
      Number(get("year")),
      Number(get("month")),
      Number(get("day")),
    ),
    time: `${get("hour")}:${get("minute")}`,
  };
}

export type DetailRow = {
  key: string;
  icon:
    | "account_balance"
    | "notes"
    | "sell"
    | "event_repeat"
    | "savings"
    | "history"
    | "label";
  label: string;
  value: string;
};

export type TransactionDetail = {
  title: string;
  avatar: RowAvatar;
  /** As in the row: signed as money moves, with its sign mode. */
  amount: ReturnType<typeof rowText>["amount"];
  /** _Dépense, mardi 8 décembre_. */
  kind: string;
  rows: DetailRow[];
  /** _Épargne : Voyage, décembre_, or null. */
  note: string | null;
  /** A pot payment's pending transfer, not done yet: _180 € à reprendre de la poche Voyage_. */
  pending: { id: Id; text: string; spoken: string } | null;
  footer: string;
};

const KIND: Record<Transaction["type"], string> = {
  expense: C.types.expense,
  income: C.types.income,
  refund: C.types.refund,
  transfer: C.types.transfer,
  adjustment: C.adjustment,
};

export function transactionDetail(
  tx: Transaction,
  ctx: RowContext,
): TransactionDetail {
  const row = rowText(tx, ctx);
  const account = ctx.accounts.get(tx.accountId)?.name ?? "";
  const rows: DetailRow[] = [];
  const add = (
    key: string,
    icon: DetailRow["icon"],
    label: string,
    value: string,
  ) => rows.push({ key, icon, label, value });
  const line = tx.lineId ? ctx.lines.get(tx.lineId) : undefined;
  const named = namedOf(tx, line);
  // A name titles the screen: the line it's on gets its own row, first.
  if (line && named?.lead) add("line", "label", C.line, line.name);

  if (tx.type === "transfer") {
    const from = (tx.potId && ctx.pots.get(tx.potId)?.name) || account;
    const to =
      (tx.toPotId && ctx.pots.get(tx.toPotId)?.name) ||
      (tx.toAccountId && ctx.accounts.get(tx.toAccountId)?.name) ||
      "";
    add("from", "account_balance", C.from, from);
    add("to", "account_balance", C.to, to);
  } else if (tx.beforePocket) {
    add("account", "history", C.accountChip, C.beforePocket);
  } else {
    add("account", "account_balance", C.accountChip, account);
  }
  if (tx.description)
    add("description", "notes", C.description, tx.description);
  if (tx.tags.length > 0) add("tags", "sell", C.tags, tx.tags.join(", "));
  const counted = countedMonthOf(tx, ctx.counted);
  // The year only when it isn't the one the row's own calendar is in.
  const current = budgetMonthOf(ctx.today, rowRules(tx, ctx.counted));
  if (counted !== budgetMonthOf(tx.date, ctx.rules))
    add(
      "countsFor",
      "event_repeat",
      C.countsFor,
      capitalize(monthWords(counted, current)),
    );
  const pot = tx.paidFromPotId ? ctx.pots.get(tx.paidFromPotId) : undefined;
  if (pot) add("paidWith", "savings", C.paidWith, `${C.pot} ${pot.name}`);

  const repay = pot
    ? ctx.pending.find(
        (p) =>
          p.kind === "potRepay" &&
          p.sourceTransactionId === tx.id &&
          p.doneAt === null &&
          p.deletedAt === null,
      )
    : undefined;
  const owed =
    pot && repay
      ? potPaymentLine(
          { fromPot: repay.amount, fromBudget: 0 },
          pot.name,
          repay.amount,
        )
      : null;
  const pending =
    repay && owed
      ? { id: repay.id, text: owed.text, spoken: owed.spoken }
      : null;

  const note =
    tx.type === "transfer" && line
      ? `${C.savings}${NBSP}: ${line.name}, ${monthWords(counted, current)}`
      : null;

  const footer =
    tx.source === "automatic"
      ? `${C.loggedItself} ${formatDayMonth(tx.date)}`
      : (() => {
          const at = localStamp(tx.createdAt);
          return `${C.addedOn} ${formatDayMonth(at.date)} à ${at.time}`;
        })();

  return {
    title: row.primary,
    avatar: row.avatar,
    amount: row.amount,
    kind: `${
      !line && named?.lead && (tx.type === "expense" || tx.type === "refund")
        ? C.unplannedKind[tx.type]
        : KIND[tx.type]
    }, ${spokenDay(tx.date, ctx.today)}`,
    rows,
    note,
    pending,
    footer,
  };
}
