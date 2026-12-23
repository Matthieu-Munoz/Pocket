// Runs one command (design §5.3): parses it, then hands it to the rule of its
// type. Pure: what it returns is the records to write; the store stamps,
// seals and persists them. Every command's rule is registered here, so the
// lanes only fill their files.
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  monthClosedMessage,
} from "../api/errors";
import type { Cents, Id } from "../domain/primitives";
import { effectiveOverrides, instalmentMonths } from "../engine/schedule";
import type { LocalState } from "../local/types";
import {
  accountMonthCommands,
  settleInstalmentOverrides,
} from "./account-month";
import { accountCommands } from "./accounts";
import { activityCommands } from "./activity-edits";
import { automaticCommands } from "./automatic";
import { beforePocketCommands } from "./before-pocket";
import { checkInCommands } from "./checkin";
import { closeCommands } from "./close";
import { correctCommands } from "./correct";
import { dueCommands } from "./due";
import { firstMonthCommands } from "./first-month";
import { futureCommands } from "./future";
import { groupCommands } from "./groups";
import { iconCommands } from "./icons";
import { importCommands } from "./import";
import { instalmentCommands } from "./instalment";
import {
  isMonthClosedIn,
  ledgerCalendar,
  ledgerPendingTransfers,
} from "./late-changes";
import { lineCommands } from "./lines";
import { moveCommands } from "./move";
import { overrideCommands } from "./overrides";
import { planRestoreCommands } from "./plan-restore";
import { potCommands } from "./pots";
import { removalCommands } from "./removals";
import { setAsideCommands } from "./set-aside";
import { settingsCommands } from "./settings";
import { setupCommands } from "./setup";
import { startDayCommands } from "./start-day";
import { tagCommands } from "./tags";
import {
  LedgerWrites,
  ledgerWithWrites,
  rowWrite,
  transactionCommands,
} from "./transactions";
import { transferCommands } from "./transfers";
import {
  type CommandContext,
  type CommandHandler,
  type CommandHandlers,
  type CommandInput,
  type CommandOf,
  type CommandOutcome,
  type CommandType,
  commandSchema,
  type RecordWrite,
  type ResultOf,
} from "./types";

/** Every command's rule, by type. */
export const COMMAND_HANDLERS: CommandHandlers<CommandType> = {
  ...futureCommands,
  ...settingsCommands,
  ...startDayCommands,
  ...setupCommands,
  ...beforePocketCommands,
  ...firstMonthCommands,
  ...accountCommands,
  ...accountMonthCommands,
  ...correctCommands,
  ...potCommands,
  ...groupCommands,
  ...lineCommands,
  ...overrideCommands,
  ...instalmentCommands,
  ...setAsideCommands,
  ...transactionCommands,
  ...activityCommands,
  ...dueCommands,
  ...moveCommands,
  ...transferCommands,
  ...closeCommands,
  ...checkInCommands,
  ...automaticCommands,
  ...iconCommands,
  ...importCommands,
  ...tagCommands,
  ...removalCommands,
  ...planRestoreCommands,
};

/**
 * `run(state, command, ctx)`: the command parsed by `commandSchema` (a
 * failure is `invalid` with the first issue's French message, as the routes
 * answer 400), then its rule.
 */
