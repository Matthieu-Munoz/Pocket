// Clôture as locked (D14; docs/design/prototypes/cloture-point, README ›
// Clôture; month-close.md § As locked): what the page draws, from the
// preview or a closed month's snapshot. Pure. The words are CLOTURE_COPY's;
// the sharing is @pocket/shared's `closeShareView`.
import {
  addMonths,
  type Cents,
  CLOTURE_COPY,
  type ClosePot,
  type ClosePreview,
  type CloseShareInput,
  closeEquation,
  type DueItem,
  dayOrdinal,
  type FilledPocketView,
  formatMoney,
  type Id,
  type IsoDate,
  type LeftoverSlip,
  type Line,
  type LocalState,
  lateChangeNote,
  listGroupsOf,
  listLinesOf,
  listPotsOf,
  type MonthKey,
  type MonthSnapshot,
  type MonthStartRule,
  monthName,
  NBSP,
  type ObjectPot,
  POCKET_TIME_ZONE,
  parseIsoDate,
  potColor,
  settingsResponseOf,
  spokenMoney,
  todayIn,
  transactionsForMonthsOf,
} from "@pocket/shared";
import { monthWord } from "./close-copy";

const ALWAYS = { centsMode: "always" } as const;
const C = CLOTURE_COPY;

const longMonth = (date: string) =>
  monthName(parseIsoDate(date as never)[1], "long");

// ---- the header ----

/** _Clôturer novembre_ / _Du 5 novembre au 4 décembre_; closed, _Novembre_ / _Clôturé le 5 décembre_. */
export function closeHeader(
  month: MonthKey,
  range: { start: string; end: string },
  closed: { closedAt: string } | null,
): { title: string; sub: string } {
  if (closed) {
    const day = todayIn(POCKET_TIME_ZONE, new Date(closed.closedAt));
    return {
      title: C.closedTitle(monthWord(month)),
      sub: C.closedOn(parseIsoDate(day)[2], longMonth(day)),
    };
  }
  return {
    title: C.title(monthWord(month)),
    sub: C.period(
      parseIsoDate(range.start as never)[2],
      longMonth(range.start),
      parseIsoDate(range.end as never)[2],
      longMonth(range.end),
    ),
  };
}

// ---- the slips ----

export type CloseSlip = { id: string; name: string };

const leftoverSlip = (leftover: number): LeftoverSlip =>
  leftover < 0 ? "over" : leftover > 0 ? "left" : "none";

/**
 * What is left to answer, the front one first: one bill (its own slip, by
 * its line's name) or several (_5 à confirmer_), then the leftover. No
 * count: the stack says what is left.
 */
export function closeSlips({
  unresolved,
  nameOf,
  leftover,
}: {
  unresolved: readonly DueItem[];
  nameOf: (lineId: string) => string;
  leftover: Cents;
}): CloseSlip[] {
  const bills: CloseSlip[] =
    unresolved.length > 1
      ? [{ id: "bills", name: C.slipBills(unresolved.length) }]
      : unresolved.map((item) => ({
          id: `due:${item.lineId}`,
          name: nameOf(item.lineId),
        }));
  return [
    ...bills,
    { id: "left", name: C.slipLeftover(leftoverSlip(leftover)) },
  ];
}

/** A due item's effect on the leftover once paid as planned: income adds, a bill takes. */
const plannedEffect = (item: Pick<DueItem, "kind" | "planned">) =>
  item.kind === "income" ? item.planned : -item.planned;

/**
 * _Il devrait rester_: the leftover with the bills still to confirm at their
 * planned amount (the preview counts them as 0 until they are answered).
 */
export function expectedLeftover(
  preview: Pick<ClosePreview, "leftover"> & {
    unresolved: readonly Pick<DueItem, "kind" | "planned">[];
  },
): Cents {
  return (preview.leftover +
    preview.unresolved.reduce((a, i) => a + plannedEffect(i), 0)) as Cents;
}

