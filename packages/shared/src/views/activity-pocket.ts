import { ledgerCalendar } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { countedMonthOf } from "../engine/account-months";
import { countedRows } from "../engine/first-month";
import { potCovered } from "../engine/pots";
import { type Cents, formatMoney } from "../format/money";
import { plural } from "../format/words";
import type { LocalState } from "../local/types";
import { lineIcon } from "../ui/group-icons";
import { lineHeaderBundle } from "./line-header";
import { pendingTransfersOf, transactionsOf } from "./rows";

const flowLabels = {
  income: "Revenus",
  bills: "Factures et prêts",
  transfers: "Virements",
};
type FlowKey = keyof typeof flowLabels;
export type ActivityFilter = FlowKey | "unplanned" | Id;
export type ActivitySegment = {
  key: ActivityFilter;
  name: string;
  amount: Cents;
  group: Group | null;
  /** The line's own icon, else its group's (lineIcon); _Hors plan_: `more_horiz` (FY-07). */
  icon: string;
  /** Fraction of positive spending. Net credits never create negative widths. */
  share: number;
};
export type ActivityFlow = { key: FlowKey; name: string; amount: Cents };
export type ActivityDuplicate = {
  key: string;
  first: Transaction;
  second: Transaction;
  firstDevice: string;
  secondDevice: string;
};
export type ActivityPocket = {
  rows: Transaction[];
  total: Cents;
  label: string;
  hint: string | null;
  segments: ActivitySegment[];
  bills: ActivitySegment[];
  flows: ActivityFlow[];
  duplicates: ActivityDuplicate[];
  closedAt: string | null;
};

type Options = {
  today: IsoDate;
  month: MonthKey;
  /** All matches, before paging or applying a pocket selection. */
  rows: readonly Transaction[];
  search?: boolean;
  filter?: ActivityFilter | null;
};

function duplicatesOf(
  state: LocalState,
  rows: Transaction[],
): ActivityDuplicate[] {
  // The clock names the last writer. Only infer the creator if nobody has
  // edited the entry. A zero clock is not evidence of a device write.
  const seen = new Map<string, { device: Id; row: Transaction }>();
  const pairs: ActivityDuplicate[] = [];
  for (const row of rows) {
    if (
      row.type !== "expense" ||
      row.source !== "manual" ||
      row.createdAt !== row.updatedAt
    )
      continue;
    const clock = state.record("transaction", row.id)?.hlc;
    if (!clock || clock.startsWith("0000000000000-0000-")) continue;
    const device = clock.slice(19) as Id;
    const key = [row.date, row.amount, row.lineId].join(":");
    const previous = seen.get(key);
    if (!previous) seen.set(key, { device, row });
    else if (previous.device !== device) {
      // Show the earlier entry first, even when the list is newest first.
      const current = { row, device };
      const [a, b] =
        previous.row.createdAt <= row.createdAt
          ? [previous, current]
          : [current, previous];
      pairs.push({
        key: [previous.row.id, row.id].sort().join(":"),
        first: a.row,
        second: b.row,
        firstDevice: state.get("device", a.device)?.label ?? "Appareil 1",
        secondDevice: state.get("device", b.device)?.label ?? "Appareil 2",
      });
      seen.delete(key);
    }
  }
  return pairs;
}

function counted(n: number, word: string): string {
  return `${n} ${plural(n, word)}`;
}

/** Share the ledger rules between the month picker, pocket and filtered totals. */
function ledgerAmounts(state: LocalState, rows: Transaction[]) {
  const calendar = ledgerCalendar(state);
  const counted = new Set(countedRows(rows, calendar));
  const pending = pendingTransfersOf(state);
  function entry(tx: Transaction) {
    const line = tx.lineId && state.get("line", tx.lineId);
    const expense = tx.type === "expense" || tx.type === "refund";
    const flow: FlowKey | null =
      tx.type === "income"
        ? "income"
        : tx.type === "transfer"
          ? "transfers"
          : expense && line?.kind === "bill"
            ? "bills"
            : null;
    const included = counted.has(tx);
    const net =
      !expense || !included
        ? 0
        : tx.type === "refund"
          ? -tx.amount
          : tx.amount - (tx.paidFromPotId ? potCovered(tx, pending) : 0);
    return { key: line?.id ?? null, flow, expense, counted: included, net };
  }
  return { calendar, entry };
}

