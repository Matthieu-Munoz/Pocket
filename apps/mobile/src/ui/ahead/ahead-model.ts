// Les mois à venir on the phone (ahead.md § Android layout: coming months,
// § States, § Accessibility; pocket-components § Coming month row). Pure: the
// rows come from the cache (`aheadFor`, today's month input), so the list
// works offline as online (ahead.md § States, Offline (Android)).
//
// - 12 months from the month after today's; the current month is Home's.
// - Planned amounts drop zero cents (`2 580 €`); the margin keeps the real
//   minus sign (`−120 €`).
// - The bar's scale is shared by all rows: the span from the most negative
//   margin to the largest positive one is the full width; with a negative
//   month the zero line moves right to make room.
// - A row shows what changed (audit H2, wave 7g): the margin carries its
//   difference from the month above, and _Revenus_ shows only when it isn't
//   the same; the first row, with no month above it, shows it once. The
//   spoken row keeps every figure: nothing above it can be looked back at.
// - Chips: a pot reaching its target, a pot-paid bill, a loan or instalment
//   ending, at most three (two then _+n_ when there are more). A plan over
//   the income and a pot short of its bill are sentences under the bar.
import {
  type AheadResponse,
  addMonths,
  budgetMonthOf,
  type Cents,
  capitalize,
  comingMonths,
  formatMoney,
  formatMonth,
  type Id,
  type IsoDate,
  type LocalState,
  type Milestone,
  type MilestoneNames,
  type MonthInput,
  type MonthKey,
  milestones,
  milestoneText,
  monthInputFor,
  monthName,
  parseMonthKey,
  plannedAmount,
  settingsResponseOf,
  spokenMoney,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { aheadFor, comingMonthsInput } from "@/data/close";
import type { LocalData } from "@/data/view";
import { arrivalDelay } from "../plan/choreography";
import type { SymbolName } from "../system/Icon";

export const AHEAD_COPY = {
  lines: "Lignes",
  ahead: "À venir",
  title: "Les mois à venir",
  subtitle: "Calculés à partir du plan.",
  margin: "Marge prévue",
  income: "Revenus",
  expenses: "Dépenses prévues",
  empty: "Rien de prévu pour l’instant",
  addLine: "Ajouter une ligne",
  seeProjection: "Voir la projection",
} as const;

/** Where the bar sits, as fractions of the row's width. */
export type BarGeometry = {
  start: number;
  width: number;
  /** The zero line, only when some month is negative. */
  zero: number | null;
};

export type ProjectionChip = { text: string; icon: SymbolName };

export type ComingMonthRowView = {
  month: MonthKey;
  /** _Janvier 2027_: the year always shown. */
  title: string;
  margin: Cents;
  income: Cents;
  /** Dépenses à date fixe, épargne and dépenses au fil du mois planned. */
  expenses: Cents;
  marginText: string;
  /**
   * The margin's difference from the month above it, _+195 €_, _−44,99 €_
   * (audit H2); null on the first row and when the margin is the same.
   */
  changeText: string | null;
  /** _Revenus_ shows: the first row, and where the income changes (H2). */
  showIncome: boolean;
  bar: BarGeometry;
  chips: ProjectionChip[];
  /** Chips not shown (_+2_); 0 when all fit. */
  more: number;
  /** _Le plan dépasse les revenus de 120 €._, a pot short of its bill. */
  notes: string[];
  /** The row as one focus stop. */
  spoken: string;
};

export type AheadView =
  | { kind: "empty" }
  | { kind: "rows"; rows: ComingMonthRowView[] };

/** Names and icons the chips need. */
export type AheadNames = {
  pots: (MilestoneNames["pots"][number] & { icon: string })[];
  accounts: MilestoneNames["accounts"];
  lines: (MilestoneNames["lines"][number] & { icon?: string })[];
};

const CHIP_KINDS = new Set<Milestone["kind"]>([
  "potTarget",
  "potPaysBill",
  "loanEnd",
]);
const MAX_CHIPS = 3;
const LOAN_ICON: SymbolName = "request_quote";

const planned = (cents: Cents) => formatMoney(cents, { centsMode: "hideZero" });

/** Bar geometry on the shared scale (pocket-components § Coming month row, The bar). */
export function barGeometry(
  margin: Cents,
  largest: Cents,
  deepest: Cents,
): BarGeometry {
  const pos = Math.max(0, largest);
  const neg = Math.max(0, -deepest);
  const span = pos + neg;
  if (span === 0) return { start: 0, width: 0, zero: null };
  const zero = neg / span;
  const width = Math.abs(margin) / span;
  return {
    start: margin < 0 ? zero - width : zero,
    width,
    zero: neg > 0 ? zero : null,
  };
}

/**
 * A bar's anchor (ahead.md § Motion): the zero line (or the start, with no
 * negative month), and its signed extent: leftwards for a negative month.
 * It grows from zero at the anchor.
 */
export function barTarget(bar: BarGeometry): {
  anchor: number;
  extent: number;
} {
  const negative = bar.zero !== null && bar.start < bar.zero;
  return negative
    ? { anchor: bar.start + bar.width, extent: -bar.width }
    : { anchor: bar.start, extent: bar.width };
}

export type BarEdges = { left: number; right: number };

/** The bar's left and right edges, in fractions of the row. */
export function barEdges(bar: BarGeometry): BarEdges {
  return { left: bar.start, right: bar.start + bar.width };
}

/**
 * Where a bar starts on first display: nothing at its anchor (it grows from
 * zero, ahead.md § Motion), or at its value with reduced motion.
 */
export function barFirstEdges(bar: BarGeometry, reduced: boolean): BarEdges {
  if (reduced) return barEdges(bar);
  const { anchor } = barTarget(bar);
  return { left: anchor, right: anchor };
}

/**
 * How a bar moves to its edges: on first display it grows after its row's
 * stagger; a later change (a plan edit) morphs at once; reduced motion:
 * null, it sits at its value. `"wait"`: the first grow waits for the row's
 * measure (`measured`), since the bar stays clipped to nothing until then:
 * started on mount, the grow ran out unseen and the bars popped in nearly
 * grown (the gate's second pass, 11 December).
 */
export function barAnimation(
  first: boolean,
  reduced: boolean,
  index: number,
  measured: boolean,
): { delay: number } | "wait" | null {
  if (reduced) return null;
  if (first && !measured) return "wait";
  return { delay: first ? barGrowDelay(index) : 0 };
}

/** No −0 in a transform. */
function px(n: number): number {
  "worklet";
  return n === 0 ? 0 : n;
}

/**
 * The bar's three layers, all transforms (Android drew a width animated on
 * the UI thread at its first frames' size): a row-wide clip moved to `left`;
 * inside it the row-wide bar (hatch and outline) moved to end at `right`, so
 * only [left, right] shows, rounded at both ends; in the bar, a second
 * outline moved back to `left` draws the left end's stroke. `rowWidth` is
 * the measured row: hidden until then.
 */
export function barLayers(
  left: number,
  right: number,
  rowWidth: number,
): {
  clip: { opacity: number; transform: { translateX: number }[] };
  slide: { transform: { translateX: number }[] };
  cap: { transform: { translateX: number }[] };
} {
  "worklet";
  const slide = (right - 1 - left) * rowWidth;
  return {
    clip: {
      opacity: rowWidth > 0 ? 1 : 0,
      transform: [{ translateX: px(left * rowWidth) }],
    },
    slide: { transform: [{ translateX: px(slide) }] },
    cap: { transform: [{ translateX: px(-slide) }] },
  };
}

/**
 * The bar's width before its row's layout event: the list spans the window
 * and the row has `space.4` each side. The grow starts on it with the row;
 * the layout event only corrects it (and was answered late by a busy JS
 * thread, so a grow waiting for it ran seconds late, gate 5c).
 */
export function barWidthEstimate(windowWidth: number): number {
  return Math.max(0, windowWidth - 2 * space[4]);
}

/** Bars grow `stagger-list` apart, rows after the eighth with the eighth. */
export function barGrowDelay(index: number): number {
  return arrivalDelay(index);
}

function chipIcon(m: Milestone, names: AheadNames): SymbolName {
  if (m.kind === "loanEnd") {
    const line = names.lines.find((l) => l.id === m.lineId);
    return (line?.icon as SymbolName | undefined) ?? LOAN_ICON;
  }
  const pot = names.pots.find((p) => p.id === m.potId);
  return (pot?.icon as SymbolName | undefined) ?? "savings";
}

/** The rows of Les mois à venir from `GET ahead`'s shape. */
export function comingMonthRows(
  ahead: AheadResponse,
  names: AheadNames,
  billFor?: BillFor,
): ComingMonthRowView[] {
  const margins = ahead.months.map((m) => m.margin);
  const largest = Math.max(0, ...margins);
  const deepest = Math.min(0, ...margins);
  return ahead.months.map((m, i) => {
    const above = i > 0 ? ahead.months[i - 1] : undefined;
    const change = above ? m.margin - above.margin : 0;
    const title = capitalize(formatMonth(m.month, "long"));
    const expenses = m.bills + m.savings + m.spending;
    const ofMonth = ahead.milestones.filter((x) => x.month === m.month);
    const allChips = ofMonth
      .filter((x) => CHIP_KINDS.has(x.kind))
      .flatMap((x): ProjectionChip[] => {
        const text = milestoneText(x, names);
        return text ? [{ text, icon: chipIcon(x, names) }] : [];
      });
    const notes = ofMonth
      .filter((x) => !CHIP_KINDS.has(x.kind))
      .flatMap((x) => milestoneText(x, withBill(names, x, billFor)) ?? []);
    const fits = allChips.length <= MAX_CHIPS;
    const chips = fits ? allChips : allChips.slice(0, MAX_CHIPS - 1);
    const parts = [
      title,
      `marge prévue ${spokenMoney(m.margin)}`,
      ...(above && change !== 0 ? [spokenChange(change, above.month)] : []),
      `revenus ${spokenMoney(m.income, { planned: true })}`,
      `dépenses prévues ${spokenMoney(expenses)}`,
      ...allChips.map((c) => lowerFirst(c.text)),
    ];
    const spoken = [`${parts.join(", ")}.`, ...notes].join(" ");
    return {
      month: m.month,
      title,
      margin: m.margin,
      income: m.income,
      expenses,
      marginText: planned(m.margin),
      changeText:
        change === 0
          ? null
          : formatMoney(change, { sign: "ledger", centsMode: "hideZero" }),
      showIncome: m.income !== above?.income,
      bar: barGeometry(m.margin, largest, deepest),
      chips,
      more: allChips.length - chips.length,
      notes,
      spoken,
    };
  });
}

/** A pot-paid bill's planned amount in a month (a potShort's sentence needs it). */
export type BillFor = (lineId: Id, month: MonthKey) => Cents | undefined;

function withBill(
  names: AheadNames,
  m: Milestone,
  billFor: BillFor | undefined,
): AheadNames {
  if (m.kind !== "potShort" || m.lineId === null || !billFor) return names;
  const bill = billFor(m.lineId, m.month);
  if (bill === undefined) return names;
  return {
    ...names,
    lines: names.lines.map((l) =>
      l.id === m.lineId ? { ...l, planned: bill } : l,
    ),
  };
}

/** _195 euros de plus qu’en juin_. */
function spokenChange(change: Cents, above: MonthKey): string {
  const name = monthName(parseMonthKey(above)[1], "long");
  return `${spokenMoney(Math.abs(change))} de ${change > 0 ? "plus" : "moins"} qu’en ${name}`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase("fr") + text.slice(1);
}

/** Names and icons for the chips, from the cache (a line's icon is its group's). */
function namesFor(
  data: Pick<LocalData, "groups" | "pots" | "accounts" | "lines">,
): AheadNames {
  const groupIcon = new Map(data.groups.map((g) => [g.id, g.icon]));
  return {
    pots: data.pots.map((p) => ({ id: p.id, name: p.name, icon: p.icon })),
    accounts: data.accounts.map((a) => ({ id: a.id, name: a.name })),
    lines: data.lines.map((l) => ({
      id: l.id,
      name: l.name,
      icon: groupIcon.get(l.groupId),
    })),
  };
}

/** Les mois à venir from the phone's data; empty before setup or with no line. */
export function aheadView(data: LocalData, today: IsoDate): AheadView {
  if (!data.lines.some((l) => l.archivedAt === null)) return { kind: "empty" };
  const ahead = aheadFor(data, today);
  const input = comingMonthsInput(data, today);
  if (!ahead || !input) return { kind: "empty" };
  const billFor: BillFor = (lineId, month) => {
    const line = data.lines.find((l) => l.id === lineId);
    return line ? plannedAmount(line, month, input) : undefined;
  };
  return {
    kind: "rows",
    rows: comingMonthRows(ahead, namesFor(data), billFor),
  };
}

/** Ahead's reads from the local store: the coming months and today's month's input. */
export type AheadStore = { ahead: AheadResponse; input: MonthInput } | null;

/** The next 12 months from the store (`aheadOf`, the web's `GET ahead`); null before setup's start day. */
export function buildAhead(state: LocalState, today: IsoDate): AheadStore {
  const { rules } = settingsResponseOf(state);
  if (rules.length === 0) return null;
  // One input for today's month and the 12 after it (F2-8): `aheadOf`
  // derived the same input again, every closed month's late change with it.
  const current = budgetMonthOf(today, rules);
  const input = monthInputFor(state, current);
  const from = addMonths(current, 1);
  return {
    ahead: {
      months: comingMonths(input, from, 12, today),
      milestones: milestones(input, from, 12, today),
    },
    input,
  };
}

/** `aheadView` over the store's reads (local-first, Task RMT1). */
export function aheadViewOf(
  read: AheadStore,
  data: Pick<LocalData, "groups" | "pots" | "accounts" | "lines">,
): AheadView {
  if (!read?.input.lines.some((l) => l.archivedAt === null))
    return { kind: "empty" };
  const { input } = read;
  const billFor: BillFor = (lineId, month) => {
    const line = input.lines.find((l) => l.id === lineId);
    return line ? plannedAmount(line, month, input) : undefined;
  };
  return {
    kind: "rows",
    rows: comingMonthRows(read.ahead, namesFor(data), billFor),
  };
}
