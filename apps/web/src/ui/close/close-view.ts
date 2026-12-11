// What the month close page shows (month-close.md § Web layout, § States;
// pocket-components § Close line row, § Leftover choice): the table of kinds
// and lines, the differences in words, the leftover choice's options, the
// closed summary's leftover line, and Home's links to the close. Pure: the
// page computes it from the preview or the stored snapshot.
import {
  addMonths,
  alreadySentText,
  type Cents,
  closeLineOverTag,
  formatMoney,
  type HomeBanner,
  type HomeMonthKind,
  type Id,
  type IsoDate,
  type Line,
  type LineKind,
  leftoverExplanation,
  leftoverTitle,
  type MonthClose,
  type MonthInfo,
  type MonthKey,
  type MonthSnapshot,
  type MonthStartRule,
  monthToClose,
  NBSP,
  type PendingTransfer,
  partialCoverText,
  potAfterMoveText,
  rolloverCarryText,
  type SnapshotLine,
  snapshotPlanned,
} from "@pocket/shared";
import { PENDING_HREF } from "@/ui/activity/detail";
import { afterCloseHref } from "@/ui/activity/query";
import { lineActivityHref, unplannedActivityHref } from "@/ui/home/home-view";
import {
  CLOSE_TEXT,
  closeAction,
  monthWord,
  remainingNotCounted,
} from "./close-copy";

const ALWAYS = { centsMode: "always" } as const;

/** The close's URL for a month. */
export function closeHref(month: MonthKey): string {
  return `/close/${month}`;
}

/**
 * _Modifié après clôture_'s link (wave 5d, decision 1): Activity on the
 * closed month's operations added or edited after its close.
 */
export function lateChangeHref(month: MonthKey): string {
  return afterCloseHref(month);
}

/**
 * A reopen's way back to the steps (wave 5d): the summary replaces its URL
 * with this one, and that month's steps, on arrival, focus their h1 (the
 * overflow that opened the dialog is gone) and drop the flag from the URL,
 * so it is read once and only by that mount.
 */
export function reopenedHref(month: MonthKey): string {
  return `${closeHref(month)}?reopened=1`;
}

/** Whether the steps arrived from a reopen (`?reopened=1`). */
export function titleFocusRequested(params: URLSearchParams): boolean {
  return params.get("reopened") === "1";
}

/**
 * Where focus goes when step 1's list changes: the last due item left
 * (validated or skipped), so its section goes, and nothing holds focus
 * (the pressed button went with its row): the next step's heading,
 * _Lignes_. Null otherwise.
 */
export function focusAfterDue(
  before: number,
  after: number,
  focusLost: boolean,
): "close-lines" | null {
  return before > 0 && after === 0 && focusLost ? "close-lines" : null;
}

/**
 * The app's own screens the close may return to (the (app) routes):
 * Home, Plan, Activity, Comptes, À venir, reports, subscriptions,
 * settings. Never the sign-in, the setup, a close or a form.
 */
const RETURN_SCREENS = [
  "/plan",
  "/activity",
  "/accounts",
  "/ahead",
  "/reports",
  "/subscriptions",
  "/settings",
];

/**
 * Where the screen goes after closing (month-close.md § Step 3: "returns
 * to where it was opened"): the previous history entry's path when it is
 * one of the app's own screens (RETURN_SCREENS or Home), else Home.
 * `previous` is that entry's URL (the Navigation API), null when unknown.
 */
export function returnAfterClose(
  previous: string | null,
  origin: string,
): string {
  if (!previous) return "/";
  let url: URL;
  try {
    url = new URL(previous);
  } catch {
    return "/";
  }
  if (url.origin !== origin) return "/";
  const path = url.pathname;
  const screen =
    path === "/" ||
    RETURN_SCREENS.some((s) => path === s || path.startsWith(`${s}/`));
  return screen ? `${path}${url.search}` : "/";
}

// ---- the table ----

export type DifferenceView = { text: string; icon: "redo" | null };

/**
 * A line's difference in words: _3,20 € de plus que prévu_, _8,70 € de
 * moins que prévu_, _Comme prévu_, _Rien dépensé_ (a spending line), and a
 * rollover line's carry (`redo`): _30 € reportés sur décembre_.
 */
