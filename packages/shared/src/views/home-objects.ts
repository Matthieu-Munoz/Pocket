import { renewalSlips } from "./renewals";
// Home's objects (docs/design/components/pocket-objects.md) from the local
// state: what `ui/objects` draws, gathered once for both apps. Pure.

import type { Cents, Id } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { accountPath } from "../engine/account-path";
import { addMonths } from "../engine/calendar";
import { lineHistory } from "../engine/line-history";
import { rowsOfMonth } from "../engine/month";
import { potCovered, potTargetPace } from "../engine/pots";
import { comingMonths } from "../engine/projection";
import type { PurchaseInput } from "../engine/purchase";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { pendingExpenseName } from "../ui/accounts";
import { lineIcon } from "../ui/group-icons";
import {
  type AccountObjects,
  type AccountPathView,
  type AccountSheetView,
  accountObjects,
  accountPathView,
  accountSheetView,
  type FigureView,
  figureView,
  type ObjectAccount,
  potColor,
  potsView,
  type SlipFacts,
  type SpendingBarsInput,
  spendingBars,
  type TicketsView,
  ticketsView,
  transferFact,
} from "../ui/objects";
import { checkInReviewOf } from "./checkin";
import type { HomeBundle } from "./home";
import { monthInputWithRules } from "./month-input";
import { inReadScope } from "./read-scope";
import { newestFirst } from "./rows";
import { getTransactionOf } from "./services";

type HomeMonth = Extract<HomeBundle, { kind: "month" }>;

export type HomeObjects = {
  figure: FigureView;
  /** With the device's own part (`SlipDevice`), `slipsView`'s input. */
  slips: SlipFacts;
  lines: ReturnType<typeof spendingBars>;
  /** Today's budget month only, as what follows. */
  tickets: TicketsView | null;
  /** Null without an account. `sheets`: every row's, the path's and each card's. */
  accounts:
    | (AccountObjects & {
        path: AccountPathView;
        sheets: Record<Id, AccountSheetView>;
      })
    | null;
  /** Null without a pot. */
  pots: ReturnType<typeof potsView> | null;
  /** _Tester un achat_, on today's month whichever is shown. */
  purchase: PurchaseInput;
};

/**
 * `home`: `homeBundle`'s answer for the same state. `forecast`: today's budget
 * month's _Reste à dépenser_, whichever month is shown.
 */
export function homeObjects(
  state: LocalState,
  home: HomeMonth,
  forecast: Cents,
): HomeObjects {
  return inReadScope(state, () => homeObjectsOnce(state, home, forecast));
}

// homeObjects, outside its read scope.
function homeObjectsOnce(
  state: LocalState,
  home: HomeMonth,
  forecast: Cents,
): HomeObjects {
  const { today, rules, current, info, summary, lines, groups } = home;
  const shown = monthInputWithRules(state, rules, info.month);
  const now =
    info.month === current ? shown : monthInputWithRules(state, rules, current);
  const isCurrent = home.monthKind === "current";
  // A line's own icon (D14.6): the objects draw the group's, so it goes on here.
  const ownIcon = <T extends { icon: string }>(view: T, lineId: Id): T => ({
    ...view,
    icon: lineIcon(lines.find((l) => l.id === lineId) ?? {}, view),
  });
  const bars = spendingBars({
    kind: home.monthKind,
    progress: progressShown(summary),
    kinds: home.lineKinds,
    lines,
    groups,
    calendar: shown,
    history: new Map(
      isCurrent
        ? summary.lines.map((p) => [
            p.lineId,
            lineHistory(shown, p.lineId, today),
          ])
        : [],
    ),
    unplanned: unplannedShown(summary),
    unplannedRows: unplannedRows(shown),
  });
  const tickets = isCurrent
    ? ticketsView({
        due: summary.due,
        today,
        monthEnd: info.range.end,
        lines,
        groups,
        accounts: home.allAccounts,
        defaultAccountId: home.defaultAccountId,
      })
    : null;
  return {
    figure: figureView({
      ...summary,
      kind: home.monthKind,
      pots: home.pots,
      pace: home.pace,
    }),
    slips: {
      ...slipFacts(state, home, forecast),
      ...(isCurrent ? { renewals: renewalSlips(now, today) } : {}),
    },
    lines: { ...bars, bars: bars.bars.map((b) => ownIcon(b, b.id)) },
    tickets: tickets && {
      ...tickets,
      days: tickets.days.map((d) => ({
        ...d,
        tickets: d.tickets.map((t) => ownIcon(t, t.lineId)),
      })),
    },
    accounts: isCurrent ? accountsOf(home, shown) : null,
    pots: isCurrent ? potsOf(home, shown) : null,
    purchase: {
      month: current,
      forecast,
      coming: comingMonths(now, addMonths(current, 1), 2, today),
    },
  };
}

