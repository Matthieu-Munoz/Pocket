// Month close (docs/spec/02-concepts.md#month-close,
// docs/design/screens/month-close.md). Implemented in Phase 5 (engine-close).
import { isUndated, type Line } from "../domain/lines";
import type {
  CarriedEntry,
  LeftoverSplit,
  MonthClose,
  SnapshotLine,
} from "../domain/months";
import type { Cents, Id, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { withOpening } from "./first-month";
import { dueItems, planOrder, purchasedLines, rowsOfMonth } from "./month";
import { potAvailable, potCovered } from "./pots";
import { planFor } from "./schedule";
import type {
  ClosePreview,
  DueItem,
  DueResolution,
  MonthInput,
  MonthSnapshot,
} from "./types";

/**
 * A closed month's two amounts (D14): the part to (+) or from (−) the pot and
 * the part carried into the next month. The stored `leftoverSplit`, else (a
 * close from before D14) its own leftover transfer (made at or after its
 * close) and its live leftover carry, else its choice over the whole leftover.
 */
export function leftoverSplitOf(
  close: Pick<
    MonthClose,
    "month" | "closedAt" | "leftoverChoice" | "leftoverSplit" | "snapshot"
  >,
  pendingTransfers: readonly PendingTransfer[],
  carried: readonly CarriedEntry[],
): LeftoverSplit {
  if (close.leftoverSplit) return close.leftoverSplit;
  // Before D14: read from the records the close wrote.
  let pot = 0;
  let nextMonth = 0;
  let found = false;
  for (const p of pendingTransfers) {
    if (
      p.sourceMonth !== close.month ||
      p.deletedAt !== null ||
      p.createdAt < close.closedAt
    )
      continue;
    if (p.kind === "leftoverToPot") pot += p.amount;
    else if (p.kind === "coverFromPot") pot -= p.amount;
    else continue;
    found = true;
  }
  for (const c of carried) {
    if (c.fromMonth !== close.month || c.reason !== "leftover") continue;
    nextMonth += c.amount;
    found = true;
  }
  if (found) return { pot, nextMonth };
  const choice = close.leftoverChoice;
  if (!choice) return { pot: 0, nextMonth: 0 };
  const leftover = close.snapshot.leftover;
  return choice.kind === "pot"
    ? { pot: leftover, nextMonth: 0 }
    : { pot: 0, nextMonth: leftover };
}

/** The month's live close (closed and not reopened), if any. */
export function liveClose(
  closes: MonthClose[],
  month: MonthKey,
): MonthClose | null {
  return closes.find((c) => c.month === month && c.reopenedAt === null) ?? null;
}

/**
 * Per-line planned vs actual, rollover carries and the leftover, with each
 * due item counted as resolved (one left unresolved counts as skipped).
 *
 * - Due items are the month's dated occurrences not settled by its last day
 *   (`dueItems` on `range.end`), planned above 0. `validated` counts its
 *   amount (the planned one when null) as the line's actual, a bill paid from
 *   a pot drawing on the pot's available amount in plan order (as
 *   `leftToSpend` does); `skipped`, or no resolution, counts planned 0 and
 *   actual 0, as the override 0 the close writes for it. Those with no
 *   resolution are `unresolved` (step 1). A resolution for a line that isn't
 *   a due item is ignored.
 * - A line with no date (`isUndated`) whose purchase wasn't made is `undone`:
 *   it counts planned 0 too, as the override 0 the close writes for it.
 * - Per line (`lines`, plan order): `planned` is the month's planned amount
 *   (rollover carry in included), `actual` the real total: dated lines the
 *   net of their rows (what was paid, a pot's part included); spending lines
 *   expenses − refunds, less what a pot pays. A line with rows in the month
 *   but not planned in it gets a row at planned 0.
 * - Totals: `income` income lines plus income with no line; `bills` less the
 *   part a pot paid; `spending` the spending lines; `unplanned` hors plan
 *   (expenses − refunds, less what a pot pays) and `unplannedCount` its
 *   expenses a pot didn't cover whole (Home's _Hors plan_); `carriedIn` every
 *   carried entry into the month. `planned.bills` leaves out bills paid from
 *   a pot (as `planSummary`).
 * - leftToSpend = income + carriedIn − bills − savings − spending − unplanned
 *   (`leftToSpend` on the last day once every due item is resolved), plus
 *   the first month's `opening`;
 *   rollover carry = planned − actual per rollover line planned in the month;
 *   leftover = leftToSpend − Σ carries.
 * - `closeFirst` is null (the server knows the first month). `alreadySent`:
 *   with no live close, the done `leftoverToPot` (+) and `coverFromPot` (−)
 *   transfers of the month, netted, the pot the latest one's; else null.
 *   `lateChange`: with a live close, `lateChange(its snapshot, this)`; else 0.
 */
export function closePreview(
  input: MonthInput,
  resolutions: DueResolution[],
): ClosePreview {
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const pending = input.pendingTransfers;
  const live = rowsOfMonth(input).filter((tx) => tx.deletedAt === null);

  // Step 1: due items and how each is counted.
  const resolutionOf = new Map(resolutions.map((r) => [r.lineId, r]));
  const open = dueItems(input, input.range.end).filter(
    (d) => d.status === "due" || d.status === "upcoming",
  );
  const validated = new Map<string, Cents>();
  const unresolved: DueItem[] = [];
  for (const item of open) {
    const r = resolutionOf.get(item.lineId);
    if (r?.resolution === "validated") {
      validated.set(item.lineId, r.amount ?? item.planned);
    } else if (!r) {
      unresolved.push(item);
    }
  }

  // Rows: real per line, hors plan apart.
  const actual = new Map<Id, Cents>();
  const covered = new Map<Id, Cents>();
  const addTo = (map: Map<Id, Cents>, id: Id, amount: Cents) =>
    map.set(id, (map.get(id) ?? 0) + amount);
  let noLineIncome = 0;
  let unplanned = 0;
  let unplannedCount = 0;
  for (const tx of live) {
    const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
    if (!line) {
      if (tx.type === "income") noLineIncome += tx.amount;
      const spending = spendingOf(tx, pending);
      unplanned += spending;
      if (tx.type === "expense" && spending > 0) unplannedCount += 1;
      continue;
    }
    if (line.kind === "spending") {
      addTo(actual, line.id, spendingOf(tx, pending));
      continue;
    }
    addTo(actual, line.id, actualOf(tx));
    if (tx.type === "expense") addTo(covered, line.id, potCovered(tx, pending));
  }

  const rows: (SnapshotLine & { covered: Cents; potPaid: boolean })[] = [];
  const listed = new Set<string>();
  let available: Map<string, Cents> | null = null;
  const purchased = purchasedLines(live);
  const undone: NonNullable<ClosePreview["undone"]> = [];
  for (const p of planFor(input.month, input)) {
    listed.add(p.line.id);
    const potPaid = isPotPaid(p.line);
    if (p.line.kind === "spending") {
      const waits =
        isUndated(p.line) && p.planned > 0 && !purchased.has(p.line.id);
      if (waits) undone.push({ lineId: p.line.id, planned: p.planned });
      const planned = waits ? 0 : p.planned + p.carried;
      const spent = actual.get(p.line.id) ?? 0;
      rows.push({
        lineId: p.line.id,
        kind: p.line.kind,
        planned,
        actual: spent,
        rolloverCarry: p.line.rollover ? planned - spent : 0,
        covered: 0,
        potPaid,
      });
      continue;
    }
    const settled = actual.get(p.line.id);
    const real = settled ?? validated.get(p.line.id);
    if (real === undefined) {
      // Skipped (_Pas ce mois-ci_, resolved or not), or planned at 0.
      rows.push(row(p.line, 0, 0, 0, potPaid));
      continue;
    }
    let part = covered.get(p.line.id) ?? 0;
    if (
      settled === undefined &&
      p.line.kind === "bill" &&
      p.line.paidFromPotId
    ) {
      available ??= new Map(
        input.pots.map((pot) => [pot.id, potAvailable(pot)]),
      );
      const left = available.get(p.line.paidFromPotId) ?? 0;
      part = Math.min(Math.max(left, 0), Math.max(real, 0));
      available.set(p.line.paidFromPotId, left - part);
    }
    rows.push(row(p.line, p.planned, real, part, potPaid));
  }
  for (const [lineId, real] of actual) {
    const line = lines.get(lineId);
    if (!line || listed.has(lineId)) continue;
    rows.push(row(line, 0, real, covered.get(lineId) ?? 0, isPotPaid(line)));
  }
  rows.sort(planOrder(input));

  const sum = (pick: (r: (typeof rows)[number]) => Cents, kind?: string) =>
    rows
      .filter((r) => kind === undefined || r.kind === kind)
      .reduce((a, r) => a + pick(r), 0);
  const income = sum((r) => r.actual, "income") + noLineIncome;
  const bills = sum((r) => r.actual - r.covered, "bill");
  const savings = sum((r) => r.actual, "savings");
  const spending = sum((r) => r.actual, "spending");
  const carriedIn = input.carried
    .filter((c) => c.intoMonth === input.month)
    .reduce((a, c) => a + c.amount, 0);
  const first = withOpening(input.month, input.rules);
  const leftToSpend =
    (first.opening ?? 0) +
    income +
    carriedIn -
    bills -
    savings -
    spending -
    unplanned;
  const rolloverCarried = sum((r) => r.rolloverCarry);

  const snapshot: MonthSnapshot = {
    month: input.month,
    range: input.range,
    income,
    carriedIn,
    bills,
    savings,
    spending,
    unplanned,
    unplannedCount,
    ...first,
    leftToSpend,
    rolloverCarried,
    leftover: leftToSpend - rolloverCarried,
    planned: {
      income: sum((r) => r.planned, "income"),
      bills: sum((r) => (r.potPaid ? 0 : r.planned), "bill"),
      savings: sum((r) => r.planned, "savings"),
      spending: sum((r) => r.planned, "spending"),
    },
    lines: rows.map(({ lineId, kind, planned, actual, rolloverCarry }) => ({
      lineId,
      kind,
      planned,
      actual,
      rolloverCarry,
    })),
  };

  const close = liveClose(input.closes, input.month);
  return {
    ...snapshot,
    unresolved,
    ...(undone.length > 0 && { undone }),
    closeFirst: null,
    alreadySent: close ? null : alreadySent(pending, input.month),
    lateChange: close ? lateChange(close.snapshot, snapshot) : 0,
  };
}

/** The snapshot stored at close: the preview without its step-1 fields. */
export function closeSnapshot(preview: ClosePreview): MonthSnapshot {
  const {
    unresolved: _unresolved,
    undone: _undone,
    closeFirst: _closeFirst,
    alreadySent: _alreadySent,
    lateChange: _lateChange,
    ...snapshot
  } = preview;
  return snapshot;
}

/**
 * The net change to a closed month's left to spend since its close
 * (_Modifié après clôture : −12 €_): `recomputed.leftToSpend −
 * snapshot.leftToSpend`, signed. Left to spend, not the leftover: a change on
 * a rollover line after close moves the month's left to spend, and the carry
 * already made is not redone.
 */
export function lateChange(
  snapshot: MonthSnapshot,
  recomputed: MonthSnapshot,
): Cents {
  return recomputed.leftToSpend - snapshot.leftToSpend;
}

/**
 * What can be itemised under Hors plan. Keep the same month membership and
 * signed amounts as closePreview. A later purchase belongs below the sum.
 * Old closes store totals, not a transaction list. After an edit, deletion
 * or incomplete import, don't present a list that no longer adds up.
 */
export function closeSpendingRows(
  input: MonthInput,
  closedAt: string | null,
  snapshot = liveClose(input.closes, input.month)?.snapshot,
) {
  const lines = new Set(input.lines.map((l) => l.id));
  const unplanned: { tx: Transaction; amount: Cents }[] = [];
  const late: typeof unplanned = [];
  for (const tx of rowsOfMonth(input)) {
    // The month input already excludes purchases held in the opening.
    // beforePocket affects balances only.
    if (tx.deletedAt !== null) continue;
    const amount = spendingOf(tx, input.pendingTransfers);
    if (!amount) continue;
    if (closedAt && tx.createdAt > closedAt) {
      if (tx.type === "expense") late.push({ tx, amount });
    } else if (tx.lineId === null || !lines.has(tx.lineId)) {
      unplanned.push({ tx, amount });
    }
  }
  if (
    closedAt &&
    snapshot &&
    // Opposite corrections can leave both the subtotal and count intact.
    // A row revised since closing cannot establish the original detail.
    (unplanned.some(
      ({ tx }) => Date.parse(tx.updatedAt) > Date.parse(closedAt),
    ) ||
      unplanned.reduce((sum, row) => sum + row.amount, 0) !==
        snapshot.unplanned ||
      unplanned.filter((row) => row.amount > 0).length !==
        snapshot.unplannedCount)
  )
    return { unplanned: [], late };
  return { unplanned, late };
}

/** Late changes go to the first open month. Several later closes may
 * have absorbed parts of a change, in which case only the net is known. */
export function lateCarryDestination(
  input: Pick<MonthInput, "month" | "carried">,
  purchases: readonly { amount: Cents }[],
): MonthKey | null {
  const carries = input.carried.filter(
    (c) => c.reason === "lateChange" && c.fromMonth === input.month,
  );
  const only = carries.length === 1 ? carries[0] : undefined;
  return only &&
    only.intoMonth > input.month &&
    only.amount === purchases.reduce((sum, p) => sum - p.amount, 0)
    ? only.intoMonth
    : null;
}

// ---- helpers ----

/** Expenses less what a pot pays, refunds back out; nothing for the other types. */
function spendingOf(tx: Transaction, pending: PendingTransfer[]): Cents {
  if (tx.type === "expense") return tx.amount - potCovered(tx, pending);
  if (tx.type === "refund") return -tx.amount;
  return 0;
}

/** A dated line's row: expenses, income and transfers in, refunds out, adjustments 0. */
function actualOf(tx: Transaction): Cents {
  switch (tx.type) {
    case "expense":
    case "income":
    case "transfer":
      return tx.amount;
    case "refund":
      return -tx.amount;
    case "adjustment":
      return 0;
  }
}

function isPotPaid(line: Line): boolean {
  return line.kind === "bill" && line.paidFromPotId !== null;
}

function row(
  line: Line,
  planned: Cents,
  actual: Cents,
  covered: Cents,
  potPaid: boolean,
): SnapshotLine & { covered: Cents; potPaid: boolean } {
  return {
    lineId: line.id,
    kind: line.kind,
    planned,
    actual,
    rolloverCarry: 0,
    covered,
    potPaid,
  };
}

/**
 * What the month's earlier closes already moved, done: `leftoverToPot` (+)
 * and `coverFromPot` (−), live only, netted; the pot of the latest. Null when
 * there is none.
 */
function alreadySent(
  pending: PendingTransfer[],
  month: MonthKey,
): ClosePreview["alreadySent"] {
  let amount = 0;
  let latest: PendingTransfer | null = null;
  for (const p of pending) {
    if (p.sourceMonth !== month || p.doneAt === null || p.deletedAt !== null) {
      continue;
    }
    if (p.kind === "leftoverToPot") amount += p.amount;
    else if (p.kind === "coverFromPot") amount -= p.amount;
    else continue;
    if (latest === null || p.doneAt > (latest.doneAt ?? "")) latest = p;
  }
  if (latest === null) return null;
  const potId =
    latest.kind === "leftoverToPot" ? latest.toPotId : latest.fromPotId;
  return potId === null ? null : { potId, amount };
}