export function differenceText(
  row: SnapshotLine,
  month: MonthKey,
): DifferenceView {
  const carry = rolloverCarryText(row.rolloverCarry, month);
  if (carry) return { text: carry, icon: "redo" };
  if (row.kind === "spending" && row.actual === 0 && row.planned > 0) {
    return { text: CLOSE_TEXT.nothingSpent, icon: null };
  }
  const diff = row.actual - row.planned;
  if (diff === 0) return { text: CLOSE_TEXT.asPlanned, icon: null };
  return {
    text: `${formatMoney(Math.abs(diff))} ${diff > 0 ? "de plus" : "de moins"} que prévu`,
    icon: null,
  };
}

export type CloseRowView = {
  lineId: Id;
  name: string;
  /** _141,30 €_; _0,00 €_ when nothing was spent. */
  real: string;
  /** Pencil: _150 €_. */
  planned: string;
  /**
   * Over its plan (round 2, item 7): Home's `+20 €` tag after the planned
   * figure, not spoken (the difference says it); null when not over or income.
   */
  overTag: string | null;
  difference: string;
  /** The words say an overspend: ink (`pocket.over`), a tone step, never a color. */
  over: boolean;
  icon: "redo" | null;
  href: string;
};

export type CloseKindView = {
  kind: Exclude<LineKind, never>;
  label: string;
  /** Ink. */
  real: string;
  /** Pencil. */
  planned: string;
  headingLevel: 3;
  /** Lines that differ, spending and rollover lines: always shown. */
  shown: CloseRowView[];
  /** Income, bills and savings equal to their plan: under _Toutes les lignes_. */
  hidden: CloseRowView[];
};

export type CloseTableView = {
  kinds: CloseKindView[];
  unplanned: { label: string; real: string; meta: string };
  unplannedHref: string;
  /** Lines waiting under _Toutes les lignes_ (0: no toggle). */
  hiddenCount: number;
};

const KIND_ORDER = ["income", "bill", "spending", "savings"] as const;

/** _6 dépenses_ (09-content § Screen copy, _[n] dépenses_). */
function expensesCount(n: number): string {
  return n === 1 ? "1 dépense" : `${n} dépenses`;
}

/**
 * The table (month-close.md § Web layout): kinds in plan order with their
 * real and planned totals, their lines in snapshot (plan) order, then _Hors
 * plan_ real only. A totals-only snapshot (no lines) shows the kinds alone.
 */
export function closeTable(
  snapshot: MonthSnapshot,
  lines: readonly Line[],
  month: MonthKey,
): CloseTableView {
  const range = snapshot.range;
  const totals: Record<(typeof KIND_ORDER)[number], [Cents, Cents]> = {
    income: [snapshot.income, snapshot.planned.income],
    bill: [snapshot.bills, snapshot.planned.bills],
    spending: [snapshot.spending, snapshot.planned.spending],
    savings: [snapshot.savings, snapshot.planned.savings],
  };
  let hiddenCount = 0;
  const kinds = KIND_ORDER.map((kind): CloseKindView => {
    const shown: CloseRowView[] = [];
    const hidden: CloseRowView[] = [];
    for (const row of snapshot.lines) {
      if (row.kind !== kind) continue;
      const line = lines.find((l) => l.id === row.lineId);
      const diff = differenceText(row, month);
      const view: CloseRowView = {
        lineId: row.lineId as Id,
        name: line?.name ?? "",
        // Nothing spent reads 0,00 € with _Rien dépensé_ (wave 5d, decision 6).
        real: formatMoney(row.actual, ALWAYS),
        planned: formatMoney(row.planned),
        overTag: closeLineOverTag(row),
        difference: diff.text,
        over: row.actual > row.planned,
        icon: diff.icon,
        href: lineActivityHref(row.lineId as Id, month, range),
      };
      const always =
        kind === "spending" ||
        row.rolloverCarry !== 0 ||
        row.actual !== row.planned;
      (always ? shown : hidden).push(view);
    }
    hiddenCount += hidden.length;
    const [real, planned] = totals[kind];
    return {
      kind,
      label: CLOSE_TEXT.kinds[kind],
      real: formatMoney(real, ALWAYS),
      planned: formatMoney(planned),
      headingLevel: 3,
      shown,
      hidden,
    };
  });
  return {
    kinds,
    unplanned: {
      label: CLOSE_TEXT.kinds.unplanned,
      real: formatMoney(snapshot.unplanned, ALWAYS),
      meta: expensesCount(snapshot.unplannedCount),
    },
    unplannedHref: unplannedActivityHref(month, range),
    hiddenCount,
  };
}

