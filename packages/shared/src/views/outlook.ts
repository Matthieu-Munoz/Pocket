import type { ComingMonth, Milestone, YearGridRow } from "../api/ahead";
import type { GroupColor } from "../domain/groups";
import { isUndated, type LineKind } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { comingMonths, milestones, yearGrid } from "../engine/projection";
import { dueDate, lastMonthOf, planFor } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import { capitalize, formatMonth, monthName } from "../format/dates";
import { formatMoney, NBSP } from "../format/money";
import type { LocalState } from "../local/types";
import { lineIcon } from "../ui/group-icons";
import { OUTLOOK_COPY as C } from "../ui/outlook-copy";
import { PLAN_BAND_TITLES } from "../ui/plan-bands";
import { UNDATED_COPY } from "../ui/undated";
import { monthInputWithRules } from "./month-input";
import { rulesOf } from "./support";

export const monthWord = (key: string) =>
  monthName(Number(key.slice(5)), "long");
export const ofMonth = (key: string) =>
  (/^[ao]/.test(monthWord(key)) ? "d’" : "de ") + monthWord(key);
export function currentPlan(state: LocalState, today: IsoDate) {
  const rules = rulesOf(state);
  return rules.length
    ? monthInputWithRules(state, rules, budgetMonthOf(today, rules))
    : null;
}

type Cell = YearGridRow["cells"][number];
export type OutlookRow = {
  id: string;
  /** The line it stands for, which it opens; none for a section or _Hors plan_. */
  lineId?: Id;
  name: string;
  icon: string;
  color: GroupColor;
  cells: Cell[];
  children?: OutlookRow[];
};

function timeline(input: MonthInput, today: IsoDate) {
  const start = addMonths(input.month, -5),
    end = addMonths(input.month, 12);
  const years = Array.from(
    { length: Number(end.slice(0, 4)) - Number(start.slice(0, 4)) + 1 },
    (_, i) => Number(start.slice(0, 4)) + i,
  );
  const grids = years.map((y) => yearGrid(input, y, today));
  const months = grids
    .flatMap((g) => g.at(-1)?.cells.map((c) => c.month) ?? [])
    .filter((m) => m >= start && m <= end);
  const cells = (id: Id | null) => {
    const map = new Map(
      grids.flatMap(
        (grid) =>
          grid
            .find((r) => r.kind !== "group" && r.lineId === id)
            ?.cells.map((c) => [c.month, c] as const) ?? [],
      ),
    );
    return months.map(
      (month) => map.get(month) ?? { month, planned: null, actual: null },
    );
  };
  const rows: OutlookRow[] = [];
  function section(
    kind: LineKind,
    name: string,
    icon: string,
    color: GroupColor,
  ) {
    const lines = input.lines
      .filter((l) => l.kind === kind)
      .sort(
        (a, b) =>
          input.groups.findIndex((g) => g.id === a.groupId) -
          input.groups.findIndex((g) => g.id === b.groupId),
      );
    const children: OutlookRow[] = lines
      .map((l) => {
        const g = input.groups.find((g) => g.id === l.groupId);
        return {
          id: l.id,
          lineId: l.id,
          name: l.name,
          color: g?.color ?? color,
          icon: lineIcon(l, { icon: g?.icon ?? icon }, input.pots),
          cells: cells(l.id),
        };
      })
      .filter((r) =>
        r.cells.some((c) => c.actual !== null || c.planned !== null),
      );
    if (!children.length) return;
    if (kind === "spending") {
      rows.push(...children);
      return;
    }
    const included = children.filter(
      (c) => !lines.find((l) => l.id === c.id)?.paidFromPotId,
    );
    const sum = (i: number, key: "planned" | "actual") => {
      const values = included.flatMap((r) => r.cells[i]?.[key] ?? []);
      return values.length ? values.reduce((a, b) => a + b, 0) : null;
    };
    rows.push({
      id: kind,
      name,
      icon,
      color,
      children,
      cells: months.map((month, i) => ({
        month,
        planned: sum(i, "planned"),
        actual: sum(i, "actual"),
      })),
    });
  }
  section("income", "Revenus", "payments", "olive");
  section("bill", "À date fixe", "event_repeat", "ardoise");
  section("spending", "", "shopping_cart", "menthe");
  const off = cells(null);
  if (off.some((c) => c.actual))
    rows.push({
      id: "off",
      name: C.offPlan,
      icon: "more_horiz",
      color: "ardoise",
      cells: off,
    });
  section("savings", "Épargne", "savings", "mimosa");
  return {
    rows,
    months,
    now: input.month,
    current: months.indexOf(input.month),
  };
}

