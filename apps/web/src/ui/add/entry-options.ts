// Add's options on a phone (findings ledger WT3; add.md § Screen 2,
// pocket-components § Entry options): the chip row Android draws
// (`apps/mobile/src/ui/add/OptionsRow.tsx`): _Compte_, _Date_, the set
// extras, _Remboursement_ in _Dépense_, then _Note_ and _Étiquettes_,
// icon-only until set. Pure.
import {
  addDays,
  formatDayMonth,
  type IsoDate,
  type MonthKey,
  monthName,
  parseMonthKey,
} from "@pocket/shared";
import type { IconName } from "@/ui/system/icon-names";
import { type AddField, potOptionLabel } from "./draft";

/** The sheet a chip opens. */
export type EntrySheet = "account" | "date" | "more";

/**
 * The sheet that holds a field on a phone, where an invalid save opens it
 * so the error shows at the field and the focus lands on it (patterns §
 * forms); null for the fields the screen itself shows.
 */
export function sheetOfField(field: AddField): EntrySheet | null {
  if (field === "date") return "date";
  if (field === "description" || field === "tags") return "more";
  return null;
}

export type EntryChip = {
  key:
    | "account"
    | "date"
    | "counts-for"
    | "pot"
    | "refund"
    | "description"
    | "tags";
  icon: IconName;
  label: string;
  /** Field and value: _Compte : Compte courant_; an unset chip its name. */
  spoken: string;
  /** _Remboursement_, a toggle: on or off. */
  selected?: boolean;
  /** Its icon alone while unset. */
  iconOnly?: boolean;
  /** The sheet it opens; null for the toggle. */
  opens: EntrySheet | null;
};

const spoken = (field: string, value: string) => `${field} : ${value}`;

/** _Aujourd’hui_, _Hier_, else _8 déc._ */
export function dateChipLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return "Aujourd’hui";
  if (date === addDays(today, -1)) return "Hier";
  return formatDayMonth(date);
}

/** The first tag and a count: _Anniv. +1_; null for none. */
export function tagsChipLabel(tags: readonly string[]): string | null {
  const [first] = tags;
  if (first === undefined) return null;
  return tags.length === 1 ? first : `${first} +${tags.length - 1}`;
}

export function entryChips(i: {
  type: "expense" | "income" | "transfer";
  refund: boolean;
  description: string;
  tags: readonly string[];
  /** The draft's account, as the row names it. */
  accountName: string | null;
  date: IsoDate;
  today: IsoDate;
  /** _Compte pour_ when it is set (`countsForShown`), else null. */
  countsFor: MonthKey | null;
  /** The pot it is paid with, else null. */
  potName: string | null;
}): EntryChip[] {
  const chips: EntryChip[] = [];
  if (i.type !== "transfer" && i.accountName !== null)
    chips.push({
      key: "account",
      icon: "account_balance_wallet",
      label: i.accountName,
      spoken: spoken("Compte", i.accountName),
      opens: "account",
    });
  const date = dateChipLabel(i.date, i.today);
  chips.push({
    key: "date",
    icon: "calendar_today",
    label: date,
    spoken: spoken("Date", date),
    opens: "date",
  });
  if (i.countsFor !== null) {
    const label = `Compte pour ${monthName(parseMonthKey(i.countsFor)[1], "long")}`;
    chips.push({
      key: "counts-for",
      icon: "event_repeat",
      label,
      spoken: label,
      opens: "more",
    });
  }
  if (i.type === "expense" && i.potName !== null) {
    const label = potOptionLabel(i.potName);
    chips.push({
      key: "pot",
      icon: "savings",
      label,
      spoken: label,
      opens: "more",
    });
  }
  if (i.type === "expense")
    chips.push({
      key: "refund",
      icon: "undo",
      label: "Remboursement",
      spoken: "Remboursement",
      selected: i.refund,
      opens: null,
    });
  const note = i.description.trim();
  chips.push({
    key: "description",
    icon: "notes",
    label: note || "Note",
    iconOnly: note === "",
    spoken: note ? spoken("Note", note) : "Note",
    opens: "more",
  });
  const tags = tagsChipLabel(i.tags);
  chips.push({
    key: "tags",
    icon: "sell",
    label: tags ?? "Étiquettes",
    iconOnly: tags === null,
    spoken: tags ? spoken("Étiquettes", i.tags.join(", ")) : "Étiquettes",
    opens: "more",
  });
  return chips;
}
