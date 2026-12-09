// The filter chips' pickers (activity.md § Search and filters; patterns
// § Pickers), as a pure step function: what a choice in a chip's bottom
// sheet does to the applied filters and the sheet.
//
// - _Période_ is single select: choosing applies and closes at once.
// - _Ligne_, _Étiquette_, _Compte_, _Type_ are multi select: ticks stay in
//   the sheet (its draft) and _Appliquer_ at the bottom applies them and
//   closes. Dismissing (swipe, scrim, back) drops them. Ticks never apply
//   live: in the month view the first filter set swaps the month for the
//   search view, which would tear the sheet down mid-selection.
import type { ActivityFilters, Period } from "./filters";

export type ChipKey = "period" | "lines" | "tags" | "accounts" | "types";
export const CHIP_ORDER: readonly ChipKey[] = [
  "period",
  "lines",
  "tags",
  "accounts",
  "types",
];

/**
 * The chips in the row, in order: without _Période_ under the month strip
 * (the header sets the period), with it first in search and while a filter
 * is set (the results cover every month).
 */
export function chipsShown(withPeriod: boolean): readonly ChipKey[] {
  return withPeriod ? CHIP_ORDER : CHIP_ORDER.filter((k) => k !== "period");
}

/** A multi-select list in a sheet (_Compte_ holds accounts and pots). */
export type TickList = "lines" | "tags" | "accounts" | "pots" | "types";

export type SheetState = { which: ChipKey; draft: ActivityFilters };

export type SheetEvent =
  | { type: "period"; period: Period }
  | { type: "tick"; list: TickList; value: string }
  | { type: "apply" }
  | { type: "dismiss" };

export type SheetStep = {
  /** The sheet's ticks so far. */
  draft: ActivityFilters;
  /** New applied filters, or null when they don't change. */
  apply: ActivityFilters | null;
  close: boolean;
};

export function isSet(f: ActivityFilters, key: ChipKey): boolean {
  if (key === "period") return f.period !== null;
  if (key === "accounts") return f.accounts.length + f.pots.length > 0;
  return f[key].length > 0;
}

export function cleared(f: ActivityFilters, key: ChipKey): ActivityFilters {
  if (key === "period") return { ...f, period: null };
  if (key === "accounts") return { ...f, accounts: [], pots: [] };
  return { ...f, [key]: [] };
}

const toggle = <T>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export function openSheet(
  filters: ActivityFilters,
  which: ChipKey,
): SheetState {
  return { which, draft: filters };
}

/** Whether the sheet ends with _Appliquer_. */
export function hasApply(which: ChipKey): boolean {
  return which !== "period";
}

/** The filters a sheet owns (_Compte_: accounts and pots). */
function slice(
  which: ChipKey,
  from: ActivityFilters,
): Partial<ActivityFilters> {
  if (which === "accounts") return { accounts: from.accounts, pots: from.pots };
  return { [which]: from[which] };
}

export function sheetStep(
  applied: ActivityFilters,
  sheet: SheetState,
  event: SheetEvent,
): SheetStep {
  switch (event.type) {
    case "period": {
      const next = { ...applied, period: event.period };
      return { draft: next, apply: next, close: true };
    }
    case "tick": {
      const list = sheet.draft[event.list] as readonly string[];
      const draft = {
        ...sheet.draft,
        [event.list]: toggle(list, event.value),
      } as ActivityFilters;
      return { draft, apply: null, close: false };
    }
    case "apply":
      return {
        draft: sheet.draft,
        apply: { ...applied, ...slice(sheet.which, sheet.draft) },
        close: true,
      };
    case "dismiss":
      return { draft: sheet.draft, apply: null, close: true };
  }
}
