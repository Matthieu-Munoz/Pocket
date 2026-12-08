// The schedule summary (pocket-components § Schedule summary): one French
// sentence for a line's schedule, and the Plan row's meta built on it.
//
// The rule for the start month, which the spec leaves implicit (its examples
// give Prêt auto, started in 2024, as _jusqu’à mars 2028_ alone, and Ordinateur
// as _de novembre 2026 à février 2027_): a start is named when it is still to
// come in the month shown, or when the line is an instalment purchase, whose
// span is the point. The line editor (not on Android yet) will always name it.
import {
  capitalize,
  DATED_LINE_KINDS,
  formatMonth,
  type Line,
  type MonthKey,
  monthName,
  monthsBetween,
  type PlannedLine,
  parseMonthKey,
} from "@pocket/shared";
import type { SymbolName } from "../system/Icon";
import { bounds, inMonths, PLAN_COPY, perWeek, usual } from "./copy";

export type SegmentKind = "frequency" | "months" | "day" | "mode" | "bounds";
export type ScheduleSegment = { kind: SegmentKind; text: string };

export type ScheduleOptions = {
  /** The month Plan shows. */
  month: MonthKey;
  /** Today's budget month: a month in its year is named without the year. */
  currentMonth: MonthKey;
};

const EVERY: Partial<Record<Line["frequency"], number>> = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/** _mars_ this year, _mars 2028_ another year. */
export function monthWords(month: MonthKey, currentMonth: MonthKey): string {
  const [year, m] = parseMonthKey(month);
  const [currentYear] = parseMonthKey(currentMonth);
  return year === currentYear
    ? monthName(m, "long")
    : formatMonth(month, "long");
}

function monthsSegment(line: Line, opts: ScheduleOptions): string | null {
  if (line.frequency === "once") {
    return line.anchorMonth
      ? inMonths([monthWords(line.anchorMonth, opts.currentMonth)])
      : null;
  }
  const every = EVERY[line.frequency];
  if (!every) return null;
  const anchor = line.anchorMonth ?? line.startMonth;
  const [, anchorMonth] = parseMonthKey(anchor);
  const months: number[] = [];
  for (let m = 1; m <= 12; m++) {
    if ((((m - anchorMonth) % every) + every) % every === 0) months.push(m);
  }
  return inMonths(months.map((m) => monthName(m, "long")));
}

function boundsSegment(line: Line, opts: ScheduleOptions): string | null {
  if (line.frequency === "once") return null; // its month replaces the bounds
  const showStart =
    monthsBetween(opts.month, line.startMonth) > 0 ||
    line.instalmentCount !== null;
  const end = line.endMonth;
  if (showStart && end) {
    const [startYear] = parseMonthKey(line.startMonth);
    const [endYear] = parseMonthKey(end);
    const [currentYear] = parseMonthKey(opts.currentMonth);
    // One year named, both named: _de novembre 2026 à février 2027_.
    const years = startYear !== currentYear || endYear !== currentYear;
    const words = (m: MonthKey) =>
      years ? formatMonth(m, "long") : monthWords(m, opts.currentMonth);
    return bounds.range(words(line.startMonth), words(end));
  }
  if (showStart)
    return bounds.from(monthWords(line.startMonth, opts.currentMonth));
  if (end) return bounds.until(monthWords(end, opts.currentMonth));
  return null;
}

/** The summary's segments, in order; the first one is the frequency. */
export function scheduleSegments(
  line: Line,
  opts: ScheduleOptions,
): ScheduleSegment[] {
  const segments: ScheduleSegment[] = [
    { kind: "frequency", text: PLAN_COPY.frequency[line.frequency] },
  ];
  const months = monthsSegment(line, opts);
  if (months) segments.push({ kind: "months", text: months });
  if (DATED_LINE_KINDS.includes(line.kind) && line.dueDay !== null) {
    const verb =
      PLAN_COPY.day[line.kind as keyof typeof PLAN_COPY.day] ??
      PLAN_COPY.day.bill;
    const day = line.dueDay === 1 ? PLAN_COPY.firstDay : String(line.dueDay);
    segments.push({ kind: "day", text: `${verb} ${day}` });
    segments.push({
      kind: "mode",
      text: line.automatic ? PLAN_COPY.automatic : PLAN_COPY.toConfirm,
    });
  }
  const range = boundsSegment(line, opts);
  if (range) segments.push({ kind: "bounds", text: range });
  return segments;
}

/** Joined with `, `, the first capitalised, no final period. */
export function joinSegments(segments: ScheduleSegment[]): string {
  return capitalize(segments.map((s) => s.text).join(", "));
}

const DROP_ORDER: SegmentKind[] = ["bounds", "mode", "day", "months"];

/** The droppable segments present, in the order they drop: bounds, mode, day, months. */
function droppable(segments: ScheduleSegment[]): SegmentKind[] {
  return DROP_ORDER.filter((kind) => segments.some((s) => s.kind === kind));
}

/** The segments left after dropping `drop` of them, bounds first; the frequency never drops. */
export function fitSegments(
  segments: ScheduleSegment[],
  drop: number,
): ScheduleSegment[] {
  const dropped = new Set(droppable(segments).slice(0, drop));
  return segments.filter((s) => !dropped.has(s.kind));
}

export function scheduleSummary(line: Line, opts: ScheduleOptions): string {
  return joinSegments(scheduleSegments(line, opts));
}

export type LineMeta = {
  /** The full meta text. */
  text: string;
  /** The schedule's segments when the meta is the summary (they drop to fit); null for fixed text. */
  segments: ScheduleSegment[] | null;
  /** Markers after the text (07-iconography § States and actions); they follow their words. */
  icons: SymbolName[];
};

/**
 * What a Plan row shows under the name (Line row § Variants, Plan): the
 * schedule summary; a weekly line's weekly amount; an overridden month's
 * usual amount. Then the flags as icons.
 */
export function lineMeta(p: PlannedLine, opts: ScheduleOptions): LineMeta {
  const { line } = p;
  const flags: SymbolName[] = [];
  if (line.subscription) flags.push("autorenew");
  if (line.rollover) flags.push("redo");

  if (line.frequency === "weekly") {
    const icons: SymbolName[] = ["view_week"];
    if (p.override !== null) icons.push("edit_calendar");
    return {
      text: perWeek(line.amount),
      segments: null,
      icons: [...icons, ...flags],
    };
  }
  if (p.override !== null) {
    return {
      text: usual(line.amount),
      segments: null,
      icons: ["edit_calendar", ...flags],
    };
  }
  const segments = scheduleSegments(line, opts);
  const mode: SymbolName[] = segments.some((s) => s.kind === "mode")
    ? [line.automatic ? "bolt" : "schedule"]
    : [];
  return { text: joinSegments(segments), segments, icons: [...mode, ...flags] };
}

const MODE_ICONS: ReadonlySet<SymbolName> = new Set(["bolt", "schedule"]);

/** The meta with `drop` schedule segments dropped; the mode's icon goes with its words. */
export function fitMeta(
  meta: LineMeta,
  drop: number,
): { text: string; icons: SymbolName[] } {
  if (!meta.segments || drop === 0) return meta;
  const kept = fitSegments(meta.segments, drop);
  const hasMode = kept.some((s) => s.kind === "mode");
  return {
    text: joinSegments(kept),
    icons: meta.icons.filter((i) => hasMode || !MODE_ICONS.has(i)),
  };
}

/** How many segments `fitMeta` can drop before only the frequency is left. */
export function maxDrop(meta: LineMeta): number {
  return meta.segments ? droppable(meta.segments).length : 0;
}
