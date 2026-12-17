import type { ComingMonth, YearGridRow } from "../api/ahead";
import type { GroupColor } from "../domain/groups";
import type { LineKind } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { comingMonths, milestones, yearGrid } from "../engine/projection";
import { dueDate, lastMonthOf, planFor } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import { capitalize, formatMonth, monthName } from "../format/dates";
import { formatMoney } from "../format/money";
import type { LocalState } from "../local/types";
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
          name: l.name,
          color: g?.color ?? color,
          icon: g?.icon ?? icon,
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
      name: "Hors plan",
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
  return planFor(month, input)
    .flatMap(({ line: l, planned }) => {
      const date = dueDate(l, month, input);
      if (!date || !planned) return [];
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
        ? "avec sa poche"
        : l.frequency === "once"
          ? "une fois"
          : last
            ? "dernière fois"
            : "une fois par an";
      return [
        {
          month,
          date,
          line: l,
          amount: planned,
          reason,
          description: l.name + (reason === "dernière fois" ? " s’arrête" : ""),
          color: group?.color ?? ("ardoise" as GroupColor),
          icon: group?.icon ?? "event",
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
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
      notes: notes.flatMap((c) => {
        const name = input.lines.find((l) => l.id === c.lineId)?.name;
        if (c.kind === "potShort")
          return [
            name +
              " · " +
              formatMoney(c.amount ?? 0) +
              " restent à payer après la provision.",
          ];
        if (c.kind === "potPaysBill")
          return [`${name} est payé avec sa poche.`];
        if (c.kind === "potTarget")
          return [
            input.pots.find((p) => p.id === c.potId)?.name +
              " atteint son objectif.",
          ];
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
        hash: `#pot-${p.id}`,
        name: p.name,
        id: p.id,
      })),
      ...input.accounts
        .filter((a) => a.kind === "loan")
        .map((a) => ({ hash: `#loan-${a.id}`, name: a.name, id: a.id })),
    ],
    short,
    spread,
    accounts,
    hasPots: points.some((p) => p.pots.length > 0),
    timeline: timeline(input, today),
  };
}
export type Outlook = Extract<ReturnType<typeof outlook>, { kind: "plan" }>;
export function lookout(view: Outlook, index: number | null) {
  const c = view.columns[index ?? 12] ?? view.tight;
  return {
    label:
      (view.hasPots ? "De côté fin " : "Marge d’ici ") +
      formatMonth(c.month, "long"),
    amount: view.hasPots ? c.aside : c.cumulative,
    note: !view.hasPots
      ? "si tu ne dépenses rien de plus"
      : index === 0
        ? "ce mois-ci"
        : `${formatMoney(c.cumulative)} de marge d’ici là`,
    caption:
      index === null
        ? ""
        : c.tickets
            .map((t) =>
              t.reason === "dernière fois"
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
export function projectionText(
  month: Outlook["months"][number],
  focus: Outlook["projections"][number],
) {
  const balance =
    month.pots.find((p) => p.potId === focus.id)?.balance ??
    month.loans.find((l) => l.accountId === focus.id)?.remaining;
  return balance === undefined
    ? null
    : `${focus.name} · ${formatMoney(balance)}`;
}

export function monthDetails(m: Outlook["months"][number]) {
  return (
    [
      ["Revenus", m.income],
      ["Dépenses à date fixe", -m.bills],
      ["Dépenses au fil du mois", -m.spending],
      ["Épargne", -m.savings],
    ] as const
  ).map(([label, value]) => ({
    label,
    value: (value > 0 ? "+" : "") + formatMoney(value),
  }));
}
export function timelineLabel(month: MonthKey, current: MonthKey) {
  return capitalize(
    month === current
      ? `${monthWord(month)}, en cours`
      : formatMonth(month, "long"),
  );
}
