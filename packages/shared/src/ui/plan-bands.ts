// Plan's bands by kind and the yearly lines it keeps listed when they aren't
// due (plan.md § Android layout notes, § Data, § Accessibility; visual
// hierarchy audit P2 and S3, audit round lane shared-views). Once for both
// apps, from domain values only (no loader, no fetch), so a local store can
// feed it unchanged. Pure: no clock, no React.
//
// Rules settled in the audit round's Decisions:
// - A group's band is the kind of its first active line in line order
//   (`sortOrder`, the same every month), so a group never jumps between bands
//   from one month to the next. A group with no active line sits in
//   _Dépenses au fil du mois_, the default kind of a new line. An archived group,
//   shown in the months it still planned, is banded by the lines archived
//   with it; a line archived before it counts no more than it did then.
// - Each line counts in its own kind's subtotal with `planSummary`'s rule (a
//   bill paid from a pot stays out of _Dépenses à date fixe_), so the bands always add up
//   to the receipt, even when a group's own total differs from its band's
//   share.
// - A band with no group is left out, unless a line of its kind sits in a
//   group of another band: its subtotal still shows (with no group under it),
//   or the bands wouldn't add up to _Dépenses prévues_.
import type { Group } from "../domain/groups";
import { LINE_KINDS, type Line, type LineKind } from "../domain/lines";
import type { Cents, Id, MonthKey } from "../domain/primitives";
import { parseMonthKey } from "../domain/primitives";
import { addMonths, type MonthStartRule } from "../engine/calendar";
import { ignoredIn, linesPaidIn } from "../engine/first-month";
import {
  lastMonthOf,
  plannedAmount,
  scheduledIn,
  usualAmount,
} from "../engine/schedule";
import type { PlanContext, PlannedLine, PlanSummary } from "../engine/types";
import { monthName } from "../format/dates";
import { formatMoney, spokenMoney } from "../format/money";
import { openingLabelOf } from "./first-month";

/**
 * The bands in Plan's order, the locked prototype's and Plan board's
 * (`views/plan-board.ts`): the line kinds' own order (AP-06).
 */
export const PLAN_BAND_ORDER: readonly LineKind[] = LINE_KINDS;

/** 09-content § Glossary: the bands' titles (h2). */
export const PLAN_BAND_TITLES: Record<LineKind, string> = {
  income: "Revenus",
  bill: "Dépenses à date fixe",
  savings: "Épargne",
  spending: "Dépenses au fil du mois",
};

export type PlanBand = {
  kind: LineKind;
  /** Σ this kind's lines planned this month (carry included), `planSummary`'s rule. */
  subtotal: Cents;
  /** The groups placed in this band, in the owner's order. */
  groupIds: Id[];
};

/**
 * The kind a group is banded by: its first active line's (line order, the
 * same every month), skipping bills paid from a pot, which never count in
 * _Dépenses à date fixe_ (`planSummary`); a group of only those keeps its first line's
 * kind; an empty group is spending. The lines archived with a group still
 * say where it was (P20), the ones `group.unarchive` brings back; a line
 * archived before its group doesn't.
 */
