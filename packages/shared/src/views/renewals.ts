import type { Line } from "../domain/lines";
import {
  addDays,
  diffDays,
  type Id,
  type IsoDate,
  isoWeekday,
  lastDayOfMonth,
  makeIsoDate,
  monthOf,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import {
  countedMonthOf,
  lineMonthOf,
  lineRules,
} from "../engine/account-months";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { isSettled } from "../engine/logging";
import { subscriptionTotals } from "../engine/month";
import {
  dueDate,
  lastMonthOf,
  planFor,
  plannedAmount,
} from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import {
  formatDayMonth,
  formatMonth,
  monthName,
  weekDayName,
} from "../format/dates";
import { formatMoney } from "../format/money";
import { dayOrdinal, plural } from "../format/words";
import type { LocalState } from "../local/types";
import { lineIcon } from "../ui/group-icons";
import { currentPlan } from "./outlook";
import { activeClose } from "./rows";

export const renewalChoices = [
  { value: null, label: "Jamais" },
  { value: "week", label: "Une semaine avant" },
  { value: "month", label: "Un mois avant" },
] as const;
export function dueWords(date: IsoDate, today: IsoDate) {
  const n = diffDays(today, date);
  return n === 0
    ? "aujourd’hui"
    : n === 1
      ? "demain"
      : n > 1 && n <= 7
        ? `${weekDayName(isoWeekday(date))}, dans ${n} jours`
        : formatDayMonth(date);
}
export function longDay(date: IsoDate) {
  const [, m, d] = parseIsoDate(date);
  return `${dayOrdinal(d)} ${monthName(m, "long")}`;
}
export function reminderDay(date: IsoDate, lead: Line["renewalReminder"]) {
  if (!lead) return null;
  if (lead === "week") return addDays(date, -7);
  const [y, m] = parseMonthKey(addMonths(monthOf(date), -1));
  return makeIsoDate(
    y,
    m,
    Math.min(lastDayOfMonth(y, m), parseIsoDate(date)[2]),
  );
}
// The current occurrence can still be awaiting validation after its due day.
function nextUnpaid(line: Line, input: MonthInput, today: IsoDate) {
  const now = lineMonthOf(line, today, input);
  const start =
    [now, line.startMonth, line.anchorMonth ?? now].sort().at(-1) ?? now;
  const last = lastMonthOf(line, input);
  const skips = input.overrides.filter(
    (o) => o.lineId === line.id && o.month >= start && !o.amount,
  ).length;
  const limit =
    13 +
    12 * skips +
    12 * lineRules(line, input).length +
    input.transactions.filter(
      (t) =>
        t.lineId === line.id &&
        !t.deletedAt &&
        countedMonthOf(t, input) >= start,
    ).length *
      12;
  for (let i = 0; i < limit; i++) {
    const month = addMonths(start, i);
    if (last && month > last) break;
    const amount = plannedAmount(line, month, input);
    if (!amount) continue;
    const date = dueDate(line, month, input);
    if (date && !isSettled(line, month, input)) return { month, date, amount };
  }
  return null;
}
export function renewalSlips(input: MonthInput, today: IsoDate) {
  return input.lines.flatMap((l) => {
    if (
      !l.subscription ||
      l.archivedAt ||
      l.kind !== "bill" ||
      l.frequency !== "yearly" ||
      !l.renewalReminder
    )
      return [];
    const next = nextUnpaid(l, input, today);
    return next && reminderDay(next.date, l.renewalReminder) === today
      ? [
          {
            id: l.id,
            name: l.name,
            detail: `${formatMoney(next.amount)} le ${longDay(next.date)}`,
          },
        ]
      : [];
  });
}
const periods = {
  monthly: 12,
  every2: 6,
  every3: 4,
  every6: 2,
  yearly: 1,
  once: 1,
  weekly: 52,
};
export function renewals(state: LocalState, today: IsoDate) {
  const input = currentPlan(state, today);
  if (!input) return null;
  const { month } = input;
  const bills = input.lines.filter((l) => l.kind === "bill" && l.subscription);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(month, i));
  // Index the ledger once. Each line uses its own settlement calendar, while
  // we place a debit in the chart by its actual date in the budget calendar.
  function byLine(entries: MonthInput["transactions"]) {
    const map = new Map<Id, Array<(typeof entries)[number]>>();
    for (const entry of entries) {
      if (!entry.lineId || entry.deletedAt) continue;
      const list = map.get(entry.lineId);
      if (list) list.push(entry);
      else map.set(entry.lineId, [entry]);
    }
    return map;
  }
  const counted = byLine(input.transactions);
  const history = input.history ? byLine(input.history) : counted;
  const rows = bills
    .map((line) => {
      const own = { ...input, transactions: counted.get(line.id) ?? [] };
      const payments = (history.get(line.id) ?? [])
        .filter(
          (t) =>
            t.date <= today && (t.type === "expense" || t.type === "refund"),
        )
        .sort((a, b) => a.date.localeCompare(b.date));
      const debits = payments.filter((t) => t.type === "expense");
      const last = debits.at(-1);
      const now = lineMonthOf(line, today, input);
      const end = lastMonthOf(line, input);
      const next = line.archivedAt ? null : nextUnpaid(line, own, today);
      const stopped = Boolean(
        line.archivedAt ||
          (end && end < now) ||
          (!next && (end === now || line.frequency === "once")),
      );
      const annual = subscriptionTotals([line], month, input).yearly;
      const perYear = line.amount * periods[line.frequency];
      const previous =
        line.previousPrice ??
        debits.findLast((t) => t.amount !== line.amount && t !== last)?.amount;
      const corrected =
        last &&
        last.amount !== line.amount &&
        (!line.priceChangedOn || last.date > line.priceChangedOn) &&
        !input.overrides.some(
          (o) =>
            o.lineId === line.id &&
            o.month === countedMonthOf(last, input) &&
            o.amount === last.amount,
        )
          ? last
          : null;
      const columns = months.map(() => ({
        real: 0,
        unpaid: 0,
        paidCount: 0,
        dueCount: 0,
      }));
      for (const payment of payments) {
        if (payment.date < input.range.start) continue;
        const index = months.indexOf(budgetMonthOf(payment.date, input.rules));
        const column = columns[index];
        if (column && payment.type === "expense") column.paidCount++;
        if (column)
          column.real +=
            payment.type === "refund" ? -payment.amount : payment.amount;
      }
      // A budget month can contain more than one account month. Earlier
      // unpaid debits in this column are still due, even after a stop, but
      // they can no longer be changed by stopping or repricing the line.
      const earlier: NonNullable<typeof next>[] = [];
      for (let i = -1; i <= 12; i++) {
        const m = addMonths(month, i);
        if (stopped && m >= now) break;
        const date = dueDate(line, m, input);
        if (!date || date < input.range.start || isSettled(line, m, own))
          continue;
        const amount = plannedAmount(line, m, input);
        if (!amount) continue;
        const index = months.indexOf(budgetMonthOf(date, input.rules));
        const column = columns[index];
        if (!column) continue;
        if (m < now) {
          if (activeClose(input.closes, m)) continue;
          earlier.push({ month: m, date, amount });
        }
        column.unpaid += amount;
        column.dueCount++;
      }
      const final = !!next && !!end && end === next.month;
      const date = next ? dueWords(next.date, today) : "Aucun paiement prévu";
      const frequency =
        line.frequency === "yearly"
          ? "/an"
          : line.frequency.startsWith("every")
            ? ` / ${line.frequency.slice(-1)} mois`
            : line.frequency === "once"
              ? " une fois"
              : "";
      return {
        nextBudget: next ? budgetMonthOf(next.date, input.rules) : null,
        line,
        annual,
        perYear,
        frequency,
        columns,
        earlier,
        barCost: final && next ? next.amount : perYear,
        stopped,
        next,
        final,
        corrected: final ? null : corrected,
        previous,
        date: (final ? "dernier paiement, " : "") + date,
        icon: lineIcon(line, {
          icon:
            input.groups.find((g) => g.id === line.groupId)?.icon ??
            "autorenew",
        }),
        paid: payments.reduce(
          (a, t) => a + (t.type === "refund" ? -t.amount : t.amount),
          0,
        ),
        since: debits[0]?.date,
      };
    })
    .sort((a, b) =>
      (a.next?.date ?? "9999").localeCompare(b.next?.date ?? "9999"),
    );
  const active = rows.filter((r) => !r.stopped);
  const income = months.reduce(
    (sum, m) =>
      sum +
      planFor(m, input).reduce(
        (a, p) => a + (p.line.kind === "income" ? p.planned : 0),
        0,
      ),
    0,
  );
  return {
    today,
    month,
    months,
    income,
    end: input.range.end,
    rows: active,
    stopped: rows.filter((r) => r.stopped),
    bills: input.lines.filter(
      (l) =>
        l.kind === "bill" &&
        !l.subscription &&
        l.frequency !== "once" &&
        !l.archivedAt &&
        !l.instalmentCount &&
        !l.loanAccountId &&
        (!l.endMonth || l.endMonth >= month),
    ),
  };
}
export type Renewals = NonNullable<ReturnType<typeof renewals>>;
export type Renewal = Renewals["rows"][number];
export function trial(
  view: Renewals,
  ids: Id[],
  after: boolean,
  selected: number | null,
) {
  const tried = view.rows.filter((r) => !r.final && ids.includes(r.line.id));
  const stop = {
    kind: "stop" as const,
    after,
    items: tried.map((r) => ({ id: r.line.id, next: r.next })),
  };
  let due = 0;
  const columns = view.months.map((month, i) => {
    let count = 0,
      value = 0,
      yellow = 0;
    const names: string[] = [];
    for (const row of [...view.rows, ...view.stopped]) {
      const c = row.columns[i];
      if (!c) continue;
      const trying = tried.includes(row);
      const keep = after && row.nextBudget === month;
      const earlier = i === 0 ? row.earlier : [];
      const retained =
        earlier.reduce((a, d) => a + d.amount, 0) +
        (keep ? (row.next?.amount ?? 0) : 0);
      const avoided = trying ? c.unpaid - retained : 0;
      count +=
        c.paidCount + (trying ? earlier.length + Number(keep) : c.dueCount);
      if (i === 0) {
        due += c.unpaid - avoided;
        // An account's current debit can predate the first budget column.
        if (row.nextBudget && row.nextBudget < month && (!trying || after))
          due += row.next?.amount ?? 0;
      }
      value += c.real + c.unpaid - avoided;
      yellow += avoided;
      if (row.line.frequency === "yearly" && c.unpaid + c.real > avoided)
        names.push(row.line.name);
    }
    return { month, value, yellow, names, count };
  });
  const all = view.rows.reduce((a, r) => a + r.annual, 0);
  const saved = tried.reduce((a, r) => a + r.annual, 0);
  const annual = all - saved;
  const selectedColumn = selected === null ? null : columns[selected];
  const names = tried.map((r) => r.line.name).join(" et ");
  const label = selectedColumn
    ? `Prélevé en ${formatMonth(selectedColumn.month, "long")}`
    : tried.length
      ? "Par mois, sans " +
        (tried.length === 1 || (tried.length === 2 && names.length <= 24)
          ? names
          : `ces ${tried.length}`)
      : "Par mois en moyenne";
  const note = selectedColumn
    ? selectedColumn.yellow
      ? `${formatMoney(selectedColumn.yellow)} en moins`
      : selectedColumn.names.length
        ? `dont ${selectedColumn.names.join(", ")}, une fois par an`
        : selectedColumn.count
          ? `${selectedColumn.count} ${plural(selectedColumn.count, "paiement")}`
          : "Rien à payer"
    : tried.length
      ? `${formatMoney(saved)} en moins par an`
      : formatMoney(annual) +
        " par an" +
        (view.income > 0
          ? ", " +
            (Math.round((annual * 1000) / view.income) / 10)
              .toString()
              .replace(".", ",") +
            " % de tes revenus"
          : "");
  // Show the earliest unpaid date in the list. The tray and save command
  // still use the next debit that a stop can actually affect.
  const list = view.rows.map((row) => {
    const next = row.earlier[0];
    return next && !tried.includes(row) && !row.final
      ? { ...row, next, date: dueWords(next.date, view.today) }
      : row;
  });
  // A stopped subscription can still owe its last debit in this budget
  // month. List it without putting it back in the annual cost or stop tray.
  for (const row of view.stopped) {
    const next = row.earlier[0];
    if (!next) continue;
    list.push({
      ...row,
      next,
      nextBudget: view.month,
      final: true,
      barCost: next.amount,
      date: `dernier paiement, ${dueWords(next.date, view.today)}`,
    });
  }
  const soon = list
    .filter((r) => r.next && r.next.date <= view.end)
    .sort((a, b) => (a.next?.date ?? "").localeCompare(b.next?.date ?? ""));
  return {
    columns,
    label,
    selectedSaving: !!selectedColumn?.yellow,
    note,
    amount: selectedColumn?.value ?? Math.round(annual / 12),
    tried,
    stop,
    soon,
    later: list.filter((r) => !soon.includes(r)),
    due,
  };
}
export function matchingBills(view: Renewals, name: string) {
  const key = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
  return key(name)
    ? view.bills.filter((l) => key(l.name).includes(key(name)))
    : [];
}