export function activityMonthTotals(state: LocalState): Map<MonthKey, Cents> {
  const totals = new Map<MonthKey, Cents>();
  const rows = transactionsOf(state);
  const { calendar, entry } = ledgerAmounts(state, rows);
  if (!calendar.rules.length) return totals;
  for (const tx of rows) {
    if (tx.deletedAt !== null) continue;
    const month = countedMonthOf(tx, calendar);
    const { flow, net } = entry(tx);
    totals.set(month, (totals.get(month) ?? 0) + (flow ? 0 : net));
  }
  return totals;
}

export function activityPocket(
  state: LocalState,
  { today, month, rows: input, filter, search }: Options,
): ActivityPocket {
  const { entry } = ledgerAmounts(state, [...input]);
  const rows: Transaction[] = [];
  const daily = new Map<Id | null, Cents>();
  const fixed = new Map<Id | null, Cents>();
  const flows = new Map<FlowKey, Cents>();
  let spending = 0,
    count = 0,
    other = 0,
    everyday = 0;
  for (const tx of input) {
    if (tx.deletedAt !== null) continue;
    const { key, flow, expense, counted, net } = entry(tx);
    if (net) {
      const byLine = flow === "bills" ? fixed : daily;
      byLine.set(key, (byLine.get(key) ?? 0) + net);
      if (!flow) everyday += net;
    }
    if (flow && counted)
      flows.set(
        flow,
        (flows.get(flow) ?? 0) + (flow === "bills" ? net : tx.amount),
      );
    if (
      filter &&
      filter !== flow &&
      filter !== key &&
      !(filter === "unplanned" && expense && !key)
    )
      continue;
    rows.push(tx);
    if (net) {
      spending += net;
      count++;
    }
    other += tx.type === "refund" ? -tx.amount : tx.amount;
  }

  const breakdown = (map: Map<Id | null, Cents>): ActivitySegment[] => {
    const positive = [...map.values()].reduce(
      (sum, v) => sum + Math.max(0, v),
      0,
    );
    return [...map]
      .filter(([, v]) => v !== 0)
      .map(([id, amount]): ActivitySegment => {
        const line = id && state.get("line", id);
        const group = line ? state.get("group", line.groupId) : null;
        return {
          key: id ?? "unplanned",
          name: line?.name ?? "Hors plan",
          amount,
          group,
          icon: line && group ? lineIcon(line, group) : "more_horiz",
          share: positive ? Math.max(0, amount) / positive : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  };

  let total = everyday;
  let label = "Dépensé au fil du mois";
  let hint: string | null = null;
  const operations = counted(rows.length, "opération");
  if (filter === "income" || filter === "bills" || filter === "transfers") {
    const flow = filter as FlowKey;
    label = flowLabels[flow];
    total = flows.get(flow) ?? 0;
    hint = operations;
  } else if (filter) {
    const line = filter === "unplanned" ? null : state.get("line", filter);
    label = line?.name ?? "Hors plan";
    total =
      line?.kind === "income" || line?.kind === "savings" ? other : spending;
    if (search) hint = operations;
    else if (line?.kind === "spending") {
      const header = lineHeaderBundle(state, { today, month, lineId: line.id });
      if (header) {
        const left = header.planned - total;
        const past = header.kind === "pastOpen" || header.kind === "closed";
        hint =
          left < 0
            ? `${formatMoney(-left)} de trop`
            : `${past ? "il restait" : "il reste"} ${formatMoney(left)}`;
      }
    }
  } else if (search) {
    // When the search includes everyday purchases or bills, report net
    // spending. Income-only and transfer-only queries still have a total.
    total = count ? spending : other;
    label =
      count && count < rows.length
        ? `${operations}, dont ${counted(count, "dépense")}`
        : operations;
  }
  return {
    rows,
    total,
    label,
    hint,
    segments: breakdown(daily),
    bills: breakdown(fixed),
    flows: (Object.keys(flowLabels) as FlowKey[]).flatMap((key) =>
      flows.has(key)
        ? [{ key, name: flowLabels[key], amount: flows.get(key) ?? 0 }]
        : [],
    ),
    duplicates: search || filter ? [] : duplicatesOf(state, rows),
    closedAt: search
      ? null
      : (state.all("monthClose").find((c) => c.month === month && !c.reopenedAt)
          ?.closedAt ?? null),
  };
}
