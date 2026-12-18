// The close's data from the local state (the service `close.ts`,
// getClosePreview, and the web's `load-close.ts`).
import type { ClosePreview } from "../api/close";
import type { PotWithBalance } from "../api/pots";
import { ledgerCalendar } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { LeftoverSplit, MonthClose } from "../domain/months";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { type CalendarContext, monthOverAfter } from "../engine/account-months";
import { addMonths, type MonthStartRule } from "../engine/calendar";
import { closePreview, leftoverSplitOf, liveClose } from "../engine/close";
import { potAvailable } from "../engine/pots";
import { monthName } from "../format/dates";
import type { Cents } from "../format/money";
import { dayOrdinal } from "../format/words";
import type { LocalState } from "../local/types";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { firstBudgetMonth, requireRules } from "./rows";
import {
  allPendingTransfersOf,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listMonthOverridesOf,
  listMonthsOf,
  listPotsOf,
  monthSummaryOf,
  settingsResponseOf,
} from "./services";
import { conflict, isRefusal, notFound, type Refusal } from "./support";

const capitalized = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** _Décembre se termine le 4 janvier._ (09-content § Month close). */
export function monthNotOverText(
  month: MonthKey,
  ctx: CalendarContext,
): string {
  const [, m] = parseMonthKey(month);
  const [, endMonth, day] = parseIsoDate(monthOverAfter(month, ctx));
  const date = `${dayOrdinal(day)} ${monthName(endMonth, "long")}`;
  return `${capitalized(monthName(m, "long"))} se termine le ${date}.`;
}

/**
 * The month to close before `month` (null: none). 404 before the first
 * month; 409 for a month not over yet, for the budget or an active account
 * (_Décembre se termine le 4 janvier._).
 */
export function closeFirstOf(
  ctx: CalendarContext,
  closes: MonthClose[],
  month: MonthKey,
  today: IsoDate,
): MonthKey | null | Refusal {
  const first = firstBudgetMonth(ctx.rules);
  if (month < first) return notFound();
  if (today <= monthOverAfter(month, ctx)) {
    return conflict(monthNotOverText(month, ctx));
  }
  for (let m = first; m < month; m = addMonths(m, 1)) {
    if (!liveClose(closes, m)) return m;
  }
  return null;
}

/** `GET months/:month/close`: the snapshot the close would store, step 1's due items, the month to close first. */
export function closePreviewOf(
  state: LocalState,
  month: MonthKey,
  today: IsoDate,
): ClosePreview | Refusal {
  const rules = requireRules(state);
  if (isRefusal(rules)) return rules;
  const input = monthInputWithRules(state, rules, month);
  const closeFirst = closeFirstOf(input, input.closes, month, today);
  if (isRefusal(closeFirst)) return closeFirst;
  return { ...closePreview(input, []), closeFirst };
}

/** A pot as the close screen lists it. */
export type ClosePot = {
  id: Id;
  name: string;
  balance: Cents;
  available: Cents;
  targetAmount: Cents | null;
};

/**
 * What `load-close.ts` reads, the same shapes: a month not over, one to close
 * first, a closed month's record, or an open month's preview with the
 * month's overrides. `lastPotId` is the pot the screen lists first
 * (`potsLastUsedFirst` on the web).
 */
