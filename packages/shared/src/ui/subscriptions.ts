// What the Abonnements page shows and says, once for both apps (phase 3,
// lane home-shared): subscriptions.md, pocket-components § Subscription
// totals and § Schedule summary, strings from 09-content. Pure.
//
// Rules the book leaves implicit, settled here:
// - A once line has no monthly part (_une fois_); it sorts as its amount
//   spread over 12 months.
// - Lines with the same monthly equivalent keep the order they came in.
// - A once line whose month has passed is ended, like an end month before
//   the month shown.
// - A line ends with the last month it is planned in (`lastMonthOf`), in the
//   list and in the words: a change of its account's day can move the last
//   payment past its stored end month.
import type { Frequency, Line, LineOverride } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { type CalendarContext, lineMonthOf } from "../engine/account-months";
import { addMonths } from "../engine/calendar";
import { subscriptionRuns } from "../engine/month";
import { dueDate, lastMonthOf, plannedIn } from "../engine/schedule";
import { formatMoney, NARROW_NBSP, NBSP, spokenMoney } from "../format/money";
import { plural } from "../format/words";
import {
  joinSegments,
  monthWords,
  type ScheduleSegment,
  scheduleSegments,
} from "./schedule";

/** The page's fixed strings (09-content § Empty states, § Screen copy). */
export const SUBSCRIPTIONS_COPY = {
  title: "Abonnements",
  emptyTitle: "Aucun abonnement",
  emptyBody: `Coche «${NARROW_NBSP}Abonnement${NARROW_NBSP}» sur une dépense à date fixe pour la voir ici.`,
  footer: `Une dépense à date fixe devient un abonnement avec le réglage «${NARROW_NBSP}Abonnement${NARROW_NBSP}».`,
} as const;

/** With the calendar: the list and the totals read each line's own month. */
export type SubscriptionsContext = CalendarContext & {
  /** Today's budget month: a month in its year is named without the year. */
  current: MonthKey;
  /** The payment list is chronological when a reference day is supplied. */
  today?: IsoDate;
  /** The month's overrides (any month's may be passed; only `month`'s count). */
  overrides: Pick<LineOverride, "lineId" | "month" | "amount">[];
};

export type SubscriptionRow = {
  lineId: Id;
  next?: { date: IsoDate; amount: Cents } | null;
  name: string;
  /** The usual amount, pencil: _29,99 €_. */
  amount: string;
  /** _par mois_, _par an (2,50 € par mois)_, _tous les 3 mois (5 € par mois)_, _une fois_. */
  unit: string;
  /** The monthly equivalent; null for a once line. */
  monthly: Cents | null;
  /**
   * The amount column, the same unit on every row (wave 7g): the monthly
   * equivalent, _2,50 €_ _par mois_; a once line its amount, _une fois_.
   */
  column: { cents: Cents; unit: string };
  /**
   * The schedule's segments beside that column: what is really paid leads
   * when it isn't monthly, _29,99 € par an_, _15 € tous les 3 mois_.
   */
  columnSegments: ScheduleSegment[];
  /** The schedule summary's segments (they drop to fit, never ellipsized). */
  segments: ScheduleSegment[];
  /** The full schedule summary. */
  summary: string;
  /** _13,49 € d’habitude, 15,99 € en décembre_ when the month is overridden. */
  usual: string | null;
  /** _Stockage en ligne, 29 euros 99 prévus, tous les ans, …, soit 2 euros 50 par mois._ */
  spoken: string;
};

