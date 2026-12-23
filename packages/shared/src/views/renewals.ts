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
      // A debit its month was given as its own amount (_Juste cette fois_, an
      // exception in Plan) says nothing about the price.
      const exception = (t: (typeof debits)[number]) =>
        input.overrides.some(
          (o) =>
            o.lineId === line.id &&
            o.month === countedMonthOf(t, input) &&
            o.amount === t.amount,
        );
      const previous =
        line.previousPrice ??
        debits.findLast(
          (t) => t.amount !== line.amount && t !== last && !exception(t),
        )?.amount;
      const corrected =
        last &&
        last.amount !== line.amount &&
        (!line.priceChangedOn || last.date > line.priceChangedOn) &&
        !exception(last)
          ? last
          : null;
      const correctedIn = corrected && countedMonthOf(corrected, input);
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
      const additional: NonNullable<typeof next>[] = [];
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
        } else if (index === 0 && next && m > next.month) {
          additional.push({ month: m, date, amount });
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
        additional,
        barCost: final && next ? next.amount : perYear,
        stopped,
        next,
        final,
        corrected: final ? null : corrected,
        // _Juste cette fois_: the month takes what was paid as its own
        // amount, and the price stays. A closed month's don't change.
        once:
          !final &&
          corrected &&
          correctedIn &&
          corrected.amount > line.amount &&
          !activeClose(input.closes, correctedIn)
            ? {
                lineId: line.id,
                month: correctedIn,
                amount: corrected.amount,
                was:
                  input.overrides.find(
                    (o) => o.lineId === line.id && o.month === correctedIn,
                  )?.amount ?? null,
              }
            : null,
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
export type RenewalPayment = Renewal & {
  key: string;
  readOnly: boolean;
  // The list can lead with an earlier debit. Only this occurrence can
  // be changed by stopping the subscription.
  stopNext: Renewal["next"];
};

function paymentRows(view: Renewals, tried: Renewal[]) {
  const list: RenewalPayment[] = [];
  for (const row of [...view.rows, ...view.stopped]) {
    const trying = tried.includes(row);
    // Ordinarily one line leads with the earliest unpaid date. A trial or
    // scheduled stop must also show the occurrence it actually affects.
    const showNext =
      !row.stopped &&
      (!row.earlier.length ||
        trying ||
        row.final ||
        (row.next && row.next.date <= view.end));
    function add(next: Renewal["next"], readOnly: boolean, final: boolean) {
      list.push({
        ...row,
        key: readOnly ? `${row.line.id}:${next?.month}` : row.line.id,
        readOnly,
        stopNext: row.next,
        next,
        nextBudget: next === row.next ? row.nextBudget : view.month,
        final,
        barCost: readOnly && next ? next.amount : row.barCost,
        date: next
          ? (final ? "dernier paiement, " : "") +
            dueWords(next.date, view.today)
          : row.date,
      });
    }
    if (showNext) add(row.next, false, row.final);
    row.earlier.forEach((debit, i) => {
      add(
        debit,
        row.stopped || !!showNext || i > 0,
        row.stopped && i === row.earlier.length - 1,
      );
    });
    // A long budget month may contain another upcoming debit. Both
    // stop choices remove all occurrences after the next one.
    if (!trying) {
      for (const debit of row.additional) add(debit, true, false);
    }
  }
  return list;
}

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
  const list = paymentRows(view, tried);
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
/** What _Juste cette fois_ writes, and the month's own amount before (null: none). */
export type PaidOnce = NonNullable<Renewal["once"]>;

/**
 * The plan's bills the name typed in _Nouvel abonnement_ already is, by the
 * lock's `known()` (prototypes/abonnements/app.js:33): more than 3 letters,
 * and the bill's name starts with them. Anything else is a new subscription.
 */
export function matchingBills(view: Renewals, name: string) {
  const key = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
  const typed = key(name);
  return typed.length > 3
    ? view.bills.filter((l) => key(l.name).startsWith(typed))
    : [];
}

/**
 * The row a link to subscription `id` opens (Accueil's renewal slip): the one
 * that can be changed, else its earliest payment; a stopped one's own.
 */
export function subscriptionRowKey(view: Renewals, id: Id): string | null {
  const list = paymentRows(view, []).filter((r) => r.line.id === id);
  const row = list.find((r) => !r.readOnly) ?? list[0];
  if (row) return row.key;
  return view.stopped.some((r) => r.line.id === id) ? id : null;
}