function bandOf(group: Group, lines: readonly Line[]): LineKind {
  const since = group.archivedAt;
  const active = lines
    .filter(
      (l) =>
        l.groupId === group.id &&
        (l.archivedAt === null || (since !== null && l.archivedAt >= since)),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const first =
    active.find((l) => !(l.kind === "bill" && l.paidFromPotId !== null)) ??
    active[0];
  return first?.kind ?? "spending";
}

/** Whether a planned line counts in the receipt (`planSummary`: a pot-paid bill doesn't). */
function counts(p: PlannedLine): boolean {
  return !(p.line.kind === "bill" && p.line.paidFromPotId !== null);
}

/**
 * Plan's bands for a month (plan.md § Android layout notes, P2): income,
 * bill, spending, savings, each with its subtotal and its groups in the
 * owner's order; empty bands left out. _Revenus_ equals _Revenus prévus_
 * and the other three add up to _Dépenses prévues_.
 */
export function planBands({
  groups,
  lines,
  planned,
}: {
  groups: readonly Group[];
  lines: readonly Line[];
  planned: readonly PlannedLine[];
}): PlanBand[] {
  const ordered = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  return PLAN_BAND_ORDER.map((kind) => ({
    kind,
    subtotal: planned
      .filter((p) => p.line.kind === kind && counts(p))
      .reduce((sum, p) => sum + p.planned + p.carried, 0),
    groupIds: ordered.filter((g) => bandOf(g, lines) === kind).map((g) => g.id),
  })).filter((band) => band.groupIds.length > 0 || band.subtotal !== 0);
}

/** A band's spoken label: _Dépenses à date fixe, 1188 euros 48 prévus._ */
export function spokenBandLabel(
  band: Pick<PlanBand, "kind" | "subtotal">,
): string {
  return `${PLAN_BAND_TITLES[band.kind]}, ${spokenMoney(band.subtotal, { planned: true })}.`;
}

/**
 * The receipt read as one stop, in its order (plan.md § Accessibility):
 * _Revenus prévus 2580 euros, dépenses prévues 2027 euros 65, marge prévue
 * 552 euros 35._ A negative margin says _moins_. The first month starts with
 * its opening, _Sur tes comptes au 15 décembre 1200 euros_ (`rules` name the
 * day).
 */
export function planReceiptLabel(
  summary: PlanSummary,
  rules?: MonthStartRule[],
): string {
  const income =
    summary.opening === undefined
      ? "Revenus"
      : `${openingLabelOf(rules)} ${spokenMoney(summary.opening)}, revenus`;
  return `${income} prévus ${spokenMoney(summary.income)}, dépenses prévues ${spokenMoney(summary.expenses)}, marge prévue ${spokenMoney(summary.margin)}.`;
}

/** A line of `ignoredLines`. */
export type IgnoredLine = {
  lineId: Id;
  /** What it would have planned, in pencil; 0 when `paid`. */
  amount: Cents;
  /**
   * With a payment the month counts as well (typed since the start): not
   * _avant Pocket_ but an ordinary line at 0, the month planning nothing more.
   */
  paid: boolean;
};

/**
 * The lines whose payment of the month the first month's opening already
 * holds: planned by their schedule, in no total, yet listed in their group
 * (_avant Pocket_, in pencil, or at 0 when `paid`), the month open or closed.
 * In the order given; none without a start or in another month.
 * `ctx.transactions` are the month's rows or every one.
 */
export function ignoredLines(
  lines: readonly Line[],
  month: MonthKey,
  ctx: PlanContext,
): IgnoredLine[] {
  const counted = linesPaidIn(month, ctx);
  return lines
    .filter(
      (l) =>
        l.archivedAt === null &&
        scheduledIn(l, month, ctx) &&
        ignoredIn(l, month, ctx),
    )
    .map((l) => {
      const paid = counted.has(l.id);
      return {
        lineId: l.id,
        amount: paid ? 0 : usualAmount(l, month, ctx),
        paid,
      };
    });
}

export type NotDueLine = {
  lineId: Id;
  /** What it plans in `dueMonth` (its yearly amount, or that month's override). */
  amount: Cents;
  /** The next month it falls in. */
  dueMonth: MonthKey;
};

/**
 * The yearly lines Plan keeps listed in a month they aren't due (S3): active
 * (not archived), started, not ended, with an occurrence in the next twelve
 * months. In the order given. They count in neither their group's total nor
 * the month's figures.
 */
export function notDueLines(
  lines: readonly Line[],
  month: MonthKey,
  ctx: PlanContext,
): NotDueLine[] {
  const result: NotDueLine[] = [];
  for (const line of lines) {
    if (line.frequency !== "yearly" || line.archivedAt !== null) continue;
    if (line.startMonth > month) continue;
    const last = lastMonthOf(line, ctx);
    if (last !== null && last < month) continue;
    if (scheduledIn(line, month, ctx)) continue;
    for (let i = 1; i <= 12; i += 1) {
      const next = addMonths(month, i);
      if (scheduledIn(line, next, ctx)) {
        result.push({
          lineId: line.id,
          amount: plannedAmount(line, next, ctx),
          dueMonth: next,
        });
        break;
      }
    }
  }
  return result;
}

/**
 * A not-due line's amount slot, pencil: _29,99 € · en mars_. The month is
 * named without its year: it falls within the next twelve months.
 */
export function notDueAmountText(amount: Cents, dueMonth: MonthKey): string {
  const [, m] = parseMonthKey(dueMonth);
  return `${formatMoney(amount)} · en ${monthName(m, "long")}`;
}