/** Months per occurrence, for the monthly equivalent. */
const EVERY: Partial<Record<Frequency, number>> = {
  monthly: 1,
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/**
 * Active subscriptions in `month` (`subscriptionRuns`, less the once lines
 * already past), each with the last month it is planned in as its end.
 */
function activeSubscriptions(
  lines: Line[],
  month: MonthKey,
  ctx: CalendarContext,
): Line[] {
  return lines
    .filter(
      (line) =>
        subscriptionRuns(line, month, ctx) &&
        !(
          line.frequency === "once" &&
          line.anchorMonth !== null &&
          line.anchorMonth < month
        ),
    )
    .map((line) => ({ ...line, endMonth: lastMonthOf(line, ctx) }));
}

function monthlyEquivalent(line: Line): Cents | null {
  const every = EVERY[line.frequency];
  return every ? Math.round(line.amount / every) : null;
}

/** How often the line is paid: _par an_. */
const PAID: Record<Frequency, string> = {
  monthly: "par mois",
  yearly: "par an",
  every2: "tous les 2 mois",
  every3: "tous les 3 mois",
  every6: "tous les 6 mois",
  once: "une fois",
  // Only spending lines are weekly; kept total for the type.
  weekly: "par semaine",
};

/** True when the line is paid for several months at once. */
const spread = (line: Line, monthly: Cents | null): monthly is Cents =>
  monthly !== null && line.frequency !== "monthly";

function unitText(line: Line, monthly: Cents | null): string {
  const paid = PAID[line.frequency];
  return spread(line, monthly)
    ? `${paid} (${formatMoney(monthly)} par mois)`
    : paid;
}

// Read the actual schedule before display-only adjustments to endMonth.
// Each skipped override can cost another full cycle. A change of start day
// may shift an occurrence into a later month.
function nextPayment(line: Line, today: IsoDate, ctx: SubscriptionsContext) {
  const now = lineMonthOf(line, today, ctx);
  const start =
    [now, line.startMonth, line.anchorMonth ?? line.startMonth].sort().at(-1) ??
    now;
  const overrides = ctx.overrides.filter(
    (o) => o.lineId === line.id && o.month >= start,
  );
  const last = lastMonthOf(line, ctx);
  for (let i = 0; i < 13 + 12 * overrides.length + ctx.rules.length; i++) {
    const month = addMonths(start, i);
    if (last && month > last) break;
    if (!plannedIn(line, month, ctx)) continue;
    const date = dueDate(line, month, ctx);
    const amount =
      overrides.find((o) => o.month === month)?.amount ?? line.amount;
    if (date && date >= today && amount > 0) return { date, amount };
  }
  return null;
}

/**
 * Next debit first when today is known, then monthly cost (subscriptions.md:
 * active bills with _Abonnement_ on; archived and ended lines out; later
 * starts in, with _à partir de février_ in their summary).
 */
export function subscriptionRows(
  lines: Line[],
  month: MonthKey,
  ctx: SubscriptionsContext,
): SubscriptionRow[] {
  const schedule = { month, current: ctx.current };
  const originals = new Map(lines.map((l) => [l.id, l]));
  const rows = activeSubscriptions(lines, month, ctx).map((line) => {
    const monthly = monthlyEquivalent(line);
    const segments = scheduleSegments(line, schedule);
    const override =
      ctx.overrides.find((o) => o.lineId === line.id && o.month === month)
        ?.amount ?? null;
    const overridden = override !== null && override !== line.amount;
    const inMonth = monthWords(month, ctx.current);
    // Mid-sentence: the frequency loses its capital (no proper noun in it).
    const scheduleSpoken = segments
      .map((s) =>
        s.kind === "frequency"
          ? s.text.charAt(0).toLowerCase() + s.text.slice(1)
          : s.text,
      )
      .join(", ");
    const parts = [
      line.name,
      spokenMoney(line.amount, { planned: true }),
      scheduleSpoken,
    ];
    if (monthly !== null && line.frequency !== "monthly")
      parts.push(`soit ${spokenMoney(monthly)} par mois`);
    if (overridden) parts.push(`${spokenMoney(override)} en ${inMonth}`);
    return {
      sortKey: monthly ?? Math.round(line.amount / 12),
      row: {
        lineId: line.id,
        ...(ctx.today
          ? {
              next: nextPayment(originals.get(line.id) ?? line, ctx.today, ctx),
            }
          : {}),
        name: line.name,
        amount: formatMoney(line.amount),
        unit: unitText(line, monthly),
        monthly,
        column: {
          cents: monthly ?? line.amount,
          unit: monthly === null ? PAID[line.frequency] : PAID.monthly,
        },
        columnSegments: segments.map((s) =>
          s.kind === "frequency" && spread(line, monthly)
            ? {
                ...s,
                text: `${formatMoney(line.amount)} ${PAID[line.frequency]}`,
              }
            : s,
        ),
        segments,
        summary: joinSegments(segments),
        usual: overridden
          ? `${formatMoney(line.amount)} d’habitude, ${formatMoney(override)} en ${inMonth}`
          : null,
        spoken: `${parts.join(", ")}.`,
      },
    };
  });
  // Array.prototype.sort is stable: ties keep the order they came in.
  return rows
    .sort((a, b) =>
      ctx.today
        ? (a.row.next?.date ?? "9999-12-31").localeCompare(
            b.row.next?.date ?? "9999-12-31",
          )
        : b.sortKey - a.sortKey,
    )
    .map((r) => r.row);
}

/**
 * _Calculé sur les 12 prochains mois_ under the yearly total, when a
 * subscription ends within them; `withEnds` keeps each end for phone width,
 * where the bounds segment is the first to drop from the row:
 * _Calculé sur les 12 prochains mois (Netflix jusqu’à mars 2027)_. Null when
 * nothing ends within the 12 months.
 */
export function subscriptionsNote(
  lines: Line[],
  month: MonthKey,
  ctx: Omit<SubscriptionsContext, "overrides">,
): { text: string; withEnds: string } | null {
  const last = addMonths(month, 11);
  const endOf = new Map<Id, MonthKey>();
  for (const { id, endMonth } of activeSubscriptions(lines, month, ctx))
    if (endMonth !== null && endMonth <= last) endOf.set(id, endMonth);
  if (endOf.size === 0) return null;
  const ends = subscriptionRows(lines, month, {
    ...ctx,
    overrides: [],
  }).flatMap((r) => {
    const end = endOf.get(r.lineId);
    return end ? [`${r.name} jusqu’à ${monthWords(end, ctx.current)}`] : [];
  });
  const text = "Calculé sur les 12 prochains mois";
  return { text, withEnds: `${text} (${ends.join(", ")})` };
}

export type SubscriptionTotalsView = {
  /** _31,98 € par mois_ (amount.display, pencil). */
  monthly: string;
  /** _383,75 € par an_ (amount.title, pencil). */
  yearly: string;
  /** _3 abonnements_. */
  count: string;
  /** One focus stop: _Abonnements : 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements._ */
  spoken: string;
};

/** The page head from engine `subscriptionTotals()` and the number of rows. */
export function subscriptionTotalsView(
  totals: { monthly: Cents; yearly: Cents },
  count: number,
): SubscriptionTotalsView {
  const countText = `${count} ${plural(count, "abonnement")}`;
  return {
    monthly: `${formatMoney(totals.monthly)} par mois`,
    yearly: `${formatMoney(totals.yearly)} par an`,
    count: countText,
    spoken: `${SUBSCRIPTIONS_COPY.title}${NBSP}: ${spokenMoney(totals.monthly, { planned: true })} par mois, ${spokenMoney(totals.yearly)} par an, ${countText}.`,
  };
}
