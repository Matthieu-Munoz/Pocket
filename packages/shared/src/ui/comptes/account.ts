import type { Account } from "../../domain/accounts";
import {
  addDays,
  type Id,
  type IsoDate,
  isoWeekday,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../../domain/primitives";
import type { Transaction } from "../../domain/transactions";
import {
  type AccountForecast,
  type Reading,
  upcomingItems,
} from "../../engine/comptes-path";
import {
  capitalize,
  formatDayMonth,
  monthName,
  weekDayName,
} from "../../format/dates";
import { formatMoney, NBSP, spokenMoney } from "../../format/money";
import type { AccountsBundle } from "../../views/accounts";
import { newestFirst } from "../../views/rows";
import { type HistorySubject, transferHistoryText } from "../history";
import { dayWords } from "../home";
import { rowName } from "../row-name";
import { withDe } from "../schedule";

function short(day: IsoDate, today: IsoDate) {
  if (day === today) return "aujourd’hui";
  if (day === addDays(today, -1)) return "hier";
  return formatDayMonth(day);
}

export function checkedDate(day: IsoDate | null, today: IsoDate) {
  if (!day) return null;
  const text = short(day, today);
  if (text === "aujourd’hui" || text === "hier") return `vérifié ${text}`;
  const [year] = parseIsoDate(day);
  return `vérifié le ${text}${year === parseIsoDate(today)[0] ? "" : ` ${year}`}`;
}

export function dayReading(point: Reading, today: IsoDate) {
  const { day, items, balance, real } = point;
  const plannedToday = !real && day === today;
  const title = plannedToday
    ? `Prévu au ${formatDayMonth(day)}`
    : day === today
      ? "Aujourd’hui"
      : day === addDays(today, -1)
        ? "Hier"
        : day === addDays(today, 1)
          ? "Demain"
          : `${capitalize(weekDayName(isoWeekday(day)))} ${dayWords(day)}`;
  const rest = items.length - 2;
  const detail = items.length
    ? items
        .slice(0, 2)
        .map((i) => `${i.label} ${formatMoney(i.amount, { sign: "ledger" })}`)
        .join(", ") + (rest > 0 ? ` et ${rest} de plus` : "")
    : real
      ? "Aucun mouvement"
      : "Dépenses du plan";
  const spokenItems = items.map(
    (i) => `${i.label}, ${spokenMoney(i.amount, { sign: "ledger" })}`,
  );
  if (!real && !items.length) spokenItems.push(detail);
  const spoken = [
    title +
      ", " +
      (!real && !plannedToday ? "prévu " : "") +
      spokenMoney(balance),
    ...spokenItems,
  ].join(". ");
  return {
    title,
    amount: formatMoney(balance, { centsMode: "always" }),
    planned: !real,
    detail,
    spoken,
  };
}

/** What a planned row opens: its line's editor on the month it falls in, or
 * the transfer to make. Null for the money that has no line of its own. */
export type UpcomingTarget =
  | { kind: "line"; id: Id; month: MonthKey }
  | { kind: "pending"; id: Id };

/** `accountPath` names a planned item _line:month_, with its side after it. */
function upcomingTarget(item: {
  id: string;
  transfer?: true;
}): UpcomingTarget | null {
  if (item.transfer) return { kind: "pending", id: item.id as Id };
  const [id, month] = item.id.split(":");
  return id && month
    ? { kind: "line", id: id as Id, month: month as MonthKey }
    : null;
}

export function upcomingView(path: AccountForecast, today: IsoDate) {
  const end = path.points.at(-1);
  const items = upcomingItems(path);
  if (!end || (!items.length && path.undated === 0)) return null;
  const rows: {
    id: string;
    day: IsoDate | null;
    label: string;
    amount: number;
    transfer?: true;
  }[] = items;
  if (path.undated !== 0)
    rows.push({
      id: "undated",
      day: null,
      label: "Dépenses du plan",
      amount: path.undated,
    });
  return {
    heading: `D’ici au ${dayWords(end.day)}`,
    end: end.balance,
    endLabel: formatMoney(end.balance, { centsMode: "always" }),
    rows: rows.map((row, i) => ({
      ...row,
      opens: upcomingTarget(row),
      dayLabel:
        row.day && row.day !== rows[i - 1]?.day ? short(row.day, today) : null,
      amountLabel: formatMoney(row.amount, { sign: "ledger" }),
      spoken: [
        row.day && short(row.day, today),
        row.label,
        spokenMoney(row.amount, { sign: "ledger", planned: true }),
      ]
        .filter(Boolean)
        .join(", "),
    })),
  };
}

export function movementName(
  tx: Transaction,
  subject: HistorySubject,
  b: AccountsBundle,
) {
  if (tx.type === "transfer") {
    const month = b.leftovers[tx.id];
    const leftover = month
      ? `reste ${withDe(monthName(parseMonthKey(month)[1], "long"))}`
      : null;
    const into =
      subject.kind === "pot"
        ? tx.toPotId === subject.id
        : tx.toAccountId === subject.id && tx.accountId !== subject.id;
    const side = into ? tx.toPotId : tx.potId;
    const ownPot =
      subject.kind === "account" && b.pots.find((p) => p.id === side);
    if (ownPot && tx.accountId !== tx.toAccountId)
      return leftover ? `${capitalize(leftover)}, ${ownPot.name}` : ownPot.name;
    if (subject.kind === "pot" && leftover) return capitalize(leftover);
    const otherPot = into ? tx.potId : tx.toPotId;
    const otherAccount = into ? tx.accountId : tx.toAccountId;
    const other =
      b.pots.find((p) => p.id === otherPot)?.name ??
      b.accounts.find((a) => a.id === otherAccount)?.name;
    if (!other) return transferHistoryText(tx, subject, b, b.leftovers).primary;
    return `${into ? "Depuis" : "Vers"} ${other}${leftover ? `, ${leftover}` : ""}`;
  }
  if (tx.type === "adjustment") return "Ajustement de solde";
  // As Activité's rows: an older purchase has its words in the description.
  const name = tx.name?.trim() ? tx.name : tx.description;
  return rowName(
    { ...tx, name },
    b.lines.find((l) => l.id === tx.lineId)?.name ?? null,
  ).primary;
}

export function datedHistory(
  subject: HistorySubject,
  transactions: readonly Transaction[],
  b: AccountsBundle,
) {
  const pot = subject.kind === "pot";
  const rows = transactions
    .filter(
      (t) =>
        t.deletedAt === null &&
        (pot
          ? t.potId === subject.id || t.toPotId === subject.id
          : t.accountId === subject.id || t.toAccountId === subject.id),
    )
    .sort(newestFirst);
  return {
    more: rows.length > 10,
    rows: rows.slice(0, 10).map((tx, index) => {
      const from = (pot ? tx.potId : tx.accountId) === subject.id;
      const to = (pot ? tx.toPotId : tx.toAccountId) === subject.id;
      const internal = tx.type === "transfer" && from && to;
      const outgoing = tx.type === "expense" || (tx.type === "transfer" && !to);
      const amount = outgoing ? -tx.amount : tx.amount;
      const sign = internal ? "none" : "ledger";
      const label = movementName(tx, subject, b);
      const day = short(tx.date, b.today);
      return {
        id: tx.id,
        day: tx.date,
        dayLabel: rows[index - 1]?.date === tx.date ? null : day,
        label,
        amount,
        amountLabel: formatMoney(amount, { sign }),
        spoken: [day, label, spokenMoney(amount, { sign })].join(", "),
        beforePocket: tx.beforePocket,
      };
    }),
  };
}

/** Pass the actual row and card IDs selected by Home after the change. */
export function visibilityChange(
  a: Account,
  main: Id | null,
  visibleIds: readonly Id[],
) {
  if (a.id === main || a.kind === "loan" || a.archivedAt !== null) return null;
  return {
    command: {
      type: "account.star" as const,
      id: a.id,
      body: { starred: !a.starred },
    },
    message: a.starred
      ? "Retiré de l’accueil"
      : visibleIds.includes(a.id)
        ? "Ajouté à l’accueil"
        : `L’accueil est plein${NBSP}: retire un compte d’abord`,
  };
}
