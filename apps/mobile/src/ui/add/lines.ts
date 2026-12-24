// Add's choices (pocket-components § Line picker, § Entry options; add.md
// § Virement): the transfer's savings-line chip, the _Toutes les lignes_
// sheet's sections, what TalkBack says for a chip, and the accounts and
// pots Add can pick. Pure.
import {
  type Account,
  type Group,
  type Id,
  type IsoDate,
  isUndated,
  type LikelyLine,
  type LikelyMode,
  likelyLines,
  type MonthKey,
  type PlanContext,
  type Pot,
  searchKey,
  spokenMoney,
  UNDATED_COPY,
} from "@pocket/shared";
import { ADD_COPY } from "./copy";
import type { AddType } from "./draft";

/** Five line chips at most, then _Autre…_. */
export const MAX_CHIPS = 5;

export function likelyMode(type: AddType, refund: boolean): LikelyMode {
  return type === "expense" && refund ? "refund" : type;
}

type ChipInput = {
  type: AddType;
  refund: boolean;
  month: MonthKey;
  today: IsoDate;
  ctx: PlanContext;
  /** Transfer: the destination's pot; chips only for a pot. */
  toPotId?: Id | null;
};

/**
 * The chips, in order (the screen computes them once per mode and freezes
 * them). Transfer mode: one chip for the destination pot's savings line
 * when it isn't settled this month, none otherwise.
 */
export function likelyChips(i: ChipInput): LikelyLine[] {
  if (i.type === "transfer") {
    if (!i.toPotId) return [];
    return likelyLines({
      mode: "transfer",
      month: i.month,
      today: i.today,
      ctx: i.ctx,
      toPotId: i.toPotId,
    }).slice(0, 1);
  }
  return likelyLines({
    mode: likelyMode(i.type, i.refund),
    month: i.month,
    today: i.today,
    ctx: i.ctx,
  }).slice(0, MAX_CHIPS);
}

/** The options sheet closing with a tag typed but not submitted: it's added (trimmed, once). */
export function withTypedTag(tags: string[], typed: string): string[] {
  const tag = typed.trim();
  if (tag === "") return tags;
  const exists = tags.some(
    (t) => t.toLocaleLowerCase("fr") === tag.toLocaleLowerCase("fr"),
  );
  return exists ? tags : [...tags, tag];
}

/** _Courses, sélectionnée_; _Électricité, à valider aujourd’hui, 68 euros prévus_. */
export function chipSpoken(chip: LikelyLine, selected: boolean): string {
  const parts = [chip.line.name];
  if (selected) parts.push(ADD_COPY.selected);
  if (chip.due)
    parts.push(
      isUndated(chip.line) ? UNDATED_COPY.hint : ADD_COPY.dueToday,
      spokenMoney(chip.planned, { planned: true }),
    );
  return parts.join(", ");
}

export type PickerSection = { group: Group; rows: LikelyLine[] };

/** The sheet: the mode's lines by group in plan order, filtered by the search. */
export function pickerSections(
  i: ChipInput & { query: string },
): PickerSection[] {
  const all =
    i.type === "transfer"
      ? likelyLines({
          mode: "transfer",
          month: i.month,
          today: i.today,
          ctx: i.ctx,
          toPotId: i.toPotId ?? null,
        })
      : likelyLines({
          mode: likelyMode(i.type, i.refund),
          month: i.month,
          today: i.today,
          ctx: i.ctx,
        });
  const q = searchKey(i.query.trim());
  const groups = [...i.ctx.groups].sort((a, b) => a.sortOrder - b.sortOrder);
  return groups.flatMap((group) => {
    const rows = all
      .filter((c) => c.line.groupId === group.id)
      .filter(
        (c) =>
          q === "" ||
          searchKey(c.line.name).includes(q) ||
          searchKey(group.name).includes(q),
      )
      .sort((a, b) => a.line.sortOrder - b.line.sortOrder);
    return rows.length > 0 ? [{ group, rows }] : [];
  });
}

/**
 * _Compte_: open accounts a payment can be on (no loans), in their order;
 * with `keep`, the ones the operation is on, archived since or not.
 */
export function accountOptions<T extends Account>(
  accounts: T[],
  keep: readonly (Id | null)[] = [],
): T[] {
  return accounts
    .filter(
      (a) =>
        keep.includes(a.id) || (a.archivedAt === null && a.kind !== "loan"),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export type TransferEnd = {
  value: string;
  label: string;
  accountId: Id;
  potId: Id | null;
};

/** `a:<id>` or `p:<account>:<pot>`: a select value for an account or a pot in it. */
export function endValue(accountId: Id, potId: Id | null): string {
  return potId ? `p:${accountId}:${potId}` : `a:${accountId}`;
}

export function readEndValue(value: string): {
  accountId: Id;
  potId: Id | null;
} {
  const [kind, account, pot] = value.split(":");
  return {
    accountId: (account ?? "") as Id,
    potId: kind === "p" ? ((pot ?? "") as Id) : null,
  };
}

/**
 * _De_ / _Vers_: accounts, each followed by its pots (patterns § Pickers);
 * with `keep`, the accounts and pots a stored transfer is between.
 */
export function transferEnds(
  accounts: Account[],
  pots: Pot[],
  keep: readonly (Id | null)[] = [],
): TransferEnd[] {
  return accountOptions(accounts, keep).flatMap((account) => [
    {
      value: endValue(account.id, null),
      label: account.name,
      accountId: account.id,
      potId: null,
    },
    ...pots
      .filter(
        (p) =>
          p.accountId === account.id &&
          (p.archivedAt === null || keep.includes(p.id)),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((pot) => ({
        value: endValue(account.id, pot.id),
        label: pot.name,
        accountId: account.id,
        potId: pot.id,
      })),
  ]);
}

/** The tags chip once set: the first tag and a count (_Anniv. +1_). */
export function tagsChipLabel(tags: string[]): string | null {
  const [first] = tags;
  if (first === undefined) return null;
  return tags.length === 1 ? first : `${first} +${tags.length - 1}`;
}
