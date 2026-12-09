// Add's choices (pocket-components § Line picker, § Entry options; add.md
// § Virement mode): the likely-line chips per mode, the _Toutes les lignes_
// sheet's sections, how many chips fit two rows, what TalkBack says for a
// chip, and the accounts and pots Add can pick. Pure.
import {
  type Account,
  type Group,
  type Id,
  type IsoDate,
  type LikelyLine,
  type LikelyMode,
  likelyLines,
  type MonthKey,
  type PlanContext,
  type Pot,
  plannedAmount,
  searchKey,
  spokenMoney,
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

/** A line picked in the sheet takes the fifth chip's place, unless already shown. */
export function withPicked(
  chips: LikelyLine[],
  picked: LikelyLine,
): LikelyLine[] {
  if (chips.some((c) => c.line.id === picked.line.id)) return chips;
  if (chips.length < MAX_CHIPS) return [...chips, picked];
  return [...chips.slice(0, MAX_CHIPS - 1), picked];
}

/**
 * The chips with the draft's line among them: an edit, `?line=`, a paid bill
 * or a settled savings line isn't always a likely chip. It takes the fifth
 * chip's place, selected, so the choice is visible (pocket-components § Line
 * picker; § Entry options: nothing is set silently).
 */
export function withSelected(
  chips: LikelyLine[],
  lineId: Id | null,
  i: ChipInput,
): LikelyLine[] {
  if (lineId === null || chips.some((c) => c.line.id === lineId)) return chips;
  const line = i.ctx.lines.find((l) => l.id === lineId);
  if (!line) return chips;
  const offered = likelyLines({
    mode: likelyMode(i.type, i.refund),
    month: i.month,
    today: i.today,
    ctx: i.ctx,
  }).find((c) => c.line.id === lineId);
  return withPicked(
    chips,
    offered ?? {
      line,
      due: false,
      planned: plannedAmount(line, i.month, i.ctx),
    },
  );
}

/**
 * The chips that show when `count` fit: the first ones, and the selected
 * chip in the last place if it would have dropped.
 */
export function visibleChips(
  chips: LikelyLine[],
  count: number,
  selectedId: Id | null,
): LikelyLine[] {
  const n = Math.max(0, count);
  const shown = chips.slice(0, n);
  if (selectedId === null || shown.some((c) => c.line.id === selectedId))
    return shown;
  const selected = chips.find((c) => c.line.id === selectedId);
  if (!selected) return shown;
  return [...shown.slice(0, Math.max(0, n - 1)), selected];
}

/**
 * How many line chips fit in two wrapping rows with _Autre…_ after them
 * (chips drop from the end; _Autre…_ always stays).
 */
export function fitChipCount(i: {
  widths: number[];
  otherWidth: number;
  rowWidth: number;
  gap: number;
  rows?: number;
}): number {
  const rows = i.rows ?? 2;
  const fits = (n: number): boolean => {
    let row = 1;
    let x = 0;
    for (const w of [...i.widths.slice(0, n), i.otherWidth]) {
      const next = x === 0 ? w : x + i.gap + w;
      if (next <= i.rowWidth || x === 0) {
        x = next;
      } else {
        row += 1;
        x = w;
      }
    }
    return row <= rows;
  };
  for (let n = i.widths.length; n > 0; n -= 1) if (fits(n)) return n;
  return 0;
}

/**
 * The chips that show, measured as they will show: the first ones, with
 * the selected chip swapped into the last place when it would drop, and as
 * many as fit two rows with _Hors plan_ (edit mode) before them and
 * _Autre…_ after. The swapped-in chip's own width counts, so a wide one
 * drops more chips. The selected chip always shows.
 */
export function fitVisibleChips(i: {
  chips: LikelyLine[];
  selectedId: Id | null;
  widthOf: (id: Id) => number;
  /** _Hors plan_'s width in edit mode, null when it isn't shown. */
  unplannedWidth: number | null;
  otherWidth: number;
  rowWidth: number;
  gap: number;
}): LikelyLine[] {
  const lead = i.unplannedWidth === null ? [] : [i.unplannedWidth];
  for (let n = i.chips.length; n >= 0; n -= 1) {
    const shown = visibleChips(i.chips, n, i.selectedId);
    const widths = [...lead, ...shown.map((c) => i.widthOf(c.line.id))];
    const fitted = fitChipCount({
      widths,
      otherWidth: i.otherWidth,
      rowWidth: i.rowWidth,
      gap: i.gap,
    });
    if (fitted === widths.length || n === 0) return shown;
  }
  return visibleChips(i.chips, 0, i.selectedId);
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
    parts.push(ADD_COPY.dueToday, spokenMoney(chip.planned, { planned: true }));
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

/** _Compte_: open accounts a payment can be on (no loans), in their order. */
export function accountOptions<T extends Account>(accounts: T[]): T[] {
  return accounts
    .filter((a) => a.archivedAt === null && a.kind !== "loan")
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

/** _De_ / _Vers_: accounts, each followed by its pots (patterns § Pickers). */
export function transferEnds(accounts: Account[], pots: Pot[]): TransferEnd[] {
  return accountOptions(accounts).flatMap((account) => [
    {
      value: endValue(account.id, null),
      label: account.name,
      accountId: account.id,
      potId: null,
    },
    ...pots
      .filter((p) => p.accountId === account.id && p.archivedAt === null)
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
