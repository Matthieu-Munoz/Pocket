// The schedule summary (pocket-components § Schedule summary) and the text a
// Plan row shows and speaks (Line row § Variants, Plan; plan.md
// § Accessibility). Specified once, here, so Android and the web say exactly
// the same thing. Pure: no clock, no React.
//
// Rules the book leaves implicit, settled in the design-system repass:
// - A start month is named when it comes after the month shown, or always
//   for an instalment purchase, whose span is the point (the book's examples:
//   Prêt auto, started in 2024, reads _jusqu’à mars 2028_ alone; Ordinateur
//   reads _de novembre 2026 à février 2027_). The line editor always names it.
// - A month is named with its year only when that isn't the current year,
//   _jusqu’à_ included; a range naming one year names both.
// - The mode segment belongs to dated kinds (bill, income, savings) even
//   while a draft has no day yet; the day segment needs the day.
import type { Frequency, Line, LineKind } from "../domain/lines";
import type { MonthClose } from "../domain/months";
import {
  type IsoDate,
  type MonthKey,
  parseMonthKey,
} from "../domain/primitives";
import type { CalendarContext } from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
  occurrencesOfWeekday,
} from "../engine/calendar";
import { countedRange } from "../engine/first-month";
import { weeklyBase } from "../engine/schedule";
import {
  capitalize,
  formatMonth,
  monthName,
  weekDayName,
} from "../format/dates";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { dayOrdinal, plural } from "../format/words";
import type { Cents } from "../money";

/** The schedule fields the sentence reads (a saved line or the editor's draft). */
export type ScheduleLine = Pick<
  Line,
  | "kind"
  | "amount"
  | "frequency"
  | "weekDay"
  | "anchorMonth"
  | "dueDay"
  | "startMonth"
  | "endMonth"
  | "automatic"
  | "paidFromPotId"
  | "instalmentCount"
>;

/** A schedule whose month has dates: its account's own, from the start day on in the first month (`countedRange`). */
export type DatedScheduleLine = ScheduleLine & Pick<Line, "defaultAccountId">;

export type ScheduleContext = {
  /** The month shown (Plan's month switcher). */
  month: MonthKey;
  /** Today's budget month: a month in its year is named without the year. */
  current: MonthKey;
};

/** 09-content § Glossary, _Fréquence_ options. */
export const FREQUENCY_LABELS: Record<Frequency, string> = {
  monthly: "Tous les mois",
  weekly: "Chaque semaine",
  every2: "Tous les 2 mois",
  every3: "Tous les 3 mois",
  every6: "Tous les 6 mois",
  yearly: "Tous les ans",
  once: "Une seule fois",
};

/** 09-content § Screen copy, the line editor's _Jour_ select (weekly lines). */
export const WEEK_DAY_OPTIONS: readonly {
  value: number | null;
  label: string;
}[] = [
  { value: null, label: "Pas de jour fixe" },
  ...[1, 2, 3, 4, 5, 6, 7].map((value) => ({
    value,
    label: capitalize(weekDayName(value)),
  })),
];

/**
 * A weekly line's day, or null: no day, or not a weekly line (an editor draft
 * can keep a day while its frequency changes; the API clears it on save). A
 * draft built from a form without the field reads as no day.
 */
function weeklyDay(
  line: Pick<ScheduleLine, "frequency" | "weekDay">,
): number | null {
  return line.frequency === "weekly" ? (line.weekDay ?? null) : null;
}

/** _Chaque mercredi_ for a weekly line with a day, else the glossary option. */
function frequencyLabel(line: ScheduleLine): string {
  const day = weeklyDay(line);
  return day === null
    ? FREQUENCY_LABELS[line.frequency]
    : `Chaque ${weekDayName(day)}`;
}

const EVERY: Partial<Record<Frequency, number>> = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/** The verb before a due day, by kind (_prélevé le 5_, _reçu le 5_, _versé le 28_; R16). */
const DAY_VERB: Partial<Record<LineKind, string>> = {
  bill: "prélevé",
  income: "reçu",
  savings: "versé",
};

/** _d’Yvetot_, but _de yoga_: a y before a vowel is no vowel. */
const VOWEL = /^(?:[aeiouàâéèêëîïôûùœæ]|y(?![aeiouéèê]))/i;

/** _de mars_, _d’avril_: French elides _de_ before a vowel. */
export function withDe(word: string): string {
  return VOWEL.test(word) ? `d’${word}` : `de ${word}`;
}

