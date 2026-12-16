// Home's data from the local state: what `load-home.ts` reads through the
// services, the same shapes, with the moves it offers. The app's view
// builders run on it unchanged. Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { MonthInfo } from "../api/months";
import type { PotWithBalance } from "../api/pots";
import { canRestart } from "../commands/first-month";
import { ledgerCalendar } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Settings } from "../domain/settings";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { accountsLeft } from "../engine/account-left";
import { accountRules, monthOverAfter } from "../engine/account-months";
import {
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { potAvailable } from "../engine/pots";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { monthToClose } from "../ui/close";
import type { HomeMonthKind } from "../ui/home";
import {
  breakdownView,
  type HomeForecast,
  homeForecast,
  type PaceView,
  paceView,
  type RestBreakdown,
} from "../ui/home-forecast";
import { type HomePages, homePageAccounts } from "../ui/home-pages";
import { checkInBannerOf } from "./checkin";
import { monthInputWithRules } from "./month-input";
import {
  HERO_MOVE,
  lineKindsOf,
  type MoveOffer,
  movesOf,
  shownMonth,
} from "./months";
import { inReadScope } from "./read-scope";
import { closesOf } from "./rows";
import {
  getTransactionOf,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listPendingTransfersOf,
  listPotsOf,
  monthSummaryOf,
  type ShownMonthSummary,
  settingsResponseOf,
} from "./services";

export type HomeBundle =
  | {
      kind: "setup";
      /** Setup's step to resume (`start-day` before any step). */
      step: string | null;
    }
  | {
      kind: "month";
      today: IsoDate;
      rules: MonthStartRule[];
      settings: Settings;
      current: MonthKey;
      months: MonthInfo[];
      info: MonthInfo;
      monthKind: HomeMonthKind;
      /** The month shown is over for every active account too (`monthOverAfter`): it can be closed. */
      monthOver: boolean;
      /** Each of `summary.lines` in the month its figures are for (`lineKindsOf`). */
      lineKinds: Record<Id, HomeMonthKind>;
      summary: ShownMonthSummary;
      /** Active and archived (archived lines still count in their month). */
      lines: Line[];
      groups: Group[];
      /** Active accounts, loans included. */
      accounts: AccountWithBalance[];
      /** Active and archived pots. */
      pots: PotWithBalance[];
      /** Not done, not deleted, oldest first. */
      pendingTransfers: PendingTransfer[];
      /** Every account, for the one pending transfer's look. */
      allAccounts: AccountWithBalance[];
      /** The expense behind the one pending transfer, when there is one. */
      pendingSource: Transaction | null;
      monthToClose: MonthKey | null;
      defaultAccountId: Id | null;
      /** Under the figure: the current month's, and a month ahead's, which has no week. */
      pace: PaceView | null;
      /** _D’où vient ton reste_: the current month only. */
      breakdown: RestBreakdown | null;
      /** The budget forecast and account strip are current-month only. */
      forecast: HomeForecast | null;
      accountPages: HomePages | null;
      /** Savings lines filling a pot a bill is paid from (_Provision_). */
      provisions: Id[];
      /** By target line id, and `HERO_MOVE` for the short month. */
      moves: Record<string, MoveOffer>;
      /** Each pot's name and what it can give, for the hero and the move sheet. */
      potNames: { id: Id; name: string; available: Cents }[];
      /** _Repartir de tes soldes d’aujourd’hui ?_ can be offered (`restartOffer`), unless dismissed here. */
      restart: boolean;
    };

export function homeBundle(
  state: LocalState,
  options: Parameters<typeof homeBundleOnce>[1],
): HomeBundle {
  return inReadScope(state, () => homeBundleOnce(state, options));
}

// homeBundle, outside its read scope.
function homeBundleOnce(
  state: LocalState,
  {
    today,
    month,
    now,
  }: {
    today: IsoDate;
    month?: MonthKey | null;
    /** The clock for the check-in banner; none: no banner. */
    now?: string;
  },
): HomeBundle {
  const { settings, rules } = settingsResponseOf(state);
  if (settings.setupDoneAt === null || rules.length === 0) {
    return { kind: "setup", step: settings.setupStep };
  }
  const shown = shownMonth(state, today, month);
  if (!shown) return { kind: "setup", step: settings.setupStep };
  const read = monthSummaryOf(state, shown.info.month, today);
  if (!read) return { kind: "setup", step: settings.setupStep };
  // The check-in banner, with a clock (`getMonthSummary`'s `now`).
  const summary = {
    ...read,
    checkIn:
      now === undefined ? null : checkInBannerOf(state, today, new Date(now)),
  };
  const calendar = ledgerCalendar(state, rules);
  const groups = [
    ...listGroupsOf(state),
    ...listGroupsOf(state, { archived: true }),
  ];
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  const accounts = listAccountsOf(state);
  const pots = [...listPotsOf(state), ...listPotsOf(state, { archived: true })];
  const { transfers } = listPendingTransfersOf(state);
  const [one] = transfers;
  const pendingSource =
    one !== undefined &&
    transfers.length === 1 &&
    one.sourceTransactionId !== null
      ? getTransactionOf(state, one.sourceTransactionId)
      : null;
  const provisionPots = new Set(
    lines.flatMap((l) => (l.paidFromPotId ? [l.paidFromPotId] : [])),
  );
  const moves = movesOf(state, shown, summary, lines, today);
  const input =
    shown.kind === "current"
      ? monthInputWithRules(state, rules, shown.info.month)
      : null;
  return {
    kind: "month",
    forecast: input
      ? homeForecast(
          input,
          summary,
          settings.defaultAccountId,
          moves[HERO_MOVE]?.sources.preselected != null,
        )
      : null,
    pace: paceOf(shown.kind, summary),
    breakdown: input ? breakdownView(input, summary.figures) : null,
    today,
    rules,
    settings,
    current: shown.current,
    months: shown.months,
    info: shown.info,
    monthKind: shown.kind,
    monthOver: today > monthOverAfter(shown.info.month, calendar),
    lineKinds: lineKindsOf(shown, summary.lines, lines, today, calendar),
    summary,
    lines,
    groups,
    accounts,
    pots,
    pendingTransfers: transfers,
    allAccounts: [...accounts, ...listAccountsOf(state, { archived: true })],
    pendingSource,
    monthToClose: monthToClose(closesOf(state), calendar, today),
    defaultAccountId: settings.defaultAccountId,
    accountPages: input
      ? accountPagesOf(input, accounts, settings.defaultAccountId, summary)
      : null,
    provisions: lines
      .filter(
        (l) =>
          l.kind === "savings" &&
          l.potId !== null &&
          provisionPots.has(l.potId),
      )
      .map((l) => l.id),
    moves,
    potNames: pots.map((p) => ({
      id: p.id,
      name: p.name,
      available: potAvailable(p),
    })),
    restart: canRestart(state, today),
  };
}

/** The month's pace, from the figure `heroView` shows: none once it is over. */
function paceOf(
  kind: HomeMonthKind,
  { figures, plannedMargin }: ShownMonthSummary,
): PaceView | null {
  if (kind === "current") return paceView(figures);
  if (kind !== "future") return null;
  // Ahead, the figure is the margin: what already counts there doesn't move
  // it. No week: its first one may hold today's.
  return paceView({
    ...figures,
    forecast: plannedMargin,
    perDay: Math.floor(plannedMargin / figures.daysLeft),
    daysLeftInWeek: 0,
  });
}

/** `homePageAccounts` with what is left on each, for today's budget month. */
function accountPagesOf(
  input: ReturnType<typeof monthInputWithRules>,
  accounts: AccountWithBalance[],
  mainId: Id | null,
  summary: ShownMonthSummary,
): HomePages | null {
  const shown = homePageAccounts(accounts, mainId);
  if (!shown) return null;
  const { rules } = input;
  const { today } = summary;
  const left = accountsLeft(input, accounts, mainId, summary);
  const read = (account: AccountWithBalance) => {
    const figures = left.get(account.id);
    if (!figures) return [];
    const own = accountRules(account, rules);
    const until = budgetMonthRange(budgetMonthOf(today, own), own).end;
    const { id, name, kind } = account;
    return [{ id, name, kind, until, figures }];
  };
  return {
    pages: shown.pages.flatMap(read),
    recap: shown.recap.flatMap(read),
  };
}
