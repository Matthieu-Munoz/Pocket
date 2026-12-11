// The check-in page's pure parts (weekly-check-in.md; Phase 6, Task WC1).
// Every word comes from @pocket/shared (ui/checkin.ts, ui/home.ts); this
// module only picks and shapes.
import {
  budgetMonthOf,
  budgetMonthRange,
  checkInUnplannedMeta,
  checkInUnplannedSpoken,
  type DateRange,
  type Id,
  type IsoDate,
  type Line,
  type LineProgressView,
  likelyLines,
  lineProgressView,
  type MonthInfo,
  type MonthKey,
  type MonthStartRule,
  type PlanContext,
  type Transaction,
  type TransactionUpsert,
  type WeekReview,
} from "@pocket/shared";
import {
  type ActivityWorld,
  type RowAvatar,
  rowAvatar,
  rowNameOf,
} from "@/ui/activity/rows";

/** How many suggested lines a hors plan row offers before _Autre…_. */
const CHIP_LINES = 2;

/**
 * The chips' lines (weekly-check-in.md § Data, _Chip suggestions_): the two
 * most used spending lines by the line picker's ranking (likely lines over
 * the last 30 days, then plan order), never guessed from the description.
 */
export function chipLines(
  ctx: PlanContext,
  today: IsoDate,
): { id: Id; name: string }[] {
  const month = budgetMonthOf(today, ctx.rules);
  return likelyLines({ mode: "expense", month, today, ctx })
    .filter((l) => l.line.kind === "spending")
    .slice(0, CHIP_LINES)
    .map((l) => ({ id: l.line.id as Id, name: l.line.name }));
}

export type UnplannedRowView = {
  id: Id;
  /** The expense's name, else its description, else _Hors plan_. */
  title: string;
  /** _Mercredi 9 décembre_, _Samedi 12 décembre, Espèces_. */
  meta: string;
  amount: Transaction["amount"];
  avatar: RowAvatar;
  /** _Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre._ */
  spoken: string;
};

/**
 * A _Hors plan à ranger_ row. Titled by `rowName` when the expense has a
 * name; an unnamed one (the seed's _Pharmacie_ is a description) by its
 * description, since every row here is hors plan already. The account shows
 * only when it isn't the default one.
 */
export function unplannedRowView(
  tx: Transaction,
  world: ActivityWorld,
  chips: string[],
): UnplannedRowView {
  const named = rowNameOf(tx, world);
  const title =
    tx.name?.trim() || tx.description?.trim() || named?.primary || "";
  const other =
    tx.accountId === world.defaultAccountId
      ? null
      : (world.accounts.find((a) => a.id === tx.accountId)?.name ?? null);
  return {
    id: tx.id as Id,
    title,
    meta: checkInUnplannedMeta(tx.date, other),
    amount: tx.amount,
    avatar: rowAvatar(tx, world),
    spoken: checkInUnplannedSpoken({
      name: title,
      amount: tx.amount,
      date: tx.date,
      chips,
    }),
  };
}

/**
 * The upsert a chip writes: the stored expense with `lineId` (null: back to
 * hors plan, _Annuler_), its name, emoji, account and everything else kept.
 */
export function assignUpsert(
  tx: Transaction,
  lineId: Id | null,
): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId,
    description: tx.description,
    name: tx.name,
    emoji: tx.emoji,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
  };
}

/**
 * A weekly line in _Cette semaine_: Home's line row for its week (the week
 * bar, _34,50 € sur 35 €_, round 2's overspend look and _8 € de plus cette
 * semaine_), without Home's month line, _Cette semaine_ label or _Prendre
 * sur une autre ligne_; spoken for the week only.
 */
export function weeklyLineView(
  row: WeekReview["weeklyLines"][number],
  line: Pick<Line, "name">,
  week: DateRange,
  month: MonthKey,
): LineProgressView {
  const over = Math.max(0, row.spent - row.planned);
  const view = lineProgressView(
    {
      lineId: row.lineId,
      planned: row.planned,
      carried: 0,
      spent: row.spent,
      over,
      week: { ...week, planned: row.planned, spent: row.spent, over },
    },
    line,
    { kind: "current", month },
  );
  // Home's sentence is _[week]. Ce mois-ci [month]._: the week's alone here.
  const [weekPart] = view.spoken.split(". Ce mois-ci");
  return {
    ...view,
    weekLabel: null,
    monthLine: null,
    move: null,
    spoken: weekPart?.endsWith(".") ? weekPart : `${weekPart}.`,
  };
}

/**
 * _Décembre est terminé._ at the top (weekly-check-in.md § States, _Month to
 * close_): the budget month that ended during the reviewed week, when it
 * isn't closed. An older month still open doesn't hide it.
 */
export function monthEndedInWeek(
  months: readonly Pick<MonthInfo, "month" | "status">[],
  rules: MonthStartRule[],
  week: DateRange,
  today: IsoDate,
): MonthKey | null {
  const month = budgetMonthOf(week.start, rules);
  const info = months.find((m) => m.month === month);
  if (!info || info.status === "closed") return null;
  const { end } = budgetMonthRange(month, rules);
  return end >= week.start && end <= week.end && end < today ? month : null;
}

/**
 * Home's check-in banner (home.md § Banners, priority 3): _Faire le point_
 * opens the check-in; ✕ hides that week's banner until the next app start
 * (the session).
 */
export function checkInBannerTarget(week: IsoDate): {
  href: string;
  key: string;
  storage: "checkIn";
} {
  return { href: "/check-in", key: `checkIn:${week}`, storage: "checkIn" };
}