/** French list: _janvier, avril, juillet et octobre_. */
export function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/** _mars_ in the current year, _mars 2028_ otherwise. */
export function monthWords(month: MonthKey, current: MonthKey): string {
  const [year, m] = parseMonthKey(month);
  const [currentYear] = parseMonthKey(current);
  return year === currentYear
    ? monthName(m, "long")
    : formatMonth(month, "long");
}

/**
 * The override sheet's amount field (plan.md § Month overrides): _Montant_,
 * the month's amount; for a weekly line an extra on top of its month base,
 * which the label says (_En plus ou en moins en janvier_; audit P15), with
 * {@link OVERRIDE_EXTRA_PLACEHOLDER} as its placeholder.
 */
export function overrideAmountLabel(
  weekly: boolean,
  month: MonthKey,
  current: MonthKey,
): string {
  return weekly
    ? `En plus ou en moins en ${monthWords(month, current)}`
    : "Montant";
}

/** A weekly extra's placeholder, signed: _+0_ (the field adds its `€`). */
export const OVERRIDE_EXTRA_PLACEHOLDER = "+0";

/** _le 5_, _le 1er_. */
export function dayLabel(day: number): string {
  return `le ${dayOrdinal(day)}`;
}

export type ScheduleSegmentKind =
  | "frequency"
  | "months"
  | "day"
  | "mode"
  | "bounds";
export type ScheduleSegment = { kind: ScheduleSegmentKind; text: string };

/** Segment 2: which months (yearly, once, every N months). */
function monthsSegment(line: ScheduleLine, current: MonthKey): string | null {
  if (line.frequency === "once") {
    return line.anchorMonth
      ? `en ${monthWords(line.anchorMonth, current)}`
      : null;
  }
  const every = EVERY[line.frequency];
  if (!every) return null;
  const [, anchor] = parseMonthKey(line.anchorMonth ?? line.startMonth);
  const months: string[] = [];
  for (let m = 1; m <= 12; m++) {
    if ((((m - anchor) % every) + every) % every === 0)
      months.push(monthName(m, "long"));
  }
  return `en ${joinAnd(months)}`;
}

/**
 * Segment 5: the bounds. _À partir de_ only for a start month still to come
 * in the month shown; a past one is left out, in the editor too (Q13).
 */
function boundsSegment(
  line: ScheduleLine,
  ctx: ScheduleContext,
): string | null {
  if (line.frequency === "once") return null; // its month replaces the bounds
  const showStart =
    line.startMonth > ctx.month || line.instalmentCount !== null;
  const end = line.endMonth;
  if (showStart && end) {
    const [startYear] = parseMonthKey(line.startMonth);
    const [endYear] = parseMonthKey(end);
    const [currentYear] = parseMonthKey(ctx.current);
    // One year named, both named: _de novembre 2026 à février 2027_.
    const years = startYear !== currentYear || endYear !== currentYear;
    const words = (m: MonthKey) =>
      years ? formatMonth(m, "long") : monthWords(m, ctx.current);
    return `${withDe(words(line.startMonth))} à ${words(end)}`;
  }
  if (showStart)
    return `à partir ${withDe(monthWords(line.startMonth, ctx.current))}`;
  if (end) return `jusqu’à ${monthWords(end, ctx.current)}`;
  return null;
}

/**
 * The summary's segments, in order; the first one is the frequency, as in
 * the glossary (capitalised).
 */
export function scheduleSegments(
  line: ScheduleLine,
  ctx: ScheduleContext,
): ScheduleSegment[] {
  const segments: ScheduleSegment[] = [
    { kind: "frequency", text: frequencyLabel(line) },
  ];
  const months = monthsSegment(line, ctx.current);
  if (months) segments.push({ kind: "months", text: months });
  const verb = DAY_VERB[line.kind];
  if (verb) {
    if (line.dueDay !== null)
      segments.push({ kind: "day", text: `${verb} ${dayLabel(line.dueDay)}` });
    segments.push({
      kind: "mode",
      text: line.automatic ? "automatique" : "à valider",
    });
  }
  const bounds = boundsSegment(line, ctx);
  if (bounds) segments.push({ kind: "bounds", text: bounds });
  return segments;
}

/** Joined with `, `, the first capitalised, no final period. */
export function joinSegments(segments: ScheduleSegment[]): string {
  return capitalize(segments.map((s) => s.text).join(", "));
}

const DROP_ORDER: ScheduleSegmentKind[] = ["bounds", "mode", "day", "months"];