export type CloseBundle =
  | { kind: "notFound" }
  | { kind: "notOver"; month: MonthKey; text: string }
  | { kind: "closeFirst"; month: MonthKey; first: MonthKey }
  | {
      kind: "closed";
      month: MonthKey;
      today: IsoDate;
      lines: Line[];
      pots: ClosePot[];
      close: MonthClose;
      /**
       * The close's two amounts (D14): `leftoverSplitOf`. Always set by
       * `closeBundle`; optional only so a bundle built by hand still compiles.
       */
      split?: LeftoverSplit;
      lateChange: Cents | null;
      transfers: PendingTransfer[];
      accounts: { id: Id; name: string }[];
      /** The months' dates: the budget's, and each account's own (`ownRange`). */
      calendar: CalendarContext;
      latestClosed: MonthKey;
    }
  | {
      kind: "open";
      month: MonthKey;
      today: IsoDate;
      lines: Line[];
      pots: ClosePot[];
      lastPotId: Id | null;
      preview: ClosePreview;
      firstMonth: boolean;
      rules: MonthStartRule[];
      /** The months' dates: the budget's, and each account's own (`ownRange`). */
      calendar: CalendarContext;
      groups: Group[];
      accounts: { id: Id; name: string }[];
      defaultAccountId: Id | null;
      overrides: { lineId: Id; month: MonthKey; amount: Cents }[];
    };

const closePot = (p: PotWithBalance): ClosePot => ({
  id: p.id,
  name: p.name,
  balance: p.balance,
  available: potAvailable(p),
  targetAmount: p.targetAmount,
});

export function closeBundle(
  state: LocalState,
  options: Parameters<typeof closeBundleOnce>[1],
): CloseBundle {
  return inReadScope(state, () => closeBundleOnce(state, options));
}

// closeBundle, outside its read scope.
function closeBundleOnce(
  state: LocalState,
  { today, month }: { today: IsoDate; month: MonthKey },
): CloseBundle {
  const { settings, rules } = settingsResponseOf(state);
  if (settings.setupDoneAt === null || rules.length === 0)
    return { kind: "notFound" };
  const months = listMonthsOf(state, today)?.months ?? [];
  const first = months[0]?.month;
  if (!first || month < first) return { kind: "notFound" };
  const info = months.find((m) => m.month === month);
  const calendar = ledgerCalendar(state, rules);
  if (info?.status !== "closed" && today <= monthOverAfter(month, calendar)) {
    return { kind: "notOver", month, text: monthNotOverText(month, calendar) };
  }
  const closed = months
    .filter((m) => m.status === "closed")
    .map((m) => m.month);
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  const pots = listPotsOf(state).map(closePot);

  if (info?.status === "closed") {
    const summary = monthSummaryOf(state, month, today);
    if (!summary?.close) return { kind: "notFound" };
    return {
      kind: "closed",
      month,
      today,
      lines,
      pots: [...pots, ...listPotsOf(state, { archived: true }).map(closePot)],
      close: summary.close,
      split: leftoverSplitOf(
        summary.close,
        allPendingTransfersOf(state),
        state.all("carriedEntry"),
      ),
      lateChange: summary.lateChange,
      transfers: allPendingTransfersOf(state).filter(
        (t) => t.sourceMonth === month,
      ),
      accounts: [
        ...listAccountsOf(state),
        ...listAccountsOf(state, { archived: true }),
      ].map((a) => ({ id: a.id, name: a.name })),
      calendar,
      latestClosed: closed.sort().at(-1) ?? month,
    };
  }

  const preview = closePreviewOf(state, month, today);
  if (isRefusal(preview)) return { kind: "notFound" };
  if (preview.closeFirst)
    return { kind: "closeFirst", month, first: preview.closeFirst };
  const before = closed
    .filter((m) => m < month)
    .sort()
    .at(-1);
  const lastClose = before
    ? (monthSummaryOf(state, before, today)?.close ?? null)
    : null;
  const lastPotId =
    preview.alreadySent?.potId ??
    (lastClose?.leftoverChoice?.kind === "pot"
      ? lastClose.leftoverChoice.potId
      : null);
  return {
    kind: "open",
    month,
    today,
    lines,
    pots,
    lastPotId,
    preview,
    firstMonth: month === first,
    rules,
    calendar,
    groups: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ],
    accounts: listAccountsOf(state)
      .filter((a) => a.kind !== "loan")
      .map((a) => ({ id: a.id, name: a.name })),
    defaultAccountId: settings.defaultAccountId,
    overrides: listMonthOverridesOf(state, month),
  };
}
