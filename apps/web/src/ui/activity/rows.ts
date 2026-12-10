// A transaction row's text (activity.md § Row anatomy; pocket-components §
// Transaction row): primary, secondary with its meta words and icons, the
// amount and its sign mode, the avatar, and the one sentence a screen reader
// says. Pure.
import {
  type Account,
  budgetMonthOf,
  type Cents,
  type Group,
  type GroupColor,
  type Id,
  type IsoDate,
  type Line,
  type MonthStartRule,
  monthName,
  type Pot,
  parseMonthKey,
  type RowName,
  rowName,
  type SignMode,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import type { IconName } from "@/ui/system/icon-names";
import { relativeDay } from "./days";

/** What the rows read their names from. */
export type ActivityWorld = {
  today: IsoDate;
  rules: MonthStartRule[];
  lines: readonly Line[];
  groups: readonly Group[];
  accounts: readonly Pick<Account, "id" | "name">[];
  pots: readonly Pick<Pot, "id" | "name" | "accountId">[];
  /** Settings' default account: a row with no line shows its account only when it isn't this one. */
  defaultAccountId: Id | null;
};

/** A piece of the secondary text; pieces are joined with _, _. */
export type Segment = {
  text: string;
  /** The meta icon, after the words (before them for a tag: `sell`). */
  icon?: IconName;
  iconBefore?: boolean;
};

export type RowAvatar =
  | { kind: "group"; color: GroupColor; icon: string }
  /** With no line; `emoji`: the expense's own, drawn in the dashed circle. */
  | { kind: "unplanned"; emoji?: string | null }
  | { kind: "transfer" }
  | { kind: "adjustment" }
  | { kind: "beforePocket" };

export type RowView = {
  avatar: RowAvatar;
  primary: string;
  secondary: Segment[];
  /** Signed as money moves, with the sign mode it is shown in. */
  amount: { cents: Cents; sign: SignMode; neutral: boolean };
  /** _Sorties, 38 euros, Ciné avec Léa, Compte courant, hier._ */
  label: string;
};

/** The secondary text as one string (tests, search highlighting). */
export function segmentsText(segments: readonly Segment[]): string {
  return segments.map((s) => s.text).join(", ");
}

const nameOf = (
  list: readonly { id: string; name: string }[],
  id: string | null,
) => (id === null ? null : (list.find((x) => x.id === id)?.name ?? null));

/** _Virement vers Voyage_: the pot it goes into, else its account. */
export function transferTitle(tx: Transaction, world: ActivityWorld): string {
  const to =
    nameOf(world.pots, tx.toPotId) ?? nameOf(world.accounts, tx.toAccountId);
  return to ? `Virement vers ${to}` : "Virement";
}

/**
 * How an expense, refund or income row is named (`rowName`): its line, else
 * its own name and emoji, else _Hors plan_. A line that is gone counts as
 * none. Null for a transfer or an adjustment.
 */
export function rowNameOf(
  tx: Transaction,
  world: Pick<ActivityWorld, "lines">,
): RowName | null {
  if (tx.type === "transfer" || tx.type === "adjustment") return null;
  return rowName(tx, nameOf(world.lines, tx.lineId));
}

/** The row's primary text: the line, the expense's name or _Hors plan_, a transfer or _Ajustement de solde_. */
export function primaryText(tx: Transaction, world: ActivityWorld): string {
  if (tx.type === "transfer") return transferTitle(tx, world);
  if (tx.type === "adjustment") return "Ajustement de solde";
  return rowNameOf(tx, world)?.primary ?? "Hors plan";
}

/** The month name when the row counts for another month than its date's: _novembre_. */
export function countsForOther(
  tx: Transaction,
  rules: MonthStartRule[],
): string | null {
  if (tx.countsFor === null) return null;
  if (tx.countsFor === budgetMonthOf(tx.date, rules)) return null;
  return monthName(parseMonthKey(tx.countsFor)[1], "long");
}

export function rowAvatar(tx: Transaction, world: ActivityWorld): RowAvatar {
  if (tx.type === "transfer") return { kind: "transfer" };
  if (tx.type === "adjustment") return { kind: "adjustment" };
  const line = world.lines.find((l) => l.id === tx.lineId);
  const group = line && world.groups.find((g) => g.id === line.groupId);
  if (group) return { kind: "group", color: group.color, icon: group.icon };
  if (tx.beforePocket) return { kind: "beforePocket" };
  const emoji = rowNameOf(tx, world)?.emoji ?? null;
  return emoji ? { kind: "unplanned", emoji } : { kind: "unplanned" };
}

/** Signed as money moves: expenses out, income and refunds in; adjustments as stored. */
export function rowAmount(tx: Transaction): RowView["amount"] {
  switch (tx.type) {
    case "expense":
      return { cents: -tx.amount, sign: "spending", neutral: false };
    case "income":
    case "refund":
      return { cents: tx.amount, sign: "spending", neutral: false };
    case "transfer":
      return { cents: tx.amount, sign: "none", neutral: true };
    case "adjustment":
      return { cents: tx.amount, sign: "ledger", neutral: false };
  }
}

export function rowView(tx: Transaction, world: ActivityWorld): RowView {
  const primary = primaryText(tx, world);
  const named = rowNameOf(tx, world);
  const account = nameOf(world.accounts, tx.accountId);
  const line = world.lines.find((l) => l.id === tx.lineId);
  const defaultAccount = line?.defaultAccountId ?? world.defaultAccountId;

  // What it was: the description, else where the money was.
  const base: Segment[] = [];
  const spokenBase: string[] = [];
  if (tx.type === "refund") base.push({ text: "Remboursement" });
  if (tx.type === "transfer") {
    const to = nameOf(world.accounts, tx.toAccountId);
    if (tx.description) base.push({ text: tx.description });
    else if (account && to) base.push({ text: `${account} → ${to}` });
    if (account && to) spokenBase.push(`${account} vers ${to}`);
  } else if (tx.beforePocket) {
    // No account for the person: _Avant Pocket_ says where it comes from.
    if (tx.description) base.push({ text: tx.description });
  } else {
    const adjustmentOn =
      tx.type === "adjustment" ? nameOf(world.pots, tx.potId) : null;
    const where = adjustmentOn ?? account;
    // A line's row shows the expense's name where a description would be.
    const what = tx.description ?? named?.nameAsSecondary ?? null;
    if (named?.lead) {
      // A named expense with no line: _Hors plan, pharmacie de garde_.
      base.push({ text: named.lead });
      if (tx.description) base.push({ text: tx.description });
      if (where && tx.accountId !== defaultAccount) base.push({ text: where });
    } else if (what) {
      base.push({ text: what });
      if (where && tx.accountId !== defaultAccount) base.push({ text: where });
    } else if (where) {
      base.push({ text: where });
    }
    if (where) spokenBase.push(where);
  }

  // The meta, words always shown, each icon after its words.
  const meta: Segment[] = [];
  const spokenMeta: string[] = [];
  if (tx.source === "automatic") {
    meta.push({ text: "automatique", icon: "bolt" });
    spokenMeta.push("enregistrée automatiquement");
  }
  const pot = nameOf(world.pots, tx.paidFromPotId);
  if (pot) {
    meta.push({ text: `Payée avec la poche ${pot}`, icon: "savings" });
    spokenMeta.push(`payée avec la poche ${pot}`);
  }
  const countsFor = countsForOther(tx, world.rules);
  if (countsFor) {
    meta.push({ text: `Compte pour ${countsFor}`, icon: "event_repeat" });
    spokenMeta.push(`compte pour ${countsFor}`);
  }
  if (tx.beforePocket) {
    meta.push({ text: "Avant Pocket", icon: "history" });
    spokenMeta.push("avant Pocket");
  }
  const tag = tx.tags[0];
  if (tag) meta.push({ text: tag, icon: "sell", iconBefore: true });

  // Visible: the description or the account first; the account only when it
  // isn't the default (keeps rows short). Spoken: line, amount, description,
  // tag, account, date, then the meta (pocket-components § Accessibility).
  // A named expense with no line: its name, the amount, then _hors plan_;
  // its emoji isn't spoken.
  const secondary = [...base, ...meta];
  const amount = rowAmount(tx);
  const spokenWhat = tx.description ?? named?.nameAsSecondary ?? null;
  const spoken = [
    primary,
    spokenMoney(amount.cents, { sign: amount.sign }),
    ...(tx.type === "refund" ? ["Remboursement"] : []),
    ...(named?.lead ? [named.lead.toLowerCase()] : []),
    ...(spokenWhat ? [spokenWhat] : []),
    ...(tag ? [tag] : []),
    ...spokenBase,
    relativeDay(tx.date, world.today),
    ...spokenMeta,
  ];
  return {
    avatar: rowAvatar(tx, world),
    primary,
    secondary,
    amount,
    label: `${spoken.join(", ")}.`,
  };
}