/** The droppable segments present, in the order they drop. */
function droppable(segments: ScheduleSegment[]): ScheduleSegmentKind[] {
  return DROP_ORDER.filter((kind) => segments.some((s) => s.kind === kind));
}

/**
 * The segments left after dropping `drop` of them, whole, in the book's
 * order: bounds, then mode, then day, then months. The frequency never drops.
 */
export function fitSegments(
  segments: ScheduleSegment[],
  drop: number,
): ScheduleSegment[] {
  const dropped = new Set(droppable(segments).slice(0, drop));
  return segments.filter((s) => !dropped.has(s.kind));
}

/** _Tous les mois, prélevé le 5, automatique_: the row's and the detail's sentence. */
export function scheduleSummary(
  line: ScheduleLine,
  ctx: ScheduleContext,
): string {
  return joinSegments(scheduleSegments(line, ctx));
}

/**
 * The editor's live sentence: _780 € tous les mois, prélevé le 5,
 * automatique_ (_, à partir de février_ only for a start still to come, Q13); weekly lines convert to the month shown
 * through `weeklyBase`, as the plan does (_35 € chaque semaine, soit 155 € en
 * décembre_), and count their day when they have one (_35 € chaque mercredi,
 * soit 140 € en décembre (4 mercredis)_); a set-aside bill says
 * _350 € tous les ans en juillet, payé par la provision_.
 *
 * With `monthAmount` (the month selected in Plan, as `PlannedLine` gives it)
 * and a month whose amount differs from the usual one because of a rollover
 * or an override, the sentence names that month's amount and why after a
 * semicolon (plan.md § Line editor, audit P10): _120 € tous les mois ; 150 €
 * en décembre, dont 30 € reportés de novembre_; _780 € tous les mois,
 * prélevé le 5 ; 820 € en juillet 2027, montant différent pour ce mois_.
 * The usual part then leaves out its mode and bounds, as plan.md's two
 * examples do, so the month's part stays in view. Unchanged when the two
 * amounts are equal, or when nothing explains a difference (an instalment's
 * last payment is its schedule, not an exception).
 */
export function editorSummary(
  line: DatedScheduleLine,
  ctx: ScheduleContext & CalendarContext,
  monthAmount?: EditorMonthAmount,
): string {
  if (!monthAmount) return usualSentence(line, ctx, false);
  const { month, planned, carried, override } = monthAmount;
  const total = planned + carried;
  const usual =
    line.frequency === "weekly"
      ? weeklyBase(
          { amount: line.amount, weekDay: weeklyDay(line) },
          countedRange(line, month, ctx),
        )
      : line.amount;
  if ((carried === 0 && override === null) || total === usual) {
    return usualSentence(line, ctx, false);
  }
  const inMonth = `${formatMoney(total)} en ${monthWords(month, ctx.current)}`;
  // An override, then a carry: a month with both names both, the
  // override's amount first (audit round, between waves).
  const why: string[] = [];
  if (override !== null) why.push("montant différent pour ce mois");
  if (carried !== 0) {
    const from = withDe(monthWords(addMonths(month, -1), ctx.current));
    why.push(
      carried > 0
        ? `dont ${formatMoney(carried)} reportés ${from}`
        : `${formatMoney(Math.abs(carried))} en moins, reportés ${from}`,
    );
  }
  return `${usualSentence(line, ctx, true)}${NARROW_NBSP}; ${inMonth}, ${why.join(", ")}`;
}

/** The month the editor's sentence names, from `PlannedLine` (P10). */
export type EditorMonthAmount = {
  month: MonthKey;
  /** `PlannedLine.planned`: after the override, carry not included. */
  planned: Cents;
  /** `PlannedLine.carried`: the rollover carry into the month (signed). */
  carried: Cents;
  /** `PlannedLine.override`: the month's override (an extra on a weekly line), or null. */
  override: Cents | null;
};