// ---- the pocket ----

export type SplitKind =
  | "fixed"
  | "everyday"
  | "unplanned"
  | "savings"
  | "leftover";

export type ClosePocketView = {
  /** _Il devrait rester_, _Reste de novembre_, _Il a manqué_. */
  label: string;
  /** In pencil while a bill isn't confirmed. */
  pencil: boolean;
  /** Unsigned. */
  amount: Cents;
  /** _sur 582,35 € de marge prévue_ (a closed month: where it went). */
  under: string;
  split: {
    parts: { kind: SplitKind; ratio: number; label: string | null }[];
    /** Over: where the income ends, 0 to 1; null otherwise. */
    marker: number | null;
    spoken: string;
  };
};

/**
 * The month's one figure and Plan's bar with what really happened: fixed,
 * everyday (what carries to the next month included), unplanned, savings,
 * then the leftover in yellow; over, the income marker.
 */
export function closePocketView({
  snapshot,
  month,
  expected,
  unresolved,
  under,
}: {
  snapshot: MonthSnapshot;
  month: MonthKey;
  /** The figure: `expectedLeftover` open, the snapshot's closed. */
  expected: Cents;
  /**
   * Dated items still to confirm (bills, income, savings): the snapshot
   * counts them 0, the figure at their planned amount; each goes on its own
   * kind in the bar.
   */
  unresolved: readonly Pick<DueItem, "kind" | "planned">[];
  /** A closed month's _Mis dans ta poche Voyage_; the planned margin by default. */
  under?: string;
}): ClosePocketView {
  const v = expected;
  const planned = (kind: DueItem["kind"]) =>
    unresolved.reduce((a, i) => a + (i.kind === kind ? i.planned : 0), 0);
  // Income still to confirm needs nothing here: what came in is the sum.
  const out: [SplitKind, number][] = [
    ["fixed", Math.max(0, snapshot.bills + planned("bill"))],
    [
      "everyday",
      Math.max(
        0,
        snapshot.spending + snapshot.rolloverCarried + planned("spending"),
      ),
    ],
    ["unplanned", Math.max(0, snapshot.unplanned)],
    ["savings", Math.max(0, snapshot.savings + planned("savings"))],
  ];
  const spent = out.reduce((a, [, x]) => a + x, 0);
  // What came in: the income, a carry in and a first month's opening.
  const income = Math.max(0, spent + v);
  const all = Math.max(income, spent, 1);
  const labels: Record<SplitKind, string | null> = {
    fixed: C.split.fixed,
    everyday: C.split.everyday,
    unplanned: C.split.unplanned,
    savings: C.split.savings,
    leftover: null,
  };
  const parts = [...out, ["leftover", Math.max(0, v)] as [SplitKind, number]]
    .filter(([, x]) => x > 0)
    .map(([kind, x]) => ({ kind, ratio: x / all, label: labels[kind] }));
  const margin =
    snapshot.planned.income -
    snapshot.planned.bills -
    snapshot.planned.spending -
    snapshot.planned.savings;
  return {
    label:
      v < 0
        ? C.missed
        : unresolved.length > 0
          ? C.shouldRemain
          : C.remainOf(monthWord(month)),
    pencil: unresolved.length > 0 && v >= 0,
    amount: Math.abs(v) as Cents,
    under: under ?? C.marginPlanned(formatMoney(margin)),
    split: {
      parts,
      marker: v < 0 ? income / all : null,
      spoken: C.splitLabel(
        out
          .filter(([, x]) => x > 0)
          .map(([kind, x]) => `${labels[kind]} ${formatMoney(x)}`),
        formatMoney(income),
      ),
    },
  };
}

/** The figure, said: _Reste de novembre : 126 euros 40._ */
export function pocketSpoken(view: ClosePocketView): string {
  return `${view.label}${NBSP}: ${spokenMoney(view.amount)}.`;
}