// ---- the steps ----

/** The page's sections, in order: step 1 only with due items left. */
export function stepsOf(dueCount: number): string[] {
  const { due, lines, leftover } = CLOSE_TEXT.steps;
  return dueCount > 0 ? [due, lines, leftover] : [lines, leftover];
}

export { remainingNotCounted };

// ---- the leftover choice ----

export type ClosePot = {
  id: Id;
  name: string;
  /** What it holds, owed back included (step 3's line after the move). */
  balance: Cents;
  /** `potAvailable`: what it holds, less what it owes back. */
  available: Cents;
  targetAmount: Cents | null;
};

export type LeftoverOptionValue = "pot" | "carry";

export type LeftoverOption = {
  value: LeftoverOptionValue;
  label: string;
  consequence: string;
  disabled: boolean;
  /** _Crée d’abord une poche_ (no pots). */
  note: string | null;
};

export type LeftoverChoiceView = {
  /** What is chosen: the leftover less what a done transfer already sent. */
  amount: Cents;
  title: string;
  /**
   * _Déjà mis dans la poche Voyage : 126,40 €_ (an earlier cover: _Déjà
   * couvert par la poche Voyage : 150,00 €_); null when nothing moved.
   */
  alreadySent: string | null;
  /** In order; empty when the amount is 0. */
  options: LeftoverOption[];
  /** The pots the select offers (a negative amount: only those holding something). */
  pots: ClosePot[];
  /**
   * The chosen pot's line in the card: _Voyage : 1 800,00 € sur 3 000 €_
   * (positive, a pot with a target), _La poche … couvre …_ (negative, a pot
   * short of it); null otherwise.
   */
  potLine: (pot: ClosePot) => string | null;
};

export function leftoverChoiceView(input: {
  leftover: Cents;
  alreadySent: { potId: Id; amount: Cents } | null;
  month: MonthKey;
  pots: readonly ClosePot[];
}): LeftoverChoiceView {
  const { month } = input;
  const sent = input.alreadySent;
  const amount = (input.leftover - (sent?.amount ?? 0)) as Cents;
  const next = monthWord(addMonths(month, 1));
  const sentPot = sent ? input.pots.find((p) => p.id === sent.potId) : null;
  const alreadySent =
    sent && sentPot ? alreadySentText(sentPot.name, sent.amount) : null;
  const pots =
    amount < 0 ? input.pots.filter((p) => p.available > 0) : [...input.pots];
  const noPots = pots.length === 0;
  const potOption = (label: string, consequence: string): LeftoverOption => ({
    value: "pot",
    label,
    consequence,
    disabled: noPots,
    note: noPots ? CLOSE_TEXT.noPots : null,
  });
  const keep = (consequence: string): LeftoverOption => ({
    value: "carry",
    label: `Garder pour ${next}`,
    consequence,
    disabled: false,
    note: null,
  });
  const abs = formatMoney(Math.abs(amount));
  const options: LeftoverOption[] =
    amount > 0
      ? [
          potOption(CLOSE_TEXT.toPot, CLOSE_TEXT.toPotConsequence),
          keep(`${abs} de plus à dépenser en ${next}.`),
        ]
      : amount < 0
        ? [
            keep(`${abs} de moins à dépenser en ${next}.`),
            potOption(CLOSE_TEXT.coverFromPot, CLOSE_TEXT.fromPotConsequence),
          ]
        : [];
  return {
    amount,
    title: leftoverTitle(amount),
    alreadySent,
    options,
    pots,
    potLine: (pot) => {
      if (amount > 0) return potAfterMoveText(pot, amount);
      if (amount < 0 && pot.available < -amount) {
        return partialCoverText(
          pot.name,
          pot.available,
          (-amount - pot.available) as Cents,
          month,
        );
      }
      return null;
    },
  };
}

/** The select's order: the pot the last close sent to first, then as stored. */
export function potsLastUsedFirst(
  pots: readonly ClosePot[],
  lastUsed: Id | null,
): ClosePot[] {
  const first = pots.filter((p) => p.id === lastUsed);
  return [...first, ...pots.filter((p) => p.id !== lastUsed)];
}

/** Step 3's line: _156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux._ */
export function explanation(
  snapshot: MonthSnapshot,
  lines: readonly Line[],
): string {
  return leftoverExplanation(
    snapshot,
    lines.map((l) => ({ id: l.id as Id, name: l.name })),
  );
}

// ---- the closed summary ----