/** The editor's sentence for the usual schedule; `short` leaves out the mode and bounds. */
function usualSentence(
  line: DatedScheduleLine,
  ctx: ScheduleContext & CalendarContext,
  short: boolean,
): string {
  const amount = formatMoney(line.amount);
  const frequency = frequencyLabel(line).toLowerCase();
  if (line.frequency === "weekly") {
    const weekDay = weeklyDay(line);
    const range = countedRange(line, ctx.month, ctx);
    const monthly = weeklyBase({ amount: line.amount, weekDay }, range);
    const sentence = `${amount} ${frequency}, soit ${formatMoney(monthly)} en ${monthWords(ctx.month, ctx.current)}`;
    if (weekDay === null) return sentence;
    const count = occurrencesOfWeekday(range, weekDay);
    // French: 0 and 1 take the singular (_1 dimanche_, _4 mercredis_).
    const days = `${plural(count, weekDayName(weekDay))}`;
    return `${sentence} (${count} ${days})`;
  }
  if (line.kind === "bill" && line.paidFromPotId !== null) {
    const months = monthsSegment(line, ctx.current);
    return `${amount} ${frequency}${months ? ` ${months}` : ""}, payé par la provision`;
  }
  const rest = scheduleSegments(line, ctx)
    .slice(1)
    .filter((s) => !short || (s.kind !== "mode" && s.kind !== "bounds"))
    .map((s) => s.text);
  return [`${amount} ${frequency}`, ...rest].join(", ");
}

/**
 * The override sheet's result strip (plan.md § Month overrides, audit P15):
 * what the month becomes against what it would have been, _Loyer : 820 € en
 * janvier au lieu de 780 €_; with the field empty or equal to the usual
 * amount, the usual amount alone, _Loyer : 780 € en janvier_. A weekly
 * line's caller passes its month base plus the extra as `amount` and the
 * base as `usual` (_Courses : 175 € en janvier au lieu de 155 €_). With
 * `current` (the current budget month), a month of another year carries its
 * year (_en janvier 2027_), since `overrideMonths` can span two years;
 * without it the month is named alone.
 */
export function overrideResult({
  name,
  month,
  amount,
  usual,
  current,
}: {
  name: string;
  month: MonthKey;
  amount: Cents;
  usual: Cents;
  current?: MonthKey;
}): string {
  const [, m] = parseMonthKey(month);
  const when =
    current === undefined ? monthName(m, "long") : monthWords(month, current);
  const head = `${name}${NBSP}: ${formatMoney(amount)} en ${when}`;
  return amount === usual ? head : `${head} au lieu de ${formatMoney(usual)}`;
}

/**
 * The override sheet's months (audit P16): the past budget months still
 * open (none closed, or reopened), from the first month rule, then the
 * current month and the eleven after it; oldest first.
 */