// ---- Novembre en détail ----

export type CloseDetailRow = {
  name: string;
  amount: string;
  /** _sur 150 €_, in pencil, only when it differs. */
  plan: string | null;
  /** _à confirmer_, _pas ce mois-ci_, _30 € passent en décembre_. */
  note: string | null;
};

export type CloseDetailGroup = {
  key: string;
  label: string;
  /** _+ 2 580 €_, _− 1 191,68 €_. */
  amount: string;
  /** A bill in it to confirm. */
  pencil: boolean;
  rows: CloseDetailRow[];
};

export type CloseDetailView = {
  title: string;
  groups: CloseDetailGroup[];
  total: { label: string; amount: string; pencil: boolean };
};

/** _+ 2 580 €_, _− 390,70 €_; nothing at all: _0 €_, with no sign. */
const signed = (cents: number, sign: "+" | "−") =>
  cents === 0
    ? formatMoney(0)
    : `${cents < 0 ? (sign === "+" ? "−" : "+") : sign}${NBSP}${formatMoney(Math.abs(cents))}`;

const KINDS = [
  ["income", "+", "incomeRow"],
  ["bill", "−", "fixed"],
  ["spending", "−", "everyday"],
  ["savings", "−", "savings"],
] as const;

/**
 * One sum, from income to the leftover: each kind with its lines (the plan
 * in pencil beside the amount only when they differ), _Hors plan_ with its
 * purchases, the carries, then _Reste de novembre_. A zero term is left
 * out. No links to Activité.
 */
export function closeDetailView({
  snapshot,
  lines,
  month,
  unresolved,
  skipped,
  unplanned,
  rules,
}: {
  snapshot: MonthSnapshot;
  lines: readonly Pick<Line, "id" | "name">[];
  month: MonthKey;
  /** Still to confirm: at their plan, _à confirmer_. */
  unresolved: readonly Pick<DueItem, "lineId" | "kind" | "planned">[];
  /** Not paid this month: _pas ce mois-ci_. */
  skipped: readonly Id[];
  unplanned: readonly { name: string; amount: Cents }[];
  rules?: MonthStartRule[];
}): CloseDetailView {
  const next = monthWord(addMonths(month, 1));
  const pending = new Map(unresolved.map((u) => [u.lineId as string, u]));
  const skip = new Set<string>(skipped);
  const nameOf = (id: string) => lines.find((l) => l.id === id)?.name ?? "";
  const totals: Record<(typeof KINDS)[number][0], number> = {
    income: snapshot.income,
    bill: snapshot.bills,
    spending: snapshot.spending,
    savings: snapshot.savings,
  };
  const groups: CloseDetailGroup[] = [];
  // A first month's opening and a carry in come before the kinds.
  const eq = closeEquation(snapshot, month, rules).terms;
  if (snapshot.opening !== undefined && snapshot.opening !== 0) {
    const term = eq[0];
    if (term)
      groups.push({
        key: "opening",
        label: term.label,
        amount: signed(snapshot.opening, "+"),
        pencil: false,
        rows: [],
      });
  }
  for (const [kind, sign, label] of KINDS) {
    const rows: CloseDetailRow[] = [];
    let total = totals[kind];
    let pencil = false;
    for (const row of snapshot.lines) {
      if (row.kind !== kind) continue;
      const due = pending.get(row.lineId);
      if (due) {
        total += due.planned;
        pencil = true;
        rows.push({
          name: nameOf(row.lineId),
          amount: formatMoney(due.planned),
          plan: null,
          note: C.toConfirm,
        });
        continue;
      }
      if (skip.has(row.lineId)) {
        rows.push({
          name: nameOf(row.lineId),
          amount: formatMoney(0),
          plan: null,
          note: C.notThisMonth,
        });
        continue;
      }
      rows.push({
        name: nameOf(row.lineId),
        amount: formatMoney(row.actual),
        plan:
          kind !== "income" && row.planned !== row.actual
            ? C.goal(formatMoney(row.planned))
            : null,
        note:
          row.rolloverCarry > 0
            ? C.carries(formatMoney(row.rolloverCarry), next)
            : null,
      });
    }
    if (total === 0 && rows.length === 0) continue;
    groups.push({
      key: kind,
      label: kind === "income" ? C.incomeRow : C.split[label as "fixed"],
      amount: signed(total, sign),
      pencil,
      rows,
    });
    // What the month before carried in, right after the income.
    if (kind === "income" && snapshot.carriedIn !== 0) {
      const term = eq.find(
        (t) =>
          t.label.startsWith("Reporté ") && !t.label.startsWith("Reporté sur"),
      );
      if (term)
        groups.push({
          key: "carriedIn",
          label: term.label,
          amount: signed(snapshot.carriedIn, "+"),
          pencil: false,
          rows: [],
        });
    }
  }
  if (snapshot.unplanned !== 0 || unplanned.length > 0)
    groups.push({
      key: "unplanned",
      label: C.split.unplanned,
      amount: signed(snapshot.unplanned, "−"),
      pencil: false,
      rows: unplanned.map((p) => ({
        name: p.name,
        amount: formatMoney(p.amount),
        plan: null,
        note: null,
      })),
    });
  if (snapshot.rolloverCarried !== 0)
    groups.push({
      key: "carried",
      label: C.carriedTo(next),
      amount: signed(snapshot.rolloverCarried, "−"),
      pencil: false,
      rows: snapshot.lines
        .filter((r) => r.rolloverCarry !== 0)
        .map((r) => ({
          name: nameOf(r.lineId),
          amount: formatMoney(r.rolloverCarry),
          plan: null,
          note: null,
        })),
    });
  const expected = expectedLeftover({
    leftover: snapshot.leftover,
    unresolved: unresolved as DueItem[],
  });
  return {
    title: C.detailTitle(monthWord(month)),
    groups,
    total: {
      label: expected < 0 ? C.missed : C.remainOf(monthWord(month)),
      amount: formatMoney(Math.abs(expected), ALWAYS),
      pencil: unresolved.length > 0,
    },
  };
}