export function runCommand<T extends CommandType>(
  state: LocalState,
  command: Extract<CommandInput, { type: T }>,
  ctx: CommandContext,
): CommandOutcome<ResultOf<T>> {
  const parsed = commandSchema.safeParse(command);
  if (!parsed.success) {
    return {
      error: "invalid",
      message: parsed.error.issues[0]?.message ?? ERROR_MESSAGES.invalid,
    };
  }
  // Check under the same queue as the write. A prior queued edit may have
  // landed since the screen checked its snapshot.
  // Coverage can change when a different purchase arrives without
  // touching the pending record itself.
  const action = parsed.data;
  if (
    (action.type === "transfer.done" || action.type === "transfer.delete") &&
    action.expectedAmount !== undefined &&
    ledgerPendingTransfers(state).find((p) => p.id === action.id)?.amount !==
      action.expectedAmount
  )
    return { error: "conflict", message: CONFLICT_MESSAGES.changedTransfer };
  if (
    "ifUnchanged" in parsed.data &&
    parsed.data.ifUnchanged?.some(
      ({ kind, id, revision }) => state.record(kind, id)?.hlc !== revision,
    )
  )
    return {
      error: "conflict",
      message:
        parsed.data.type === "transfer.done" ||
        parsed.data.type === "transfer.delete"
          ? CONFLICT_MESSAGES.changedTransfer
          : CONFLICT_MESSAGES.changedRecord,
    };
  // A push may stop between a split and the rows with its custom
  // amounts. Refuse only changes that would write over an incomplete
  // schedule or freeze the wrong amount into a month.
  const waiting = (id: Id) =>
    state
      .get("line", id)
      ?.instalmentOverrideIds?.some(
        (key) => !state.record("lineOverride", key),
      );
  if (
    ((action.type === "due.skip" || action.type === "due.validate") &&
      waiting(action.body.lineId)) ||
    ((action.type === "lineOverride.put" ||
      action.type === "lineOverride.delete") &&
      waiting(action.lineId)) ||
    (action.type === "month.close" &&
      state
        .all("line")
        .some(
          (line) =>
            line.instalmentOverrideIds &&
            waiting(line.id) &&
            instalmentMonths(line, ledgerCalendar(state)).includes(
              action.month,
            ),
        ))
  )
    return { error: "conflict", message: CONFLICT_MESSAGES.changedRecord };
  if (
    action.type === "lineOverride.put" ||
    action.type === "lineOverride.delete"
  ) {
    const { lineId, month, expected, requireOpen } = action;
    if (requireOpen && isMonthClosedIn(state, month))
      return { error: "conflict", message: monthClosedMessage(month) };
    const line = state.get("line", lineId);
    if (expected !== undefined && line) {
      // Settlement may change both the key and its timestamp. Compare
      // against the row the editor saw before making any local writes.
      const current = effectiveOverrides(line, {
        ...ledgerCalendar(state),
        overrides: state.all("lineOverride"),
        transactions: state.all("transaction"),
      }).find((row) => row.month === month);
      if (
        expected === null
          ? !!current
          : expected.lineId !== lineId ||
            expected.month !== month ||
            current?.id !== expected.id ||
            current.amount !== expected.amount ||
            current.updatedAt !== expected.updatedAt ||
            current.instalmentIndex !== expected.instalmentIndex ||
            current.instalmentEdited !== expected.instalmentEdited
      )
        return { error: "conflict", message: CONFLICT_MESSAGES.changedRecord };
    }
  }
  // The parsed type is T: the schema keeps the discriminant as given.
  const handler = COMMAND_HANDLERS[
    parsed.data.type
  ] as unknown as CommandHandler<T>;
  // An explicit edit may reuse a month key vacated by another payment.
  // Never rewrite these keys on an automatic pass: a concurrent posting
  // from a pre-index device still needs the original schedule.
  const placement = () => {
    switch (action.type) {
      case "lineOverride.put":
      case "lineOverride.delete":
        return settleInstalmentOverrides(
          state,
          ctx,
          action.lineId,
          action.month,
        );
      case "due.skip":
        return settleInstalmentOverrides(
          state,
          ctx,
          action.body.lineId,
          action.body.month,
        );
      default:
        return [];
    }
  };
  const placed = placement();
  const result = handler(
    ledgerWithWrites(state, placed, ctx),
    parsed.data as CommandOf<T>,
    ctx,
  );
  if (placed.length && "writes" in result) {
    const writes = new LedgerWrites();
    writes.put(...placed, ...result.writes);
    result.writes = writes.list();
  }
  if ("writes" in result) preserveReservations(state, result.writes, ctx);
  return result;
}

/**
 * A later deposit or release of a different reservation must not
 * retroactively fund an old shortfall. On a funding change freeze the
 * allocations that would otherwise grow, including a zero share behind
 * a partial one. Never rewrite a posted transfer or the user's own edit.
 */
function preserveReservations(
  state: LocalState,
  writes: RecordWrite[],
  ctx: CommandContext,
) {
  if (
    !writes.some(
      (w) =>
        w.kind === "pendingTransfer" ||
        w.kind === "pot" ||
        (w.kind === "transaction" && (w.data?.toPotId || w.data?.potId)),
    )
  )
    return;
  const capped = new Map<Id, Cents>();
  ledgerPendingTransfers(state, capped);
  for (const w of writes) if (w.kind === "pendingTransfer") capped.delete(w.id);
  if (!capped.size) return;
  const growing = new Set<Id>();
  const next = ledgerWithWrites(state, writes, ctx);
  for (const row of ledgerPendingTransfers(next)) {
    const amount = capped.get(row.id);
    if (
      amount !== undefined &&
      amount < row.amount &&
      !row.deletedAt &&
      !row.doneAt &&
      row.fromPotId
    )
      growing.add(row.fromPotId);
  }
  for (const [id, amount] of capped) {
    const row = state.get("pendingTransfer", id);
    if (!row?.fromPotId || !growing.has(row.fromPotId)) continue;
    writes.push(
      rowWrite("pendingTransfer", {
        ...row,
        amount: amount || row.amount,
        deletedAt: amount ? null : ctx.now,
        updatedAt: ctx.now,
      }),
    );
  }
}
