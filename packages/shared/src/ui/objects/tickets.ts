// What is still to come this month, as tickets torn off on their day
// (docs/design/components/pocket-objects.md § Ticket).
import type { DueItem } from "../../api/months";
import type { Account } from "../../domain/accounts";
import type { Group, GroupColor } from "../../domain/groups";
import type { Line } from "../../domain/lines";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  parseIsoDate,
} from "../../domain/primitives";
import { monthName } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import { type HomeSlip, waitsToday } from "./slips";
import { dayNumber, dayWords, lineLook, sameMonth, weekDay } from "./words";

export type TicketChoice = {
  kind: "validate" | "edit" | "skip";
  label: string;
};

/** What a payment's sheet offers: `ticketChoices`. */
export type TicketAction = TicketChoice | { kind: "thisMonth"; label: string };

export type TicketView = {
  id: string;
  lineId: Id;
  month: MonthKey;
  name: string;
  icon: string;
  color: GroupColor;
  /** In pencil: _13,49 €_, _+2 400 €_. */
  amount: string;
  status: "automatique" | "à valider";
  statusIcon: "bolt" | "schedule";
  spoken: string;
  /** What it opens, with `amount` and `status`. */
  sheet: {
    title: string;
    /** _mardi 15 décembre_. */
    day: string;
    /** Null: no account to pay from yet. */
    account: string | null;
    choices: TicketChoice[];
  };
};

/** One day's tickets, joined: the date shows on the first. */
export type TicketDay = {
  day: IsoDate;
  /** _15_, _1er_. */
  number: string;
  /** _mar._ */
  weekday: string;
  /** _janv._, in another calendar month than today's. */
  month: string | null;
  tickets: TicketView[];
};

export type TicketsView = {
  days: TicketDay[];
  count: number;
  /** _Tout afficher (12)_, where the tickets wrap past two rows. */
  all: string;
  /** _Plus rien à venir avant le 4 janvier_, above the last ticket alone. */
  nothing: string | null;
};

export type TicketsInput = {
  /** The month's items (`MonthSummary.due`). */
  due: readonly DueItem[];
  today: IsoDate;
  monthEnd: IsoDate;
  lines: readonly Line[];
  groups: readonly Group[];
  accounts: readonly Pick<Account, "id" | "name">[];
  defaultAccountId: Id | null;
  /** A savings line's ticket shows its pot's icon (FY-04). */
  pots?: readonly { id: Id; icon: string }[];
};

/**
 * Everything not settled yet that isn't a slip (`waitsToday`), by day, then
 * in the order given: the plan's.
 */
export function ticketsView(input: TicketsInput): TicketsView {
  const { today } = input;
  const coming = input.due
    .filter(
      (d) => (d.status === "due" || d.status === "upcoming") && !waitsToday(d),
    )
    .flatMap((item) => {
      const line = input.lines.find((l) => l.id === item.lineId);
      return line ? [{ item, line }] : [];
    });
  const days = new Map<IsoDate, TicketView[]>();
  for (const { item, line } of coming) {
    const ticket = ticketOf(item, line, input);
    const same = days.get(item.dueDate);
    if (same) same.push(ticket);
    else days.set(item.dueDate, [ticket]);
  }
  return {
    days: [...days]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([day, tickets]) => ({
        day,
        number: dayNumber(day),
        weekday: `${weekDay(day).slice(0, 3)}.`,
        month: sameMonth(day, today)
          ? null
          : monthName(parseIsoDate(day)[1], "short"),
        tickets,
      })),
    count: coming.length,
    all: `Tout afficher (${coming.length})`,
    nothing:
      coming.length === 0
        ? `Plus rien à venir avant le ${dayWords(input.monthEnd)}`
        : null,
  };
}

function ticketOf(item: DueItem, line: Line, input: TicketsInput): TicketView {
  const { dueDate, planned, month, automatic } = item;
  const sign = item.kind === "income" ? "ledger" : "negativeOnly";
  const status = automatic ? "automatique" : "à valider";
  const payer = line.defaultAccountId ?? input.defaultAccountId;
  const day = sameMonth(dueDate, input.today)
    ? dayNumber(dueDate)
    : dayWords(dueDate);
  return {
    id: `${line.id}:${month}`,
    lineId: line.id,
    month,
    name: line.name,
    ...lineLook(input.groups, line, input.pots),
    amount: formatMoney(planned, { sign }),
    status,
    statusIcon: automatic ? "bolt" : "schedule",
    spoken: `${line.name}, ${spokenMoney(planned, { sign })}, ${weekDay(dueDate)} ${day}, ${status}`,
    sheet: {
      title: line.name,
      day: `${weekDay(dueDate)} ${dayWords(dueDate)}`,
      account: input.accounts.find((a) => a.id === payer)?.name ?? null,
      choices: [
        ...(automatic ? [] : [{ kind: "validate" as const, label: "Valider" }]),
        { kind: "edit", label: "Modifier" },
        { kind: "skip", label: "Pas ce mois-ci" },
      ],
    },
  };
}

/**
 * What a payment's sheet offers, in order. An automatic one has no _Valider_
 * to type another amount in: _Changer pour ce mois seulement_ comes first,
 * before _Modifier_, whose change is for every month. Kept out of
 * `sheet.choices`: Android takes a choice it doesn't know for _Pas ce
 * mois-ci_.
 */
export function ticketChoices(ticket: TicketView): TicketAction[] {
  const { choices } = ticket.sheet;
  return choices.some((c) => c.kind === "validate")
    ? choices
    : [
        { kind: "thisMonth", label: "Changer pour ce mois seulement" },
        ...choices,
      ];
}

/**
 * What a row of an account's sheet opens: the ticket or the slip of the same
 * payment, by its id (`accountPath`'s: `line:month`, with `:in` or `:pot` on
 * the other side of a transfer, or a transfer to make's own). Null: today,
 * the end, or what has no day.
 */
export function accountRowOpens(
  rowId: string,
  tickets: TicketsView | null,
  slips: readonly Pick<HomeSlip, "id">[],
): { kind: "ticket" | "slip"; id: string } | null {
  const payment = rowId.replace(/:(in|pot)$/, "");
  if (tickets?.days.some((d) => d.tickets.some((t) => t.id === payment)))
    return { kind: "ticket", id: payment };
  const slip = slips.find(
    (s) => s.id === `due:${payment}` || s.id === `transfer:${payment}`,
  );
  return slip ? { kind: "slip", id: slip.id } : null;
}
