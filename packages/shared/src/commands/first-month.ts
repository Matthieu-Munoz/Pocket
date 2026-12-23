// The first month starts from today's balances (owner round 4, design §1.3,
// §1.5; Task E2): `month.begin`, at the end of setup and for a restart, its
// undo, and what the step shows before it.
//
// - The opening is the sum of the balances given, less what already counts
//   for the next month: the rows logged for it before a restart (_Déjà compté
//   en janvier_) and the income ticked as received early. Stored once, with
//   the lines left unticked, whose payment they
//   already hold (`passed`).
// - Which earlier rows the opening doesn't hold (`later`) is stored too: a row may
//   change month afterwards, by hand or with its account's month start.
// - At the end of setup the balances are the accounts' starting ones. At a
//   restart each is corrected by one adjustment under a natural-key id, written
//   as deleted when there is nothing to correct, so two restarts on two
//   devices merge into the later one's. So is each line's amount for this
//   month, changed or not.
// - The step's figure is this very command run in memory (`beginResult`), so it
//   is Home's next one.
import { ERROR_MESSAGES, monthClosedMessage } from "../api/errors";
import type { MonthBegin } from "../api/setup";
import type { Account, AccountKind } from "../domain/accounts";
import type { LineKind } from "../domain/lines";
import type { FirstMonth, FirstMonthStart } from "../domain/months";
import {
  addDays,
  type Cents,
  type Id,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import { countedMonthOf } from "../engine/account-months";
import { accountBalance } from "../engine/balances";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  daysLeft,
} from "../engine/calendar";
import {
  dueItems,
  inputOfMonth,
  leftToSpend,
  monthParts,
} from "../engine/month";
import { potCovered } from "../engine/pots";
import type { DueItem, MonthInput } from "../engine/types";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { IsoDateTime, LocalState } from "../local/types";
import { ensureSettings, settingsOf } from "../views/support";
import {
  byListOrder,
  firstMonthRecord,
  isMonthClosedIn,
  ledgerMonthInput,
  ledgerRules,
  ledgerTransactions,
  transactionRowOf,
} from "./late-changes";
import { overrideOf, overrideRow } from "./overrides";
import { settingsWrite } from "./settings";
import {
  LedgerWrites,
  ledgerOutcome,
  ledgerRequireRules,
  ledgerWithWrites,
  ledgerRefuse as refuse,
  rowWrite,
  setTransactionDeletedIn,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

/** The accounts whose money can be spent: the opening's. */
export const OPENING_KINDS: readonly AccountKind[] = [
  "current",
  "cash",
  "mealVoucher",
];

/** Days at the end of the month when an income of the next one may be in already. */
const EARLY_DAYS = 5;

const START_ID = idFor("firstMonth", []);
const correctionId = (accountId: Id) =>
  idFor("transaction", ["firstMonth", "balance", accountId]);
const earlyId = (lineId: Id) =>
  idFor("transaction", ["firstMonth", "early", lineId]);

/** The step's data: what `month.begin` is filled from. */
export type BeginStep = {
  /** The accounts of the opening, with today's balances, in list order. */
  accounts: { id: Id; name: string; balance: Cents }[];
  /** The first month's dated lines due from today on, by due date: what its figure counts. */
  lines: {
    lineId: Id;
    name: string;
    kind: LineKind;
    dueDate: IsoDate;
    amount: Cents;
    /** Due after today. */
    ticked: boolean;
    dueToday: boolean;
  }[];
  /** Income due in the next month's first days, in this month's last ones. */
  early: { lineId: Id; name: string; dueDate: IsoDate; amount: Cents }[];
  nextMonth: MonthKey;
  /** What the balances hold that already counts for a later month, signed. */
  alreadyCounted: Cents;
};

/** The accounts that make the opening: in use, of the kinds that count, in list order. */
function openingAccounts(state: LocalState): Account[] {
  return state
    .all("account")
    .filter((a) => a.archivedAt === null && OPENING_KINDS.includes(a.kind))
    .sort(byListOrder);
}

/**
 * What the opening accounts hold that one of `rows`' months counts: each live
 * row's part there, as that month's _Reste à dépenser_ reads it (an expense
 * less what its pot pays, a transfer only on a line, an adjustment nothing).
 * A before-Pocket row too: the balances hold its money since setup.
 */
function partsOf(
  state: LocalState,
  input: MonthInput,
  rows: MonthInput["transactions"],
): Cents {
  const accounts = new Set<Id>(openingAccounts(state).map((a) => a.id));
  let sum = 0;
  for (const tx of rows) {
    if (tx.deletedAt !== null || !accounts.has(tx.accountId)) continue;
    if (tx.type === "expense") {
      sum -= tx.amount - potCovered(tx, input.pendingTransfers);
    } else if (tx.type === "transfer") {
      if (tx.lineId !== null) sum -= tx.amount;
    } else if (tx.type !== "adjustment") sum += tx.amount;
  }
  return sum;
}

type Step = BeginStep & {
  month: MonthKey;
  /** The dated lines of the first month. */
  planned: Id[];
  /** `FirstMonthStart`'s. */
  later: Id[];
  held: Id[];
};

/** Reads the state as it is before the start: every line planned, every row counted. */
function stepOf(state: LocalState, today: IsoDate): Step {
  const rules = ledgerRules(state);
  const month = budgetMonthOf(today, rules);
  const nextMonth = addMonths(month, 1);
  const empty = {
    lines: [],
    early: [],
    alreadyCounted: 0,
    planned: [],
    later: [],
    held: [],
  };
  const transactions = ledgerTransactions(state);
  const accounts = openingAccounts(state).map((a) => ({
    id: a.id,
    name: a.name,
    balance: accountBalance(a, transactions),
  }));
  if (rules.length === 0) return { accounts, month, nextMonth, ...empty };

  const input = ledgerMonthInput(state, month);
  const names = new Map(input.lines.map((l) => [l.id, l]));
  const lines: BeginStep["lines"] = [];
  // The month being started, and no other: what is listed is what the figure
  // counts. An account already in its next month plans its lines there, and
  // one later than the budget may have one due after the budget's last day.
  const items = dueItems(input, today);
  for (const item of items) {
    // Paid by a row of its own, which settles it as long as it stays
    // (`withPaid`): not one of `passed`.
    if (item.status === "settled") continue;
    if (item.planned <= 0 || item.dueDate < today) continue;
    lines.push({
      lineId: item.lineId,
      name: names.get(item.lineId)?.name ?? "",
      kind: item.kind,
      dueDate: item.dueDate,
      amount: item.planned,
      ticked: item.dueDate > today,
      dueToday: item.dueDate === today,
    });
  }
  // Stable: plan order within a day.
  lines.sort((a, b) =>
    a.dueDate === b.dueDate ? 0 : a.dueDate < b.dueDate ? -1 : 1,
  );

  const next = budgetMonthRange(nextMonth, rules).start;
  const early =
    daysLeft(input.range, today) > EARLY_DAYS
      ? []
      : dueItems(inputOfMonth(input, nextMonth), today)
          .filter(
            (d) =>
              d.kind === "income" &&
              d.status !== "settled" &&
              isToCome(d, next, addDays(next, EARLY_DAYS - 1)),
          )
          .map((d) => ({
            lineId: d.lineId,
            name: names.get(d.lineId)?.name ?? "",
            dueDate: d.dueDate,
            amount: d.planned,
          }));
  const live = input.transactions.filter((tx) => tx.deletedAt === null);
  const later = live.filter((tx) => countedMonthOf(tx, input) > month);
  // A deleted row isn't in the balances: restored, it counts where it is.
  // Unless it never moved them (before-Pocket, or dated before its account's
  // first day): they hold its money whatever becomes of it.
  const startOf = new Map(input.accounts.map((a) => [a.id, a.startingDate]));
  const gone = input.transactions.filter(
    (tx) =>
      tx.deletedAt !== null &&
      !tx.beforePocket &&
      tx.date >= (startOf.get(tx.accountId) ?? tx.date),
  );
  const left = new Set<Id>([...later, ...gone].map((tx) => tx.id));
  return {
    accounts,
    lines,
    early,
    month,
    nextMonth,
    planned: items.map(({ lineId }) => lineId),
    later: [...left].sort(),
    held: input.transactions
      .filter((tx) => tx.source === "automatic" && !left.has(tx.id))
      .map((tx) => tx.id)
      .sort(),
    alreadyCounted: partsOf(state, input, later),
  };
}

const laterOf = (a: IsoDate, b: IsoDate): IsoDate => (b > a ? b : a);

const isToCome = (item: DueItem, from: IsoDate, to: IsoDate) =>
  item.planned > 0 && item.dueDate >= from && item.dueDate <= to;

/** The step's data, on the state as it is (a first month with no start yet). */
export function beginPreview(
  state: LocalState,
  today: IsoDate,
  _now: IsoDateTime,
): BeginStep {
  const { accounts, lines, early, nextMonth, alreadyCounted } = stepOf(
    state,
    today,
  );
  return { accounts, lines, early, nextMonth, alreadyCounted };
}

export type BeginResult = {
  /** _Reste à dépenser_, signed. */
  left: Cents;
  /** What the spending lines still plan: taken off. */
  planned: Cents;
  /**
   * Per pot, what it can cover of the ticked bills it pays: given back, since
   * each bill's own row shows its full amount.
   */
  pots: { id: Id; name: string; amount: Cents }[];
};

/**
 * _Reste à dépenser_ once this draft is confirmed: the command run in memory,
 * then Home's own formula, with the rows that make the step add up to it
 * (setup.md § Step 6). `ticked`: each kept line's amount. Refused (restarted
 * on another device meanwhile), it is the figure Home shows now.
 */
export function beginResult(
  state: LocalState,
  body: MonthBegin,
  ctx: CommandContext,
  ticked: ReadonlyMap<Id, Cents> = new Map(),
): BeginResult {
  const out = ledgerOutcome(() => begin(state, body, ctx));
  const after =
    "error" in out ? state : ledgerWithWrites(state, out.writes, ctx);
  const rules = ledgerRules(after);
  if (rules.length === 0) return { left: 0, planned: 0, pots: [] };
  const input = ledgerMonthInput(after, budgetMonthOf(ctx.today, rules));
  let planned = 0;
  const covered = new Map<Id, Cents>();
  for (const { line, counted, remaining } of monthParts(input).lines) {
    planned += remaining;
    const amount = ticked.get(line.id);
    const potId = line.kind === "bill" ? line.paidFromPotId : null;
    if (potId === null || amount === undefined || amount === counted) continue;
    covered.set(potId, (covered.get(potId) ?? 0) + amount - counted);
  }
  return {
    left: leftToSpend(input, ctx.today).forecast,
    planned,
    pots: [...covered].map(([id, amount]) => ({
      id,
      name: input.pots.find((p) => p.id === id)?.name ?? "",
      amount,
    })),
  };
}

/**
 * Whether the month can start again from today's balances: setup done (before
 * the start existed, or on an older app), today in the budget's first month,
 * never closed, and no start yet.
 */
export function canRestart(state: LocalState, today: IsoDate): boolean {
  if (settingsOf(state)?.setupDoneAt == null) return false;
  if (firstMonthRecord(state)) return false;
  const rules = ledgerRules(state);
  const month = rules[0]?.fromMonth;
  return (
    month !== undefined &&
    budgetMonthOf(today, rules) === month &&
    !state.all("monthClose").some((c) => c.month === month)
  );
}

/** A row the start writes itself: typed at its very moment. */
function startRow(
  fields: Pick<
    DataOf<"transaction">,
    "id" | "type" | "amount" | "date" | "countsFor" | "accountId"
  > &
    Partial<DataOf<"transaction">>,
  ctx: CommandContext,
): DataOf<"transaction"> {
  return {
    createdAt: ctx.now,
    updatedAt: ctx.now,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...fields,
  };
}

/** The balances given, one per opening account: an unknown account is a 404, a loan, a repeat or one left out a 400. */
function checkedBalances(
  state: LocalState,
  given: MonthBegin["balances"],
): Map<Id, Cents> {
  const accounts = new Set<Id>(openingAccounts(state).map((a) => a.id));
  const balances = new Map<Id, Cents>();
  for (const { accountId, balance } of given) {
    if (state.get("account", accountId) === null) throw refuse.notFound();
    if (!accounts.has(accountId) || balances.has(accountId)) {
      throw refuse.invalid();
    }
    balances.set(accountId, balance);
  }
  if (balances.size !== accounts.size) throw refuse.invalid();
  return balances;
}

function begin(state: LocalState, body: MonthBegin, ctx: CommandContext) {
  ledgerRequireRules(state);
  const { settings } = ensureSettings(state, ctx);
  const restart = settings.setupDoneAt !== null;
  if (restart && !canRestart(state, ctx.today)) {
    throw refuse.conflict(ERROR_MESSAGES.invalid);
  }
  const step = stepOf(state, ctx.today);
  const { month } = step;
  const balances = checkedBalances(state, body.balances);
  const writes = new LedgerWrites();
  const made: FirstMonth["made"] = { transactionIds: [], overrides: [] };

  if (restart) writes.put(...corrections(state, balances, month, made, ctx));
  else {
    writes.put(
      ...startingBalances(state, balances, ctx),
      ...firstRule(state, month, ctx),
      settingsWrite({
        ...settings,
        setupStep: null,
        setupDoneAt: ctx.now,
        updatedAt: ctx.now,
      }),
    );
  }

  // Amounts of this month only, for the lines still to come.
  const kept = new Set<Id>(body.kept);
  const listed = new Map(step.lines.map((l) => [l.lineId, l]));
  for (const { lineId, amount } of body.amounts) {
    const line = state.get("line", lineId);
    if (!line) throw refuse.notFound();
    const item = listed.get(lineId);
    if (!item || !kept.has(lineId) || amount === item.amount) continue;
    made.overrides.push({
      lineId,
      previous: overrideOf(state, lineId, month)?.amount ?? null,
    });
    const row = overrideRow(state, { lineId, month, amount }, ctx.now);
    writes.put({ kind: "lineOverride", id: row.id, data: row });
  }
  if (restart) writes.put(...sameAmounts(state, step, made, ctx));

  const early = earlyIncome(state, step, body.early, balances, restart, ctx);
  writes.put(...early.writes);
  made.transactionIds.push(...early.ids);

  let opening = -step.alreadyCounted;
  for (const balance of balances.values()) opening += balance;
  for (const { amount } of body.early) opening -= amount;

  const start: FirstMonthStart = {
    at: ctx.now,
    day: ctx.today,
    opening,
    passed: step.lines
      .map((l) => l.lineId)
      .filter((id) => !kept.has(id))
      .sort(),
    later: step.later,
    held: step.held,
  };
  writes.put({
    kind: "firstMonth",
    id: START_ID,
    data: {
      id: START_ID,
      createdAt: ctx.now,
      updatedAt: ctx.now,
      ...start,
      month,
      made,
    },
  });
  return { writes: writes.list(), result: { start }, notes: [] };
}

/** At the end of setup: the balances given are the accounts' starting ones, from today on. */
function startingBalances(
  state: LocalState,
  balances: ReadonlyMap<Id, Cents>,
  ctx: CommandContext,
): RecordWrite[] {
  const transactions = ledgerTransactions(state);
  return openingAccounts(state).flatMap((account): RecordWrite[] => {
    const from = { ...account, startingBalance: 0, startingDate: ctx.today };
    // A row of today already there (an automatic entry logged during setup)
    // is in the balance given.
    const startingBalance =
      (balances.get(account.id) ?? 0) - accountBalance(from, transactions);
    if (
      account.startingBalance === startingBalance &&
      account.startingDate === ctx.today
    ) {
      return [];
    }
    const data = { ...from, startingBalance, updatedAt: ctx.now };
    return [{ kind: "account", id: account.id, data }];
  });
}

/**
 * Setup begun in one budget month and finished in a later one: the first month
 * is the one it ends in, or an empty one would wait to be closed.
 */
function firstRule(
  state: LocalState,
  month: MonthKey,
  ctx: CommandContext,
): RecordWrite[] {
  const rows = [...state.all("monthStartRule")].sort((a, b) =>
    a.fromMonth < b.fromMonth ? -1 : 1,
  );
  const [first] = rows;
  if (!first || first.fromMonth >= month) return [];
  const before = rows.filter((r) => r.fromMonth < month);
  const id = idFor("monthStartRule", [month]);
  return [
    ...before.map(
      (r): RecordWrite => ({ kind: "monthStartRule", id: r.id, data: null }),
    ),
    ...(rows.some((r) => r.fromMonth === month)
      ? []
      : [
          {
            kind: "monthStartRule" as const,
            id,
            data: {
              id,
              createdAt: ctx.now,
              updatedAt: ctx.now,
              fromMonth: month,
              startDay: before.at(-1)?.startDay ?? first.startDay,
            },
          },
        ]),
  ];
}

/** At a restart: one adjustment per opening account, deleted when its balance is right. */
function corrections(
  state: LocalState,
  balances: ReadonlyMap<Id, Cents>,
  month: MonthKey,
  made: FirstMonth["made"],
  ctx: CommandContext,
): RecordWrite[] {
  const transactions = ledgerTransactions(state);
  return openingAccounts(state).map((account) => {
    const id = correctionId(account.id);
    const difference =
      (balances.get(account.id) ?? 0) - accountBalance(account, transactions);
    if (difference !== 0) made.transactionIds.push(id);
    return rowWrite(
      "transaction",
      startRow(
        {
          id,
          type: "adjustment",
          // An adjustment is never 0: a deleted one moves nothing.
          amount: difference || 1,
          // Balances count from the account's starting date.
          date: laterOf(account.startingDate, ctx.today),
          countsFor: month,
          accountId: account.id,
          deletedAt: difference === 0 ? ctx.now : null,
        },
        ctx,
      ),
    );
  });
}

/**
 * At a restart, the amounts left as they are, written again (or as deleted):
 * another device's restart, earlier and not seen yet, may have changed one for
 * this month, and the later restart's figure is the one shown.
 */
function sameAmounts(
  state: LocalState,
  { month, planned }: Step,
  made: FirstMonth["made"],
  ctx: CommandContext,
): RecordWrite[] {
  const changed = new Set<Id>(made.overrides.map((o) => o.lineId));
  return planned.flatMap((lineId): RecordWrite[] => {
    if (changed.has(lineId)) return [];
    const stored = overrideOf(state, lineId, month);
    if (!stored) {
      const id = idFor("lineOverride", [lineId, month]);
      return [{ kind: "lineOverride", id, data: null }];
    }
    const data = { ...stored, updatedAt: ctx.now };
    return [{ kind: "lineOverride", id: stored.id, data }];
  });
}

/**
 * The income received early: a before-Pocket row for the next month, moving no
 * balance. At a restart, one not ticked is written as deleted, off its line
 * (a deleted row on it would stop it from logging itself): another device's
 * restart may have ticked it.
 */
function earlyIncome(
  state: LocalState,
  step: Step,
  given: MonthBegin["early"],
  balances: ReadonlyMap<Id, Cents>,
  restart: boolean,
  ctx: CommandContext,
): { writes: RecordWrite[]; ids: Id[] } {
  const ticked = new Map(given.map((e) => [e.lineId, e.amount]));
  const offered = new Set<Id>(step.early.map((e) => e.lineId));
  if (ticked.size !== given.length) throw refuse.invalid();
  for (const id of ticked.keys()) {
    if (!offered.has(id)) throw refuse.invalid();
  }
  const fallback =
    settingsOf(state)?.defaultAccountId ?? [...balances.keys()][0] ?? null;
  const ids: Id[] = [];
  const writes = step.early.flatMap(({ lineId }): RecordWrite[] => {
    const amount = ticked.get(lineId);
    if (amount === undefined && !restart) return [];
    const line = state.get("line", lineId);
    const accountId = line?.defaultAccountId ?? fallback;
    if (accountId === null) throw refuse.notFound();
    const id = earlyId(lineId);
    if (amount !== undefined) ids.push(id);
    const row = startRow(
      {
        id,
        type: "income",
        amount: amount ?? 1,
        date: ctx.today,
        countsFor: step.nextMonth,
        accountId,
        lineId: amount === undefined ? null : lineId,
        beforePocket: true,
        deletedAt: amount === undefined ? ctx.now : null,
      },
      ctx,
    );
    return [rowWrite("transaction", row)];
  });
  return { writes, ids };
}

function undoRestart(state: LocalState, ctx: CommandContext) {
  const record = firstMonthRecord(state);
  if (!record) throw refuse.notFound();
  // Setup's own start isn't a restart: there is no month before it to go back to.
  if (settingsOf(state)?.setupDoneAt === record.at) {
    throw refuse.conflict(ERROR_MESSAGES.invalid);
  }
  if (isMonthClosedIn(state, record.month)) {
    throw refuse.conflict(monthClosedMessage(record.month));
  }
  const writes = new LedgerWrites();
  for (const id of record.made.transactionIds) {
    if (state.get("transaction", id) === null) continue;
    const gone = setTransactionDeletedIn(state, id, true, ctx);
    writes.put(
      ...gone.writes.list(),
      // Off its line: a deleted entry on it would stop an automatic income
      // from logging itself.
      rowWrite("transaction", { ...gone.row, lineId: null }),
    );
  }
  for (const { lineId, previous } of record.made.overrides) {
    if (!state.get("line", lineId)) continue;
    const { month } = record;
    const stored = overrideOf(state, lineId, month);
    if (previous !== null) {
      const row = overrideRow(
        state,
        { lineId, month, amount: previous },
        ctx.now,
      );
      writes.put({ kind: "lineOverride", id: row.id, data: row });
    } else if (stored) {
      writes.put({ kind: "lineOverride", id: stored.id, data: null });
    }
  }
  writes.put({ kind: "firstMonth", id: START_ID, data: null });
  writes.put(...lateRowsBack(state, record, writes.list(), ctx));
  return { writes: writes.list(), result: {}, notes: [] };
}

/**
 * The rows this restart made before-Pocket (`isLate`: typed since, dated
 * before it), as they would be without it: they move their balances, and one
 * paid from a pot has its transfer to do. `undone`: the undo's other writes.
 */
function lateRowsBack(
  state: LocalState,
  { at, held, made }: FirstMonth,
  undone: RecordWrite[],
  ctx: CommandContext,
): RecordWrite[] {
  const writes = new LedgerWrites();
  let now = ledgerWithWrites(state, undone, ctx);
  for (const record of state.records("transaction")) {
    const row = transactionRowOf(record);
    if (!row?.beforePocket || made.transactionIds.includes(row.id)) continue;
    // An automatic entry's `createdAt` is its due date: only its late date
    // makes it before-Pocket, and `held` ones never are.
    const since =
      row.source === "automatic"
        ? !held.includes(row.id)
        : Date.parse(row.createdAt) > Date.parse(at);
    if (!since) continue;
    const back = { ...row, beforePocket: false, updatedAt: ctx.now };
    const plain = [rowWrite("transaction", back)];
    writes.put(...plain);
    now = ledgerWithWrites(now, plain, ctx);
    if (back.paidFromPotId === null || back.deletedAt !== null) continue;
    // Saved again as it is: the rule of any row paid from a pot. Refused (its
    // pot or line gone since), it stays a plain row.
    const { clientOpId: _sent, ...tx } = transactionOf(now, back);
    const saved = ledgerOutcome(() => ({
      writes: upsertTransactionIn(now, back.id, tx, ctx).writes.list(),
      result: null,
      notes: [],
    }));
    if ("error" in saved) continue;
    writes.put(...saved.writes);
    now = ledgerWithWrites(now, saved.writes, ctx);
  }
  return writes.list();
}

export const firstMonthCommands: CommandHandlers<
  "month.begin" | "month.undoRestart"
> = {
  /**
   * Before setup is done: sets the balances and finishes it. After: the first
   * month starts again from today's (`canRestart`, else 409), the plan, the
   * rows and their effect on the balances kept.
   */
  "month.begin": (state, { body }, ctx) =>
    ledgerOutcome(() => begin(state, body, ctx)),
  /** The restart, as if it never was: balances, amounts and figures. */
  "month.undoRestart": (state, _command, ctx) =>
    ledgerOutcome(() => undoRestart(state, ctx)),
};