// ---- sharing what is left ----

/** `closeShareView`'s input: the leftover less what a done transfer already sent. */
export function shareInputOf(
  preview: Pick<ClosePreview, "leftover" | "alreadySent">,
  pots: readonly ClosePot[],
  nextMonthDays: number,
): CloseShareInput {
  return {
    leftover: (preview.leftover - (preview.alreadySent?.amount ?? 0)) as Cents,
    pots,
    nextMonthDays,
  };
}

/**
 * A pot as Comptes' filled pocket, at its balance once the share lands
 * (`after`): the solid level to the lower of now and later, the light one
 * to the higher. A pot without a goal fills to the higher.
 */
export function potTileView(pot: ObjectPot, after: Cents): FilledPocketView {
  const high = Math.max(pot.balance, after);
  const low = Math.min(pot.balance, after);
  const of = (x: number) => {
    const goal = pot.goal ?? high;
    return goal <= 0 ? 0 : Math.min(1, Math.max(0, x / goal));
  };
  return {
    id: pot.id,
    name: pot.name,
    icon: pot.icon,
    color: pot.color,
    amount: formatMoney(after),
    goal: pot.goal === null ? "" : C.goal(formatMoney(pot.goal)),
    level: of(low),
    laterLevel: of(high),
    spoken: C.potLabel(pot.name, formatMoney(after, ALWAYS)),
  };
}

// ---- a closed month ----

/**
 * Under a closed month's figure: _Mis dans ta poche Voyage_ (and _6,40 €
 * pour décembre_ when shared; over, _Pris dans…, … sur décembre_), _Gardé
 * pour décembre_, _À rattraper en décembre_, _Tout a servi_.
 */
