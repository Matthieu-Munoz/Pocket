// Rapports on Android (D14.2; docs/design/screens/reports.md, the lock in
// docs/design/prototypes/rapports): what the screen says, from the shared
// view model (`rapportsBundle`, `rapportsView`, `rapportsBarLines`) and the
// words of `REPORTS_COPY`. Pure: the screen only draws it. Every amount is
// integer cents until it is formatted here, and TalkBack hears it from the
// cents (`spokenMoney`, D9), never from the formatted string.
import {
  REPORTS_COPY as C,
  type Cents,
  capitalize,
  euroAverage,
  formatMoney,
  type GroupColor,
  habitMonths,
  type Id,
  type IsoDate,
  isUndated,
  type LocalState,
  type MonthKey,
  monthName,
  monthWord,
  parseMonthKey,
  plannedHabits,
  purchaseKey,
  purchaseLabel,
  type RapportsBarLine,
  type RapportsBundle,
  type RapportsView,
  type ReportBar,
  rapportsBarLines,
  rapportsBundle,
  rowName,
  spokenMoney,
  type UnplannedHabit,
} from "@pocket/shared";

/** What the screen reads from the store, once per change. */
export type ReportsRead = {
  bundle: NonNullable<RapportsBundle>;
  scheduled: Record<
    string,
    { lineId: Id; amount: Cents; from: MonthKey | null }
  >;
  /** Each line's name and its group's colour (the opened bars' rows). */
  lines: Record<Id, { name: string; color: GroupColor }>;
  /** Where _Prévoir_ puts a new line (see `prevoirGroup`). */
  groupId: Id | null;
} | null;

/** Rapports' data; null before setup's start day (no rules). */
export function reportsRead(state: LocalState, today: IsoDate): ReportsRead {
  const bundle = rapportsBundle(state, { today });
  if (!bundle) return null;
  const groups = new Map(state.all("group").map((g) => [g.id, g]));
  const lines: Record<Id, { name: string; color: GroupColor }> = {};
  for (const l of state.all("line")) {
    const color = groups.get(l.groupId)?.color ?? "ardoise";
    lines[l.id] = { name: l.name, color };
  }
  return {
    bundle,
    lines,
    groupId: prevoirGroup(state),
    scheduled: Object.fromEntries(plannedHabits(state, bundle)),
  };
}

/**
 * The group _Prévoir_ puts a new line in (the lock doesn't say: x-data's
 * open question): the first live group, in Plan's order, that holds a live
 * monthly spending line (not one purchase with no date); else the first live group.
 */
