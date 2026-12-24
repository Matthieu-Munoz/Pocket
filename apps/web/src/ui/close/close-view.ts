// What the month close page shows (month-close.md § Web layout, § States;
// pocket-components § Close line row, § Leftover choice): the table of kinds
// and lines, the differences in words, the leftover choice's options, the
// closed summary's leftover line. Pure: the page computes it from the preview
// or the stored snapshot.
import {
  type Cents,
  CLOSE_COPY,
  CLOTURE_COPY,
  type CloseBundle,
  type ClosePreview,
  closeEquation,
  closeLineOverTag,
  type DateRange,
  formatMoney,
  formatRange,
  type Id,
  type Line,
  type LineKind,
  type MonthClose,
  type MonthKey,
  type MonthSnapshot,
  type MonthStartRule,
  NBSP,
  plural,
  type ReplacedOverride,
  rolloverCarryText,
  type SnapshotLine,
  sinceMonth,
  skippedRows,
  snapshotPlanned,
} from "@pocket/shared";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { appScreenOf } from "./app-screen";
import { CLOSE_TEXT } from "./close-copy";

export { appScreenOf, previousEntryUrl } from "./app-screen";

const ALWAYS = { centsMode: "always" } as const;

/** The close's URL for a month. */
export function closeHref(month: MonthKey): string {
  return `/close/${month}`;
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
 * Where the screen goes after closing (month-close.md § Step 3: "returns
 * to where it was opened"): the previous history entry's path when it is
 * one of the app's own screens (RETURN_SCREENS or Home), else Home.
 * `previous` is that entry's URL (the Navigation API), null when unknown.
 */
export function returnAfterClose(
  previous: string | null,
  origin: string,
): string {
  const screen = appScreenOf(previous, origin);
  if (!screen) return "/";
  // The screen, not what was open on it (RC22): an editor's `line`, `tx`
  // or `panel` would reopen it over the screen.
  const url = new URL(previous as string);
  const query = new URLSearchParams(
    [...url.searchParams].filter(([key]) => RETURN_QUERY.has(key)),
  ).toString();
  // An account is a screen of its own, which the fragment names.
  const place = screen === "/accounts" ? url.hash : "";
  return `${screen}${query && `?${query}`}${place}`;
}

/** The query a screen is returned to with: which month, period and range. */
const RETURN_QUERY: ReadonlySet<string> = new Set(["month", "period", "range"]);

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
  /**
   * Left _à valider_ and skipped at close (C3): _Pas ce mois-ci_ at 0 € in
   * both columns, always shown, with its usual amount beside the words.
   */
  skipped: boolean;
  /** Pencil, after _Pas ce mois-ci_: _68 € d’habitude_; null on other rows. */
  usual: string | null;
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

/** One line of the equation that ends the table, on the _Réel_ column. */
export type EquationRowView = {
  label: string;
  /** Ink, the operator before it: _− 1 191,68 €_; the first term and the result unsigned. */
  amount: string;
  /** _Reste du mois_, after the rule, weight 600. */
  result: boolean;
};

export type CloseTableView = {
  kinds: CloseKindView[];
  /**
   * Hors plan reads like the kinds (C3): its real total, _rien de prévu_
   * (pencil) where a plan goes, its count where the words go.
   */
  unplanned: { label: string; real: string; planned: string; meta: string };
  unplannedHref: string;
  /** Lines waiting under _Toutes les lignes_ (0: no toggle). */
  hiddenCount: number;
  /**
   * How the kinds, _Hors plan_ and the carries make _Reste du mois_
   * (month-close.md § Step 2, C3), read as one list (`spoken`).
   */
  equation: { rows: EquationRowView[]; spoken: string };
};

/**
 * The items a close skipped: a closed month's `effects` (none for a close
 * made before Phase 5's effects), or an open month's {@link openSkipped}.
 */
export type CloseSkipped = {
  skippedLineIds: readonly Id[];
  replacedOverrides: readonly ReplacedOverride[];
};

const NONE_SKIPPED: CloseSkipped = {
  skippedLineIds: [],
  replacedOverrides: [],
};

/**
 * An open month's skipped items: those still _à valider_, which the close
 * counts as _Pas ce mois-ci_ (C5), at the month's plan (an override of the
 * owner's included), as a closed month's `effects` keeps them.
 */
export function openSkipped(
  preview: Pick<ClosePreview, "month" | "unresolved">,
  overrides: readonly { lineId: Id; month: MonthKey; amount: Cents }[] = [],
): CloseSkipped {
  // As the server records it (and Android shows it): each line once; its
  // usual amount the owner's own non-zero override, else the line's amount.
  const skippedLineIds = [
    ...new Set(preview.unresolved.map((u) => u.lineId as Id)),
  ].sort();
  const skipped = new Set<Id>(skippedLineIds);
  return {
    skippedLineIds,
    replacedOverrides: overrides
      .filter(
        (o) =>
          o.month === preview.month && skipped.has(o.lineId) && o.amount !== 0,
      )
      .map((o) => ({ lineId: o.lineId, amount: o.amount })),
  };
}

/** _5 déc. → 4 janv._, the first month _…, depuis le 15 décembre_. */
export function closeRangeText(
  range: DateRange,
  month: MonthKey,
  rules: MonthStartRule[],
): string {
  const since = sinceMonth(month, rules);
  return since ? `${formatRange(range)}, ${since}` : formatRange(range);
}

/** The equation's figures (`closeEquation`), formatted for the _Réel_ column. */
function equationView(
  snapshot: MonthSnapshot,
  month: MonthKey,
  rules?: MonthStartRule[],
): CloseTableView["equation"] {
  const eq = closeEquation(snapshot, month, rules);
  const rows: EquationRowView[] = eq.terms.map((term, i) => {
    const money = formatMoney(term.amount, ALWAYS);
    // The first term starts the sum: no operator unless it takes away.
    const signed =
      i === 0 && term.sign === "+" ? money : `${term.sign}${NBSP}${money}`;
    return { label: term.label, amount: signed, result: false };
  });
  rows.push({
    label: CLOSE_TEXT.steps.leftover,
    amount: formatMoney(eq.result, ALWAYS),
    result: true,
  });
  return { rows, spoken: eq.spoken };
}

const KIND_ORDER = ["income", "bill", "spending", "savings"] as const;

/** _6 dépenses_ (09-content § Screen copy, _[n] dépenses_). */
function expensesCount(n: number): string {
  return `${n} ${plural(n, "dépense")}`;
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
  skipped: CloseSkipped = NONE_SKIPPED,
  /** The budget's: they name the day of the first month's opening. */
  rules?: MonthStartRule[],
): CloseTableView {
  const skips = new Map(
    skippedRows({
      lineIds: skipped.skippedLineIds,
      lines,
      replacedOverrides: skipped.replacedOverrides,
    }).map((r) => [r.lineId, r]),
  );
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
    // Largest first, as the locks list them (FO-04).
    const byAmount = [...snapshot.lines].sort((a, b) => b.actual - a.actual);
    for (const row of byAmount) {
      if (row.kind !== kind) continue;
      const line = lines.find((l) => l.id === row.lineId);
      const skip = skips.get(row.lineId as Id);
      if (skip) {
        shown.push(skippedRow(skip, month));
        continue;
      }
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
        href: lineActivityHref(row.lineId as Id, month),
        skipped: false,
        usual: null,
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
      planned: CLOSE_COPY.nothingPlanned,
      meta: expensesCount(snapshot.unplannedCount),
    },
    unplannedHref: unplannedActivityHref(month),
    hiddenCount,
    equation: equationView(snapshot, month, rules),
  };
}

/** A skipped item's row: 0 € in both columns, _Pas ce mois-ci_, its usual amount. */
function skippedRow(
  skip: ReturnType<typeof skippedRows>[number],
  month: MonthKey,
): CloseRowView {
  return {
    lineId: skip.lineId,
    name: skip.name,
    real: formatMoney(0, ALWAYS),
    planned: formatMoney(0),
    overTag: null,
    difference: CLOSE_TEXT.skip,
    over: false,
    icon: null,
    href: lineActivityHref(skip.lineId, month),
    skipped: true,
    usual: skip.meta,
  };
}

// ---- the leftover's pots ----

export type ClosePot = {
  id: Id;
  name: string;
  /** What it holds, owed back included (step 3's line after the move). */
  balance: Cents;
  /** `potAvailable`: what it holds, less what it owes back. */
  available: Cents;
  targetAmount: Cents | null;
};

/** The select's order: the pot the last close sent to first, then as stored. */
export function potsLastUsedFirst(
  pots: readonly ClosePot[],
  lastUsed: Id | null,
): ClosePot[] {
  const first = pots.filter((p) => p.id === lastUsed);
  return [...first, ...pots.filter((p) => p.id !== lastUsed)];
}

/**
 * What the close page reads (`closeBundle` over the local store): the month
 * not over, one to close first, a closed month's record, or an open month's
 * preview with the month's overrides, the pot the last close sent its
 * leftover to listed first.
 */
export type CloseData = CloseBundle;

export function closeDataOf(bundle: CloseBundle): CloseData {
  return bundle.kind === "open"
    ? { ...bundle, pots: potsLastUsedFirst(bundle.pots, bundle.lastPotId) }
    : bundle;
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

/**
 * _Valider les N_: undoing what it wrote failed too. `stayed` are the
 * steps still written, in order; `cause` is the step's own failure.
 */
export class HalfUndone extends Error {
  constructor(
    readonly stayed: readonly number[],
    cause: unknown,
  ) {
    super("Valider les N: undoing failed too", { cause });
    this.name = "HalfUndone";
  }
}

/**
 * _Valider les N_ (month-close.md § As locked): each step writes one bill
 * and returns how to undo it. A step that fails undoes the ones already
 * written, the last first, then rejects with its failure, so the slip comes
 * back whole and the failure is said; nothing stays half-applied silently.
 * When an undo fails too, it rejects with `HalfUndone`, which names the
 * steps still written, so the screen can say which bills stay (D14 XV2).
 * Written whole, it returns one undo for all of them (HZ-52), which rejects
 * the same way.
 */
export async function allOrNothing(
  steps: readonly (() => Promise<() => Promise<unknown>>)[],
): Promise<() => Promise<void>> {
  const done: (() => Promise<unknown>)[] = [];
  const undo = async () => {
    const stayed: number[] = [];
    let first: unknown;
    for (let i = done.length - 1; i >= 0; i--)
      await (done[i] as () => Promise<unknown>)().catch((failure) => {
        first ??= failure;
        stayed.unshift(i);
      });
    if (stayed.length) throw new HalfUndone(stayed, first);
  };
  try {
    for (const step of steps) done.push(await step());
  } catch (failure) {
    await undo().catch((half: HalfUndone) => {
      throw new HalfUndone(half.stayed, failure);
    });
    throw failure;
  }
  return undo;
}

/**
 * The snackbar after a `HalfUndone`: the bills still written, the ticked
 * ones validated and the unticked ones not paid, in the slip's order.
 */
export function rollbackText(
  items: readonly { lineId: string; ticked: boolean }[],
  stayed: readonly number[],
  nameOf: (lineId: string) => string,
): string {
  const left = stayed.flatMap((i) => (items[i] ? [items[i]] : []));
  const names = (ticked: boolean) =>
    left.filter((b) => b.ticked === ticked).map((b) => nameOf(b.lineId));
  return CLOTURE_COPY.rollbackFailed(names(true), names(false));
}

/**
 * What `CloseRoute` keeps on the page while Clôturer's leftover slip falls
 * (D15): the open month as it is when its write begins (`latest`: a sync may
 * have changed its figures since the press), until the slip is in.
 * With reduced motion nothing falls, so nothing is held and the closed
 * summary replaces the page at once (D14 XV2).
 */
export function closeHold<T>(
  closing: boolean,
  latest: () => T | null,
  reduced: boolean,
): T | null {
  return closing && !reduced ? latest() : null;
}