// Every contribution has the same size, so the smallest margin up to
// each possible target caps all the payments leading up to that target.
export function projectLimit(months: ComingMonth[]) {
  let cap = Infinity,
    best = 0;
  for (const [i, m] of months.entries()) {
    cap = Math.min(cap, m.margin);
    best = Math.max(best, (i + 1) * cap);
  }
  return best;
}

export function projectOptions(
  months: ComingMonth[],
  amount: number,
  billMonth?: MonthKey,
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return [];
  return months.flatMap(({ month }, i) => {
    if (billMonth && month !== billMonth) return [];
    const monthly = Math.ceil(amount / (i + 1));
    const margins = months.slice(0, i + 1).map((m) => ({
      month: m.month,
      margin: m.margin + (m.month === billMonth ? amount : 0) - monthly,
    }));
    const minimum = Math.min(...margins.map((m) => m.margin));
    return minimum < 0 ? [] : [{ month, monthly, minimum, margins }];
  });
}

function events(input: MonthInput, month: MonthKey, ends: Id[]) {
  return (
    planFor(month, input)
      .flatMap(({ line: l, planned }) => {
        const date = dueDate(l, month, input);
        // A purchase with no date is only in its month: no day is made up.
        const undated = isUndated(l);
        if ((!date && !undated) || !planned) return [];
        const last = lastMonthOf(l, input) === month || ends.includes(l.id);
        const potBill =
          l.potId &&
          input.lines.some(
            (b) => b.paidFromPotId === l.potId && b.archivedAt === null,
          );
        if (
          potBill ||
          (!last && l.frequency !== "yearly" && l.frequency !== "once")
        )
          return [];
        const group = input.groups.find((g) => g.id === l.groupId);
        const reason = l.paidFromPotId
          ? C.reasons.pot
          : l.frequency === "once"
            ? C.reasons.once
            : last
              ? C.reasons.last
              : C.reasons.yearly;
        const shown =
          undated && reason === C.reasons.once ? UNDATED_COPY.hint : reason;
        return [
          {
            month,
            date,
            line: l,
            amount: planned,
            reason: shown,
            description: reason === C.reasons.last ? C.stops(l.name) : l.name,
            color: group?.color ?? ("ardoise" as GroupColor),
            icon: lineIcon(l, { icon: group?.icon ?? "event" }, input.pots),
          },
        ];
      })
      // With no date: after the month's dated ones.
      .sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))
  );
}
/** What a coming month says of a pot, and the pot it opens (null: archived). */
export type MonthNote = { text: string; potId: Id | null };

/** A line in a coming month's figure; `amount` null: its pot pays it all. */
export type MonthLine = { id: Id; name: string; amount: Cents | null };

/**
 * What each figure of a coming month is made of, in the plan's order, so the
 * amounts add up to it: only the part of a bill its pot can't pay counts
 * (`comingMonths`). A bill its pot pays in full is there without an amount.
 */
function monthLines(
  input: MonthInput,
  month: MonthKey,
  notes: Milestone[],
): Record<LineKind, MonthLine[]> {
  const lines: Record<LineKind, MonthLine[]> = {
    income: [],
    bill: [],
    spending: [],
    savings: [],
  };
  for (const { line, planned } of planFor(month, input)) {
    if (!planned) continue;
    const amount = line.paidFromPotId
      ? (notes.find((n) => n.kind === "potShort" && n.lineId === line.id)
          ?.amount ?? null)
      : planned;
    lines[line.kind].push({ id: line.id, name: line.name, amount });
  }
  return lines;
}