export function prevoirGroup(state: LocalState): Id | null {
  const live = state
    .all("group")
    .filter((g) => g.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const spending = new Set(
    state
      .all("line")
      .filter(
        (l) =>
          l.archivedAt === null &&
          l.kind === "spending" &&
          !isUndated(l) &&
          l.frequency === "monthly",
      )
      .map((l) => l.groupId),
  );
  return (live.find((g) => spending.has(g.id)) ?? live[0])?.id ?? null;
}

const money = (cents: Cents) => formatMoney(cents);
const word = (month: MonthKey) => monthWord(month);

/** Under a column: _juil._ up to seven months, the initial from eight on. */
export function columnCaption(month: MonthKey, count: number): string {
  const m = parseMonthKey(month)[1];
  return count < 8
    ? monthName(m, "short")
    : (monthName(m, "long")[0]?.toUpperCase() ?? "");
}

/** The pocket's words: its name, the sentence under the figure, the yellow key. */
export type PocketText = {
  label: string;
  figure: Cents;
  note: string;
  /** _dont 592,40 € de restes du mois_; null with nothing sent to a pot. */
  key: string | null;
  /** The columns' slider value: _octobre, 560,17 euros épargnés_. */
  value: string;
};

export function pocketText(view: RapportsView, current: MonthKey): PocketText {
  const p = view.pocket;
  const read = view.reading;
  const sent = (list: RapportsView["columns"]) =>
    list.reduce((a, c) => a + (c.status === "closed" ? c.sent : 0), 0);
  let label: string;
  let note: string;
  let key: Cents;
  if (p.kind === "all") {
    label = view.span
      ? C.savedRange(word(view.span.from), word(view.span.to))
      : C.savedIn(word(current));
    note = C.perMonthShare(money(p.perMonth), p.incomeShare);
    key = sent(view.columns);
  } else if (p.kind === "closed") {
    label = C.savedIn(word(p.month));
    note = C.monthShare(p.incomeShare, p.best);
    key = sent(view.columns.filter((c) => c.month === p.month));
  } else {
    label = C.savedIn(word(p.month));
    note = (p.status === "current" ? C.current : C.notClosed)(
      money(p.plannedSavings),
    );
    key = 0;
  }
  return {
    label,
    figure: p.saved,
    note,
    key: key > 0 ? C.leftovers(money(key), read === null) : null,
    value: C.readerValue(
      read ? word(read) : null,
      spokenMoney(p.saved, { centsMode: "always" }),
    ),
  };
}

/** The four bars' look: Home's bars, by the lock's colours and icons. */
export const BAR_LOOK: Record<
  ReportBar,
  { icon: string; color: GroupColor | null }
> = {
  fixed: { icon: "event_repeat", color: "ardoise" },
  everyday: { icon: "shopping_cart", color: "menthe" },
  unplanned: { icon: "more_horiz", color: null },
  saved: { icon: "savings", color: "mimosa" },
};

export type BarText = {
  bar: ReportBar;
  name: string;
  icon: string;
  color: GroupColor | null;
  amount: string;
  /** _d’habitude 484 €_ beside the name, or null. */
  usual: string | null;
  spoken: string;
  /** The level: the amount over the largest of the four. */
  level: number;
};

export function barsText(view: RapportsView): BarText[] {
  const max = Math.max(1, ...view.bars.map((b) => b.amount));
  const all = view.reading === null;
  return view.bars.map((b) => {
    const name = C.bars[b.bar];
    return {
      bar: b.bar,
      name,
      ...BAR_LOOK[b.bar],
      amount: money(b.amount),
      usual: b.far ? C.usual(money(b.usual)) : null,
      spoken: C.barLabel(
        name,
        spokenMoney(b.amount),
        all,
        b.far ? spokenMoney(b.usual) : null,
      ),
      level: Math.max(0, b.amount) / max,
    };
  });
}

/** The sentence under the bars, so the figures add up to the income. */
export function footText(view: RapportsView): string {
  const { foot } = view;
  const mode = foot.perMonth ? "average" : foot.soFar ? "open" : "closed";
  const parts = [C.spent(money(foot.spent), mode)];
  const k = foot.kept;
  if (k?.kind === "kept")
    parts.push(
      k.into
        ? C.keptFor(money(k.amount), word(k.into))
        : C.kept(money(k.amount)),
    );
  else if (k?.kind === "fromBefore")
    parts.push(C.cameFrom(money(k.amount), word(k.from)));
  else if (k?.kind === "over") parts.push(C.overIncome(money(k.amount)));
  return C.foot(parts);
}

/** Under it, what was added after the close to a later month; null: nothing. */
export function lateText({ foot }: RapportsView): string | null {
  if (foot.late.length === 0) return null;
  return C.foot(
    foot.late.map((l) =>
      C.lateInto(money(Math.abs(l.amount)), word(l.month), l.amount > 0),
    ),
  );
}

/** One row of an opened bar: a line, _Hors plan_ or _Restes du mois_. */
export type PanelRow = {
  id: string;
  name: string;
  /** Null: the neutral grey (Hors plan); `highlight`: the yellow leftovers. */
  color: GroupColor | "highlight" | null;
  /** Per column, oldest first. */
  months: { month: MonthKey; real: Cents; planned: Cents; current: boolean }[];
  amount: string;
  /** _sur 155 €_ when the plan differs, else null. */
  planned: string | null;
  spoken: string;
};

/** What a bar shows opened in place. */
export function panelRows(
  read: NonNullable<ReportsRead>,
  bar: ReportBar,
  reading: MonthKey | null,
): PanelRow[] {
  const { months } = read.bundle;
  const closed = months.filter((m) => m.status === "closed");
  const current = (m: { status: string }) => m.status !== "closed";
  const average = (values: Cents[]) => euroAverage(values, closed.length);
  const own = (
    id: string,
    name: string,
    color: PanelRow["color"],
    of: (m: (typeof months)[number]) => Cents,
  ): PanelRow => {
    const at = reading ? months.find((m) => m.month === reading) : undefined;
    const amount = at ? of(at) : average(closed.map(of));
    return {
      id,
      name,
      color,
      months: months.map((m) => ({
        month: m.month,
        real: of(m),
        planned: 0,
        current: current(m),
      })),
      amount: money(amount),
      planned: null,
      spoken: `${name}, ${spokenMoney(amount)}`,
    };
  };
  if (bar === "unplanned")
    return [own("unplanned", C.bars.unplanned, null, (m) => m.unplanned)];
  const rows = rapportsBarLines(months, bar, reading).map(
    (l: RapportsBarLine): PanelRow => {
      const line = read.lines[l.lineId];
      const name = line?.name ?? C.bars[bar];
      return {
        id: l.lineId,
        name,
        color: line?.color ?? null,
        months: l.months.map((m, i) => ({
          ...m,
          current: current(months[i] ?? { status: "closed" }),
        })),
        amount: money(l.amount),
        planned: l.planned === null ? null : C.planned(money(l.planned)),
        spoken: [
          name,
          spokenMoney(l.amount),
          l.planned === null ? "" : C.planned(spokenMoney(l.planned)),
        ]
          .filter(Boolean)
          .join(", "),
      };
    },
  );
  if (bar === "saved")
    rows.push(
      own("leftovers", C.leftoverRow, "highlight", (m) =>
        Math.max(0, m.sentToPot),
      ),
    );
  return rows;
}

/** The key that remembers a habit planned in this visit. */
export const habitKey = (h: Pick<UnplannedHabit, "kind" | "name">) =>
  h.kind === "oneOff" ? "oneOff" : `name:${h.name ?? ""}`;

export type HabitText = {
  key: string;
  habit: UnplannedHabit;
  name: string;
  meta: string;
  amount: string;
  level: number;
  spoken: string;
  /** Opened: its months (a habit) or its five largest (_Achats ponctuels_). */
  rows: {
    id: string;
    name: string;
    when: string | null;
    amount: string;
    /** The operation; null for a habit's month. */
    tx: Id | null;
  }[];
  /** _Prévoir 440 € par mois_, or once planned _440 € par mois dans ton plan dès janvier._ */
  button: string | null;
  inPlan: string | null;
  /** That line, and the month it starts. */
  planned: { lineId: Id; from: MonthKey } | null;
};

/** _Ce qui n’était pas prévu_: the share of the margin, then what comes back. */
export function unplannedText(
  view: RapportsView,
  scheduled: NonNullable<ReportsRead>["scheduled"],
): {
  share: { bold: string; rest: string } | null;
  habits: HabitText[];
} | null {
  const u = view.unplanned;
  if (!u || u.habits.length === 0) return null;
  const n = view.closedCount;
  // Round the original sum once, not the cent-rounded perMonth.
  const perMonth = (h: UnplannedHabit) => euroAverage([h.total], n);
  const max = Math.max(1, ...u.habits.map(perMonth));
  return {
    share: u.marginShare === null ? null : C.marginShare(u.marginShare),
    habits: u.habits.map((h) => {
      const key = habitKey(h);
      const name = h.kind === "oneOff" ? C.oneOffs : (h.name ?? C.oneOffs);
      const meta =
        h.kind === "oneOff"
          ? C.oneOffsMeta(h.count, n)
          : C.habitMeta(h.months, n);
      const lookup = h.kind === "oneOff" ? "oneOff" : purchaseKey(h.name ?? "");
      const saved = Object.hasOwn(scheduled, lookup)
        ? scheduled[lookup]
        : undefined;
      return {
        key,
        habit: h,
        name,
        meta,
        amount: money(perMonth(h)),
        level: perMonth(h) / max,
        spoken: `${name}, ${meta}, ${spokenMoney(perMonth(h))}`,
        rows: habitRows(h),
        button:
          saved && (h.kind === "recurring" || saved.from)
            ? null
            : C.planButton(money(h.suggested)),
        inPlan: saved?.from
          ? C.inPlanFrom(money(saved.amount), word(saved.from))
          : null,
        planned: saved?.from
          ? { lineId: saved.lineId, from: saved.from }
          : null,
      };
    }),
  };
}

function habitRows(h: UnplannedHabit): HabitText["rows"] {
  if (h.kind === "oneOff")
    return [...h.purchases]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((p) => ({
        id: p.transactionId,
        name: purchaseName(p),
        when: word(p.month),
        amount: money(p.amount),
        tx: p.transactionId,
      }));
  return habitMonths(h).map(([month, amount]) => ({
    id: month,
    name: capitalize(word(month)),
    when: null,
    amount: money(amount),
    tx: null,
  }));
}

/** Its name, else its description, else _Sans nom_. */
const purchaseName = (p: Parameters<typeof purchaseLabel>[0]) =>
  rowName({ lineId: null, name: purchaseLabel(p), emoji: null }, null).primary;

/** _Pas prévu en octobre_: the four largest, the others together, what came late. */
export function monthUnplannedText(view: RapportsView): {
  title: string;
  month: MonthKey;
  /** `tx` null: the others together. */
  rows: { id: string; name: string; amount: string; tx: Id | null }[];
  late: string | null;
} | null {
  const u = view.monthUnplanned;
  if (!u || (u.top.length === 0 && u.late === 0)) return null;
  const rows: {
    id: string;
    name: string;
    amount: string;
    tx: Id | null;
  }[] = u.top.map((p) => ({
    id: p.transactionId,
    name: purchaseName(p),
    amount: money(p.amount),
    tx: p.transactionId,
  }));
  if (u.others)
    rows.push({
      id: "others",
      name: C.others(u.others.count),
      amount: money(u.others.amount),
      tx: null,
    });
  return {
    title: C.notPlannedIn(word(u.month)),
    month: u.month,
    rows,
    late: u.late > 0 ? C.lateAdded(money(u.late)) : null,
  };
}

/** The slip above the pocket while a month waits to be closed. */
export function closeSlip(
  view: RapportsView,
): { month: MonthKey; title: string; detail: string; button: string } | null {
  if (!view.toClose) return null;
  return {
    month: view.toClose,
    title: C.toClose(capitalize(word(view.toClose))),
    detail: C.countsAfter,
    button: C.close,
  };
}

/** _Ton premier rapport arrive quand tu clôtures décembre_. */
export function firstReportText(current: MonthKey): string {
  return C.firstReport(word(current));
}

/**
 * The reader's next state (`reports.chart.select-a-month`): a month read, or
 * null for all of them. Past either end comes back to all; the same month
 * tapped again is the reader's own `clear` (a drag passes it many times).
 */
export function readAt(next: number | null, count: number): number | null {
  return next === null || next < 0 || next >= count ? null : next;
}