/**
 * A closed month's lines as its close froze them, like the figure above them:
 * a later change is said once, by _Modifié après clôture_. A totals-only
 * snapshot has no lines: the live ones.
 */
function progressShown({
  close,
  lines,
}: HomeMonth["summary"]): HomeMonth["summary"]["lines"] {
  const closed = new Map(close?.snapshot.lines.map((l) => [l.lineId, l]));
  return lines.map((line) => {
    const at = closed.get(line.lineId);
    return at ? { ...line, planned: at.planned, spent: at.actual } : line;
  });
}

const unplannedShown = ({ close, unplanned }: HomeMonth["summary"]) =>
  close
    ? {
        amount: close.snapshot.unplanned,
        count: close.snapshot.unplannedCount,
      }
    : unplanned;

function slipFacts(
  state: LocalState,
  home: HomeMonth,
  forecast: Cents,
): SlipFacts {
  const { today, summary, lines } = home;
  const due = summary.checkIn;
  const potName = (id: Id | null) =>
    home.pots.find((p) => p.id === id)?.name ?? "";
  return {
    kind: home.monthKind,
    month: home.info.month,
    monthOver: home.monthOver,
    today,
    forecast,
    restart: home.restart,
    due: summary.due,
    lines,
    monthToClose: home.monthToClose,
    checkIn: due && {
      ...due,
      unplanned:
        checkInReviewOf(state, { today, week: due.week })?.unplanned.length ??
        0,
    },
    transfers: home.pendingTransfers.map((t) => {
      const source =
        t.sourceTransactionId === null
          ? null
          : getTransactionOf(state, t.sourceTransactionId);
      const line = lines.find((l) => l.id === source?.lineId);
      return transferFact(
        t,
        potName(t.fromPotId ?? t.toPotId),
        pendingExpenseName(source, line?.name ?? null),
      );
    }),
  };
}

/** What `unplannedOf` adds up, newest first. */
function unplannedRows(input: MonthInput): SpendingBarsInput["unplannedRows"] {
  const lineIds = new Set(input.lines.map((l) => l.id));
  return rowsOfMonth(input)
    .filter(
      (tx) =>
        tx.deletedAt === null &&
        (tx.lineId === null || !lineIds.has(tx.lineId)),
    )
    .sort(newestFirst)
    .flatMap((tx) => {
      const amount =
        tx.type === "expense"
          ? tx.amount - potCovered(tx, input.pendingTransfers)
          : tx.type === "refund"
            ? -tx.amount
            : 0;
      const name = tx.name?.trim() || tx.description?.trim() || null;
      return amount === 0 ? [] : [{ id: tx.id, name, amount }];
    });
}

function accountsOf(home: HomeMonth, input: MonthInput) {
  const { today, accounts, defaultAccountId } = home;
  const left = accountsLeft(input, accounts, defaultAccountId, home.summary);
  const all = accounts.flatMap((a): ObjectAccount[] => {
    const figures = left.get(a.id);
    const path = figures && accountPath({ input, today, left }, a.id);
    const until = path?.points.at(-1)?.day;
    return figures && until ? [{ ...a, planned: figures.left, until }] : [];
  });
  const objects = accountObjects({
    accounts: all,
    mainId: defaultAccountId,
    monthEnd: home.info.range.end,
  });
  const main = all.find((a) => a.id === objects?.mainId);
  if (!objects || !main) return null;
  const pathOf = (a: ObjectAccount) =>
    accountPath({ input, today, left }, a.id);
  const shown = new Set([...objects.rows, ...objects.cards].map((x) => x.id));
  return {
    ...objects,
    path: accountPathView(main, pathOf(main)),
    sheets: Object.fromEntries(
      all
        .filter((a) => shown.has(a.id))
        .map((a) => [a.id, accountSheetView(a, pathOf(a))]),
    ),
  };
}

function potsOf(home: HomeMonth, input: MonthInput) {
  const pots = home.pots.filter((p) => p.archivedAt === null);
  if (pots.length === 0) return null;
  return potsView(
    pots.map((pot) => ({
      id: pot.id,
      name: pot.name,
      icon: pot.icon,
      color: potColor(pot.id, home),
      balance: pot.balance,
      // A set-aside pot aims at its bill.
      goal: potTargetPace(pot, input, home.today).targetAmount,
    })),
  );
}