export function outlook(state: LocalState, today: IsoDate) {
  const input = currentPlan(state, today);
  if (!input?.lines.some((l) => !l.archivedAt))
    return { kind: "empty" as const };
  const points = comingMonths(input, input.month, 13, today);
  const changes = milestones(input, addMonths(input.month, 1), 12, today);
  let cumulative = 0;
  const columns = points.map((m, i) => {
    if (i) cumulative += m.margin;
    const notes = changes.filter((c) => c.month === m.month);
    const tickets = i
      ? events(
          input,
          m.month,
          notes.flatMap((c) =>
            c.kind === "loanEnd" && c.lineId ? [c.lineId] : [],
          ),
        )
      : [];
    return {
      ...m,
      cumulative,
      tickets,
      aside: m.pots.reduce((a, b) => a + b.balance, 0),
      debt: m.loans.reduce((a, b) => a + b.remaining, 0),
      lines: monthLines(input, m.month, notes),
      notes: notes.flatMap((c): MonthNote[] => {
        const name = input.lines.find((l) => l.id === c.lineId)?.name;
        const pot = input.pots.find((p) => p.id === c.potId);
        const potId = pot && !pot.archivedAt ? pot.id : null;
        if (c.kind === "potShort")
          return [
            {
              text: C.potShort(name ?? "", formatMoney(c.amount ?? 0)),
              potId,
            },
          ];
        if (c.kind === "potPaysBill")
          return [
            { text: C.potPays(name ?? "", formatMoney(c.amount ?? 0)), potId },
          ];
        if (c.kind === "potTarget")
          return [{ text: C.potTarget(pot?.name ?? ""), potId }];
        return [];
      }),
    };
  });
  const months = columns.slice(1);
  const tight = months.reduce((a, b) => (a.margin <= b.margin ? a : b));
  const short = months.find((m) => m.margin < 0);
  const accounts = input.accounts.filter(
    (a) => a.kind === "savings" && !a.archivedAt,
  );
  const spread = short?.tickets
    .filter(
      (t) =>
        t.line.kind === "bill" &&
        !t.line.paidFromPotId &&
        !t.line.loanAccountId &&
        ["once", "yearly"].includes(t.line.frequency),
    )
    .sort((a, b) => b.amount - a.amount)
    .flatMap((ticket) =>
      projectOptions(months, ticket.amount, ticket.month).map((option) => ({
        ticket,
        option,
      })),
    )[0];
  return {
    kind: "plan" as const,
    columns,
    months,
    from: addMonths(input.month, 1),
    tight,
    projections: [
      ...input.pots.map((p) => ({
        kind: "pot" as const,
        hash: `#pot-${p.id}`,
        name: p.name,
        id: p.id,
      })),
      ...input.accounts
        .filter((a) => a.kind === "loan")
        .map((a) => ({
          kind: "loan" as const,
          hash: `#loan-${a.id}`,
          name: a.name,
          id: a.id,
        })),
    ],
    short,
    spread,
    accounts,
    hasPots: points.some((p) => p.pots.length > 0),
    timeline: timeline(input, today),
  };
}
export type Outlook = Extract<ReturnType<typeof outlook>, { kind: "plan" }>;

/** A sync may remove the chosen account while Project or Spread is open.
 * Keep the draft, but never silently move savings to a different account. */
export function projectAccount(
  accounts: Outlook["accounts"],
  selected: Id | undefined,
) {
  return accounts.find((account) => account.id === selected)?.id;
}

export function lookout(view: Outlook, index: number | null) {
  const c = view.columns[index ?? 12] ?? view.tight;
  return {
    label: (view.hasPots ? C.asideBy : C.marginBy)(
      formatMonth(c.month, "long"),
    ),
    amount: view.hasPots ? c.aside : c.cumulative,
    note: !view.hasPots
      ? C.ifNothingMore
      : index === 0
        ? C.thisMonth
        : C.marginUntil(formatMoney(c.cumulative)),
    caption:
      index === null
        ? ""
        : c.tickets
            .map((t) =>
              t.reason === C.reasons.last
                ? t.description
                : [t.description, t.reason].join(", "),
            )
            .join(" · ") ||
          `Marge ${ofMonth(c.month)} : ${formatMoney(c.margin)}`,
    columns: view.columns.map((m) => ({
      month: m.month,
      value: view.hasPots ? m.aside : 0,
      yellow: Math.max(0, m.cumulative),
    })),
  };
}
/**
 * A pot or a loan in a month (AP-12): _Voyage : 1 200 € de côté_, _Prêt
 * auto : 3 024 € à rembourser_; null when it isn't in that month.
 */
export function projectionText(
  month: Outlook["months"][number],
  focus: Outlook["projections"][number],
): string | null {
  const pot = month.pots.find((p) => p.potId === focus.id);
  const loan = month.loans.find((l) => l.accountId === focus.id);
  if (pot)
    return `${focus.name}${NBSP}: ${formatMoney(pot.balance)} ${C.aside}`;
  if (loan)
    return `${focus.name}${NBSP}: ${formatMoney(loan.remaining)} ${C.toRepay}`;
  return null;
}