export function closedWhere({
  leftover,
  split,
  potName,
  month,
}: {
  leftover: Cents;
  split: { pot: number; nextMonth: number };
  potName: string | null;
  month: MonthKey;
}): string {
  const next = monthWord(addMonths(month, 1));
  if (leftover === 0) return C.allUsed;
  if (split.pot !== 0 && potName)
    return C.putIn(
      potName,
      split.nextMonth !== 0 ? formatMoney(Math.abs(split.nextMonth)) : null,
      next,
      leftover < 0,
    );
  return leftover < 0 ? C.catchUp(next) : C.keptFor(next);
}

// ---- what the bundle doesn't carry ----

export type CloseExtras = {
  /** Each pot's look (Comptes' filled pockets). */
  pots: ObjectPot[];
  /** The month's purchases outside the plan, the largest first. */
  unplanned: { name: string; amount: Cents }[];
  /** A purchase added after the close, counted in the next month. */
  late: { name: string; amount: Cents; date: IsoDate } | null;
};

/**
 * From the store: the pots' icons and colours, the month's purchases with
 * no line (_Hors plan_'s rows), and a closed month's late purchase.
 */
export function closeExtrasOf(
  state: LocalState,
  { month, closedAt }: { month: MonthKey; closedAt: string | null },
): CloseExtras {
  const { rules } = settingsResponseOf(state);
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  const groups = [
    ...listGroupsOf(state),
    ...listGroupsOf(state, { archived: true }),
  ];
  const pots = [
    ...listPotsOf(state),
    ...listPotsOf(state, { archived: true }),
  ].map(
    (p): ObjectPot => ({
      id: p.id,
      name: p.name,
      icon: p.icon,
      color: potColor(p.id, { lines, groups }),
      balance: p.balance,
      goal: p.targetAmount,
    }),
  );
  const lineIds = new Set<string>(lines.map((l) => l.id));
  const expenses = rules.length
    ? transactionsForMonthsOf(state, [month], rules).filter(
        (t) =>
          t.deletedAt === null &&
          t.type === "expense" &&
          (t.lineId === null || !lineIds.has(t.lineId)),
      )
    : [];
  const named = (t: (typeof expenses)[number]) =>
    t.name?.trim() || t.description?.trim() || C.split.unplanned;
  const inMonth = closedAt
    ? expenses.filter((t) => t.createdAt <= closedAt)
    : expenses;
  const after = closedAt ? expenses.filter((t) => t.createdAt > closedAt) : [];
  const late = after.length === 1 ? after[0] : undefined;
  return {
    pots,
    unplanned: inMonth
      .map((t) => ({ name: named(t), amount: t.amount as Cents }))
      .sort((a, b) => b.amount - a.amount),
    late: late
      ? {
          name: named(late),
          amount: late.amount as Cents,
          date: todayIn(POCKET_TIME_ZONE, new Date(late.createdAt)),
        }
      : null,
  };
}

/** _Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre._ */
export function lateText(
  late: CloseExtras["late"],
  month: MonthKey,
): string | null {
  if (!late) return null;
  const [, m, d] = parseIsoDate(late.date);
  return C.late(
    late.name,
    formatMoney(late.amount),
    `${dayOrdinal(d)} ${monthName(m, "long")}`,
    monthWord(addMonths(month, 1)),
  );
}

/**
 * Under a closed month's sum, when it changed after its close: one late
 * purchase outside the plan that is the whole change says itself
 * (`lateText`); any other change, the engine's net total, _Modifié après
 * clôture : −12 €_ (`lateChangeNote`). No change, nothing.
 */
export function closedLateText(
  late: CloseExtras["late"],
  lateChange: Cents | null,
  month: MonthKey,
): string | null {
  if (!lateChange) return null;
  if (late && late.amount === -lateChange) return lateText(late, month);
  return lateChangeNote(lateChange);
}
