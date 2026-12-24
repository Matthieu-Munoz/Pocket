// The line editor's month rules on Android (plan.md § Month overrides;
// patterns § Editing plan amounts from a month): which scope a changed
// amount takes, how a save splits into the line and a month override, and
// what switching to or from weekly does to the overrides. Pure.
import type {
  Cents,
  Frequency,
  Id,
  LineOverride,
  MonthKey,
} from "@pocket/shared";
import { formatMoney, monthWords } from "@pocket/shared";
import { sameMonthAmount } from "./editor-month";
import { type LineBody, type LineForm, lineBody } from "./line-form";

/** _Changer pour ce mois seulement_ / _Changer pour tous les mois_. */
export type AmountScope = "month" | "all";

/**
 * The scope offered when an existing line is edited from a month: this month
 * only away from the current month, all months on it. A closed month offers
 * neither; nor does a weekly line, whose month change is an extra on top of
 * the weekly amount (_Changer pour un mois_), not a replacement.
 */
export function amountScopeDefault(args: {
  frequency: Frequency;
  month: MonthKey;
  current: MonthKey;
  closed: boolean;
}): AmountScope | null {
  if (args.closed || args.frequency === "weekly") return null;
  return args.month === args.current ? "all" : "month";
}

export type ScopedSave = {
  /** The line's body (its own amount kept when the change is for one month). */
  body: LineBody;
  /** Whether the line itself changed (otherwise only the override is written). */
  patchLine: boolean;
  /** The month override to put, if the amount changed for one month. */
  override: { month: MonthKey; amount: Cents } | null;
};

/**
 * Whether the line's schedule changed: its frequency, or the month it falls
 * on (yearly, every N months, once). The scope is for an amount change in the
 * same schedule; with a new schedule the amount is the line's, every month.
 */
export function scheduleChanged(start: LineForm, now: LineForm): boolean {
  const a = lineBody(start);
  const b = lineBody(now);
  return a.frequency !== b.frequency || a.anchorMonth !== b.anchorMonth;
}

/**
 * The scope radio's state: shown when the line offers one, the amount changed
 * and the schedule didn't; otherwise null (the save goes to the line).
 */
export function shownScope(
  offered: AmountScope | null,
  start: LineForm,
  now: LineForm,
): AmountScope | null {
  if (offered === null || now.amount === start.amount) return null;
  return scheduleChanged(start, now) ? null : offered;
}

/** Splits the editor's save between the line and a month override. */
export function scopedSave(
  start: LineForm,
  now: LineForm,
  scope: AmountScope | null,
  month: MonthKey,
): ScopedSave {
  const amountChanged = now.amount !== null && now.amount !== start.amount;
  const forMonth =
    scope === "month" && amountChanged && !scheduleChanged(start, now);
  const body = lineBody(forMonth ? { ...now, amount: start.amount } : now);
  return {
    body,
    patchLine: JSON.stringify(body) !== JSON.stringify(lineBody(start)),
    override:
      forMonth && now.amount !== null ? { month, amount: now.amount } : null,
  };
}

/**
 * An override is an extra on a weekly line and a replacement on any other:
 * switching to or from weekly changes what each means, so the server drops
 * them and the editor stops listing them.
 */
export function dropsOverrides(start: LineForm, now: LineForm): boolean {
  return (start.frequency === "weekly") !== (now.frequency === "weekly");
}

/** _Montants différents_: the line's overrides, oldest first. */
export function lineOverridesOf(
  lineId: Id,
  overrides: readonly LineOverride[],
): LineOverride[] {
  return overrides
    .filter((o) => o.lineId === lineId)
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
}

/** _Changer pour un mois_ opens on the month shown, or the current one for a past month. */
export function overrideDefaultMonth(
  month: MonthKey,
  current: MonthKey,
): MonthKey {
  return month < current ? current : month;
}

/**
 * The editor's live sentence while _Changer pour ce mois seulement_ is
 * chosen: the save writes one month's amount, so the summary says that month
 * and not the line's schedule (_780 € d’habitude, 820 € en février_,
 * 09-content § Screen copy).
 */
export function monthScopeSummary(
  usual: Cents,
  amount: Cents,
  month: MonthKey,
  current: MonthKey,
): string {
  return `${formatMoney(usual)} d’habitude, ${formatMoney(amount)} en ${monthWords(month, current)}`;
}

/** _Montant différent pour décembre_ (09-content § Plan vocabulary). */
export function overrideAmountLabel(
  month: MonthKey,
  current: MonthKey,
): string {
  return `Montant différent pour ${monthWords(month, current)}`;
}

/**
 * Whether a save changes what several months plan (_Plan modifié_, with
 * _Annuler_: they can't be put back by hand). A name, an account, one month's
 * amount or a one-off's stay silent: the row says it, and is edited again.
 */
export function changesSeveralMonths(
  start: LineForm,
  now: LineForm,
  monthOnly: boolean,
): boolean {
  if (monthOnly || sameMonthAmount(start, now)) return false;
  return !(
    start.frequency === "once" &&
    now.frequency === "once" &&
    start.onceMonth === now.onceMonth
  );
}