/** A piece of the end-of-month sentence; the amounts are `strong`. */
export type SentencePart = { text: string; strong?: true };

/**
 * _À la fin du mois : 6 833,36 € de côté, 3 447 € à rembourser._ (avenir
 * `index.html:419`, AP-12): a zero part left out, _plus rien à rembourser_ the
 * month a loan reaches 0; null when neither part has a value. In parts, so the
 * apps set the amounts in bold.
 */
export function endOfMonthParts(
  month: Pick<Outlook["months"][number], "aside" | "debt" | "loans">,
): SentencePart[] | null {
  if (month.aside === 0 && month.debt === 0) return null;
  const items: SentencePart[][] = [];
  if (month.aside !== 0)
    items.push([
      { text: formatMoney(month.aside), strong: true },
      { text: ` ${C.aside}` },
    ]);
  if (month.debt !== 0)
    items.push([
      { text: formatMoney(month.debt), strong: true },
      { text: ` ${C.toRepay}` },
    ]);
  else if (month.loans.length > 0) items.push([{ text: C.nothingToRepay }]);
  const parts: SentencePart[] = [{ text: `${C.endOfMonth}${NBSP}: ` }];
  items.forEach((item, i) => {
    if (i > 0) parts.push({ text: ", " });
    parts.push(...item);
  });
  parts.push({ text: "." });
  // Neighbouring plain pieces read as one.
  return parts.reduce<SentencePart[]>((out, p) => {
    const last = out.at(-1);
    if (last && !last.strong && !p.strong) last.text += p.text;
    else out.push({ ...p });
    return out;
  }, []);
}

/** `endOfMonthParts` as one string (an accessible name, a plain line). */
export function endOfMonthText(
  month: Pick<Outlook["months"][number], "aside" | "debt" | "loans">,
): string | null {
  return (
    endOfMonthParts(month)
      ?.map((p) => p.text)
      .join("") ?? null
  );
}

/** A pot or a loan at the end of a coming month, which it opens. */
export type MonthPlace = {
  kind: "pot" | "loan";
  id: Id;
  name: string;
  value: string;
};

/**
 * What the end-of-month sentence adds up: each pot with money in it, then
 * each loan still to repay.
 */
export function monthPlaces(
  m: Pick<Outlook["months"][number], "pots" | "loans">,
  projections: Outlook["projections"],
): MonthPlace[] {
  const named = (
    kind: MonthPlace["kind"],
    id: Id,
    amount: Cents,
  ): MonthPlace[] => {
    const at = projections.find((p) => p.kind === kind && p.id === id);
    return at && amount
      ? [{ kind, id, name: at.name, value: formatMoney(amount) }]
      : [];
  };
  return [
    ...m.pots.flatMap((p) => named("pot", p.potId, p.balance)),
    ...m.loans.flatMap((l) => named("loan", l.accountId, l.remaining)),
  ];
}

/** A coming month's four figures, each with the lines it is made of. */
export function monthDetails(m: Outlook["months"][number]) {
  const signed = (value: Cents) => (value > 0 ? "+" : "") + formatMoney(value);
  return (
    [
      ["income", m.income, 1],
      ["bill", m.bills, -1],
      ["spending", m.spending, -1],
      ["savings", m.savings, -1],
    ] as const
  ).map(([kind, total, sign]) => ({
    kind,
    label: PLAN_BAND_TITLES[kind],
    value: signed(sign * total),
    lines: m.lines[kind].map(({ id, name, amount }) => ({
      id,
      name,
      value: amount === null ? C.reasons.pot : signed(sign * amount),
    })),
  }));
}

/**
 * The column a month in the address reads (`?read=2027-03`); null for none,
 * or one that isn't among the thirteen.
 */
export function readColumn(
  view: Pick<Outlook, "columns">,
  month: string | null,
): number | null {
  const at = view.columns.findIndex((c) => c.month === month);
  return at < 0 ? null : at;
}
export function timelineLabel(month: MonthKey, current: MonthKey) {
  return capitalize(
    month === current
      ? C.current(monthWord(month))
      : formatMonth(month, "long"),
  );
}