export function overrideMonths(
  today: IsoDate,
  rules: MonthStartRule[],
  closes: readonly Pick<MonthClose, "month" | "reopenedAt">[],
): MonthKey[] {
  const current = budgetMonthOf(today, rules);
  const first = rules.map((r) => r.fromMonth).sort()[0] ?? current;
  const closed = new Set(
    closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
  const months: MonthKey[] = [];
  for (let m = first; m < current; m = addMonths(m, 1)) {
    if (!closed.has(m)) months.push(m);
  }
  for (let i = 0; i < 12; i += 1) months.push(addMonths(current, i));
  return months;
}

/** _35 € par semaine_: a weekly line's meta in Plan. */
export function weeklyMeta(amount: Cents, weekDay: number | null): string {
  return `${formatMoney(amount)} ${weeklyWords(weekDay)}`;
}

/** _par semaine_, with a day _chaque mercredi_: after a weekly amount, shown or spoken. */
function weeklyWords(weekDay: number | null): string {
  return weekDay === null ? "par semaine" : `chaque ${weekDayName(weekDay)}`;
}

/** _780 € d’habitude_: an overridden month's meta. */
export function usualMeta(amount: Cents): string {
  return `${formatMoney(amount)} d’habitude`;
}

/** A Plan row's line in its month: `PlannedLine` fits, plus whether it is archived. */
export type PlanLineText = {
  line: ScheduleLine & Pick<Line, "name" | "subscription" | "rollover">;
  month: MonthKey;
  /** Planned for the month, rollover carry not included (`PlannedLine.planned`). */
  planned: Cents;
  override: Cents | null;
  /** The rollover carry into this month (signed). */
  carried: Cents;
  /** Archived, still planned in its archive month (_Lignes archivées_). */
  archived?: boolean;
};

/** The Material Symbols a Plan row's meta can end with (07-iconography § States and actions). */
export type LineMetaIcon =
  | "view_week"
  | "edit_calendar"
  | "bolt"
  | "schedule"
  | "autorenew"
  | "redo";

export type LineMeta = {
  /** The full meta text. */
  text: string;
  /** The schedule's segments when the meta is the summary (they drop to fit); null for fixed text. */
  segments: ScheduleSegment[] | null;
  /** Markers after the text, in order; they follow their words. */
  icons: LineMetaIcon[];
  /**
   * A one-line group's row names its line first when the names differ
   * (_Carburant, tous les mois_); it never drops. Absent otherwise.
   */
  lead?: string;
};

/**
 * How a Plan row is shown beyond its line (audit round, P4 and S3):
 * `groupName`, the row stands for a one-line group, named first when its
 * line is named otherwise; `notDue`, a yearly line listed in a month it
 * isn't due, with the month it falls in (its `planned` is that month's
 * amount, from `notDueLines`).
 */
export type LineRowOptions = {
  groupName?: string;
  notDue?: { dueMonth: MonthKey };
  /** The first month's opening holds its payment (_avant Pocket_): nothing to confirm or log, so no mode. */
  ignored?: boolean;
};

/** The line's name, when a one-line group's row has to say it (the names differ). */
function leadName(
  row: PlanLineText,
  opts: LineRowOptions | undefined,
): string | null {
  const group = opts?.groupName;
  return group !== undefined && group !== row.line.name ? row.line.name : null;
}

/** _Carburant, tous les mois_: the lead, then the text with its capital dropped. */
function withLead(lead: string | undefined, text: string): string {
  return lead === undefined ? text : `${lead}, ${lowerFirst(text)}`;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * What a Plan row shows under the name (Line row § Variants, Plan): the
 * schedule summary; a weekly line's weekly amount (`view_week` carries the
 * frequency); an overridden month's usual amount; _Archivée_. Then the flags.
 * A one-line group's row leads with the line's name when it differs from the
 * group's (`opts.groupName`); a not-due line keeps its schedule (S3).
 */
export function lineMeta(
  row: PlanLineText,
  ctx: ScheduleContext,
  opts?: LineRowOptions,
): LineMeta {
  const meta = baseLineMeta(
    row,
    ctx,
    opts?.notDue !== undefined,
    opts?.ignored === true,
  );
  const lead = leadName(row, opts);
  if (lead === null) return meta;
  return { ...meta, text: withLead(lead, meta.text), lead };
}

function baseLineMeta(
  row: PlanLineText,
  ctx: ScheduleContext,
  notDue: boolean,
  ignored: boolean,
): LineMeta {
  const { line } = row;
  if (row.archived) return { text: "Archivée", segments: null, icons: [] };
  const flags: LineMetaIcon[] = [];
  if (line.subscription) flags.push("autorenew");
  if (line.rollover) flags.push("redo");

  if (line.frequency === "weekly") {
    const icons: LineMetaIcon[] = ["view_week"];
    if (row.override !== null) icons.push("edit_calendar");
    return {
      text: weeklyMeta(line.amount, weeklyDay(line)),
      segments: null,
      icons: [...icons, ...flags],
    };
  }
  if (row.override !== null && !notDue) {
    return {
      text: usualMeta(line.amount),
      segments: null,
      icons: ["edit_calendar", ...flags],
    };
  }
  const segments = scheduleSegments(line, ctx).filter(
    (s) => !(ignored && s.kind === "mode"),
  );
  const mode: LineMetaIcon[] = segments.some((s) => s.kind === "mode")
    ? [line.automatic ? "bolt" : "schedule"]
    : [];
  return { text: joinSegments(segments), segments, icons: [...mode, ...flags] };
}

/**
 * The meta with `drop` schedule segments dropped. The icons stay: the mode's
 * icon is the one left without its words once the mode segment drops
 * (pocket-components § Line row, Meta icons). `lineMeta` gives no mode icon
 * when the schedule has no mode segment at all.
 */
export function fitMeta(
  meta: LineMeta,
  drop: number,
): { text: string; icons: LineMetaIcon[] } {
  if (!meta.segments || drop === 0)
    return { text: meta.text, icons: meta.icons };
  return {
    text: withLead(meta.lead, joinSegments(fitSegments(meta.segments, drop))),
    icons: meta.icons,
  };
}

const MODE_ICONS: readonly LineMetaIcon[] = ["bolt", "schedule"];

export type MetaParts = {
  /** The text up to and including the mode words (or all of it). */
  lead: string;
  /** Drawn right after `lead` while the mode words show. */
  modeIcon: LineMetaIcon | null;
  /**
   * The text after the mode, starting with its comma (_, jusqu’à juin
   * 2027_), or "". Drawn with no gap after the icon, so no space comes
   * before the comma (audit S11).
   */
  rest: string;
  /** Icons after the whole text: the flags, and the mode's once its words drop. */
  icons: LineMetaIcon[];
};

/**
 * The meta in drawing order with `drop` schedule segments dropped to fit
 * (pocket-components § Line row, Meta icons): the mode's icon right after
 * _automatique_ / _à valider_, the text after it in `rest`; once the mode
 * words drop, the mode's icon ends the text with the flags. Both apps draw
 * the row from this, so the punctuation around the icon is the same (S11).
 */
export function metaParts(meta: LineMeta, drop: number): MetaParts {
  const modes = meta.icons.filter((i) => MODE_ICONS.includes(i));
  const flags = meta.icons.filter((i) => !MODE_ICONS.includes(i));
  if (!meta.segments)
    return { lead: meta.text, modeIcon: null, rest: "", icons: meta.icons };
  const kept = fitSegments(meta.segments, drop);
  const at = kept.findIndex((s) => s.kind === "mode");
  if (at < 0)
    return {
      lead: withLead(meta.lead, joinSegments(kept)),
      modeIcon: null,
      rest: "",
      icons: [...modes, ...flags],
    };
  return {
    lead: withLead(meta.lead, joinSegments(kept.slice(0, at + 1))),
    modeIcon: modes[0] ?? null,
    rest: kept
      .slice(at + 1)
      .map((s) => `, ${s.text}`)
      .join(""),
    icons: flags,
  };
}

/** How many segments `fitMeta` can drop before only the frequency is left. */
export function maxDrop(meta: LineMeta): number {
  return meta.segments ? droppable(meta.segments).length : 0;
}

/**
 * The row's one spoken sentence (plan.md § Accessibility, R27):
 * _Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique._
 * Weekly: _Courses, 155 euros prévus, 35 euros par semaine._ With a day:
 * _Courses, 140 euros prévus, 35 euros chaque mercredi._
 * Rollover: _Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre._
 * Override: _Loyer, 0 euro prévu en janvier 2027, 780 euros d’habitude._
 * Archived: _Loyer, 780 euros prévus, archivée._
 * A one-line group's row, the group first when the names differ
 * (`opts.groupName`): _Transport, Carburant, 80 euros prévus, tous les mois._
 * A yearly line not due this month (`opts.notDue`): _Stockage en ligne, 29
 * euros 99 prévus en mars, pas ce mois-ci._
 */
export function spokenLineLabel(
  row: PlanLineText,
  ctx: ScheduleContext,
  opts?: LineRowOptions,
): string {
  const label = baseSpokenLabel(row, ctx, opts?.notDue, opts?.ignored === true);
  const group = opts?.groupName;
  return group !== undefined && leadName(row, opts) !== null
    ? `${group}, ${label}`
    : label;
}

function baseSpokenLabel(
  row: PlanLineText,
  ctx: ScheduleContext,
  notDue: LineRowOptions["notDue"],
  ignored: boolean,
): string {
  const { line } = row;
  const amount = spokenMoney(row.planned + row.carried, { planned: true });
  if (notDue) {
    const [, due] = parseMonthKey(notDue.dueMonth);
    return `${line.name}, ${amount} en ${monthName(due, "long")}, pas ce mois-ci.`;
  }
  const inMonth = `${amount} en ${monthWords(row.month, ctx.current)}`;
  if (row.archived) return `${line.name}, ${amount}, archivée.`;
  if (row.carried > 0) {
    const from = monthWords(addMonths(row.month, -1), ctx.current);
    const carried = spokenMoney(row.carried).replace(/ euros?$/, "");
    return `${line.name}, ${inMonth}, dont ${carried} reportés ${withDe(from)}.`;
  }
  if (line.frequency === "weekly") {
    return `${line.name}, ${amount}, ${spokenMoney(line.amount)} ${weeklyWords(weeklyDay(line))}.`;
  }
  if (row.override !== null) {
    return `${line.name}, ${inMonth}, ${spokenMoney(line.amount)} d’habitude.`;
  }
  // Mid-sentence: the frequency loses its capital (no proper noun in it).
  const schedule = scheduleSegments(line, ctx)
    .filter((s) => !(ignored && s.kind === "mode"))
    .map((s) =>
      s.kind === "frequency"
        ? s.text.charAt(0).toLowerCase() + s.text.slice(1)
        : s.text,
    )
    .join(", ");
  return `${line.name}, ${amount}, ${schedule}.`;
}