/**
 * What earlier closes of the month moved, done and live, before this close:
 * `leftoverToPot` (+), `coverFromPot` (−). The engine's `alreadySent`, as
 * the close saw it.
 */
function sentBefore(
  close: MonthClose,
  transfers: readonly PendingTransfer[],
): number {
  let sent = 0;
  for (const t of transfers) {
    if (
      t.sourceMonth !== close.month ||
      t.doneAt === null ||
      t.deletedAt !== null ||
      t.createdAt >= close.closedAt
    ) {
      continue;
    }
    if (t.kind === "leftoverToPot") sent += t.amount;
    else if (t.kind === "coverFromPot") sent -= t.amount;
  }
  return sent;
}

/**
 * Under _Reste du mois_ on a closed month: _Mis dans la poche Voyage_ (a
 * negative leftover: _Clôturé, couvert par la poche Voyage_), _Gardé pour
 * décembre : 126,40 €_; null without a choice (leftover 0).
 */
export function keptOrSentText(
  close: MonthClose,
  pots: readonly { id: Id; name: string }[],
  transfers: readonly PendingTransfer[] = [],
): string | null {
  const choice = close.leftoverChoice;
  if (!choice) return null;
  if (choice.kind === "carry") {
    // Closed again after an earlier close's transfer was done: only the
    // difference was kept (_Déjà mis dans la poche Voyage_ when it closed).
    const kept = close.snapshot.leftover - sentBefore(close, transfers);
    return `Gardé pour ${monthWord(addMonths(close.month, 1))}${NBSP}: ${formatMoney(kept, ALWAYS)}`;
  }
  const pot = pots.find((p) => p.id === choice.potId);
  if (!pot) return null;
  return close.snapshot.leftover < 0
    ? `Clôturé, couvert par la poche ${pot.name}`
    : `Mis dans la poche ${pot.name}`;
}

// ---- Home ----

/**
 * The hero's text button for the close (home.md § States): _Clôturer
 * novembre_ on a past month not closed, _Voir la clôture_ on a closed one.
 */
export function closeHeroLink(
  kind: HomeMonthKind,
  month: MonthKey,
): { label: string; href: string } | null {
  if (kind === "pastOpen") {
    return { label: closeAction(month), href: closeHref(month) };
  }
  if (kind === "closed") {
    return { label: CLOSE_TEXT.seeClose, href: closeHref(month) };
  }
  return null;
}

/** The breakdown's rows that point at the close (Phase 3 left them off). */
export function heroBreakdownHref(month: MonthKey): string {
  return closeHref(month);
}

/**
 * `bannerFor`'s `monthToClose` from the months list Home already has (a
 * month is closed when its close is live): the earliest past month, from
 * the first one, not closed.
 */
export function homeMonthToClose(
  months: readonly Pick<MonthInfo, "month" | "status">[],
  rules: MonthStartRule[],
  today: IsoDate,
): MonthKey | null {
  return monthToClose(
    months
      .filter((m) => m.status === "closed")
      .map((m) => ({ month: m.month, reopenedAt: null })),
    rules,
    today,
  );
}

/**
 * Where the banner's action goes and what ✕ remembers (home.md § Banners):
 * the close banner opens that month's close and stays hidden until the next
 * app start (the session), per month; the pending transfers' one opens
 * Comptes and stays hidden until the set of transfers changes.
 */
export function bannerTarget(
  kind: HomeBanner["kind"],
  month: MonthKey | null,
  pendingKey = "",
): { href: string; key: string; storage: "session" | "local" } {
  if (kind === "monthToClose" && month !== null) {
    return {
      href: closeHref(month),
      key: `close:${month}`,
      storage: "session",
    };
  }
  return { href: PENDING_HREF, key: pendingKey, storage: "local" };
}

// ---- Plan ----

/**
 * A closed month in Plan reads its planned amounts from the snapshot
 * (`snapshotPlanned`), by line; a line the snapshot doesn't have doesn't
 * show. A totals-only snapshot has no lines: null (Plan keeps the plan's).
 */
export function closedPlanAmounts(close: MonthClose): Map<Id, Cents> | null {
  if (close.snapshot.lines.length === 0) return null;
  const amounts = new Map<Id, Cents>();
  for (const row of close.snapshot.lines) {
    const planned = snapshotPlanned(close, row.lineId as Id);
    if (planned !== null) amounts.set(row.lineId as Id, planned);
  }
  return amounts;
}
