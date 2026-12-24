// Commands: every write, as data (local-first plan, Task K1; design §5.3).
// Orchestrator-owned: a lane that needs a new command asks.
//
// One variant per write the web services expose today (the write routes of
// `apiRoutes` and the phone's sync kinds), named `${area}.${verb}`, plus
// `account.monthStart`, `account.star`, `month.begin` and `month.undoRestart` (newer than
// those services) and two the store runs
// itself (`automatic.materialize`, `legacy.import`). Each
// variant carries the route's path parameters and, as `body`, the route's
// existing request schema. A command is pure: `run(state, command, ctx)`
// reads only `state` and `ctx` (never the clock, randomness or the network)
// and returns the records to write; the store stamps, seals and persists
// them in one transaction.
import { z } from "zod";
import type {
  AccountCorrectResponse,
  BeforePocketResponse,
  CloseResponse,
  DueSkipResponse,
  DueValidateResponse,
  ErrorCode,
  InstalmentResponse,
  PendingTransferResponse,
  PlanMoveResponse,
  ReopenResponse,
  SetAsideResponse,
  SettingsResponse,
  SetupState,
  StartDayResponse,
  TransactionResponse,
  TransferDoneResponse,
} from "../api";
import { accountCorrectRequestSchema } from "../api/accounts";
import {
  checkInDoneRequestSchema,
  unplannedKeepRequestSchema,
} from "../api/checkin";
import { closePreviewSchema, closeRequestSchema } from "../api/close";
import { exportJsonSchema } from "../api/export";
import { instalmentRequestSchema, setAsideRequestSchema } from "../api/lines";
import {
  dueSkipRequestSchema,
  dueValidateRequestSchema,
  planMoveRequestSchema,
} from "../api/months";
import { startDayRequestSchema } from "../api/settings";
import {
  beforePocketRequestSchema,
  type MonthBeginResponse,
  monthBeginSchema,
  setupPatchSchema,
} from "../api/setup";
import {
  type Account,
  accountCreateSchema,
  accountMonthStartSchema,
  accountPatchSchema,
} from "../domain/accounts";
import { positiveCentsSchema } from "../domain/common";
import {
  type Group,
  groupCreateSchema,
  groupPatchSchema,
  groupSchema,
} from "../domain/groups";
import type { CheckIn, UnplannedKept } from "../domain/habits";
import {
  type Line,
  type LineOverride,
  lineCreateSchema,
  lineFields,
  lineOverridePutSchema,
  lineOverrideSchema,
  linePatchSchema,
  lineSchema,
} from "../domain/lines";
import {
  type Pot,
  potCreateSchema,
  potPatchSchema,
  potSchema,
} from "../domain/pots";
import {
  type Id,
  type IsoDate,
  idSchema,
  isoDateSchema,
  type MonthKey,
  monthKeySchema,
} from "../domain/primitives";
import { settingsPatchSchema } from "../domain/settings";
import {
  type Tag,
  type Transaction,
  tagNameSchema,
  tagSchema,
  transactionSchema,
  transactionUpsertSchema,
} from "../domain/transactions";
import {
  pendingTransferDoneSchema,
  pendingTransferPatchSchema,
  pendingTransferSchema,
} from "../domain/transfers";
import { type DataOf, transactionRecordSchema } from "../local/records";
import type { IsoDateTime, LocalState, RecordKind } from "../local/types";

const command = <T extends string, S extends z.ZodRawShape>(
  type: T,
  shape: S,
) => z.object({ type: z.literal(type), ...shape });

const id = { id: idSchema };
const overrideTarget = {
  lineId: idSchema,
  month: monthKeySchema,
  // Local editor guards: compare the displayed payment before rekeying.
  // Undo expects the effective month still to have no exception.
  expected: lineOverrideSchema.nullable().optional(),
  requireOpen: z.literal(true).optional(),
};
// Optional preconditions for a pending transfer or Undo. These travel with the local command
// across tabs, never with a stored record or a relay write.
const conditionalId = {
  ...id,
  ifUnchanged: z
    .array(
      z.object({
        kind: z.enum([
          "account",
          "pot",
          "transaction",
          "pendingTransfer",
          "line",
        ]),
        id: idSchema,
        revision: z.string(),
      }),
    )
    .min(1)
    .max(2)
    .optional(),
};

// A correction can write two rows, plus their pot repayments. Keep the
// preconditions for reversing that one operation in memory on its receipt.
const activityUndoSchema = z.object({
  kind: z.literal("undo"),
  original: transactionSchema.nullable(),
  remainder: transactionSchema.nullable(),
  repays: z.array(pendingTransferSchema),
  originalRepayId: idSchema.nullable(),
  covered: z.int().nonnegative(),
});
export type ActivityUndo = z.infer<typeof activityUndoSchema>;

// Only these four kinds can be written by a project or subscription change.
const futureUndoSchema = z.object({
  kind: z.literal("undo"),
  revision: z.string(),
  rows: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ ...id, kind: z.literal("group"), data: z.null() }),
        z.object({ ...id, kind: z.literal("pot"), data: z.null() }),
        z.object({
          ...id,
          kind: z.literal("line"),
          data: lineSchema.nullable(),
        }),
        z.object({
          ...id,
          kind: z.literal("lineOverride"),
          data: lineOverrideSchema.nullable(),
        }),
      ]),
    )
    .min(1),
});
export type FutureUndo = z.output<typeof futureUndoSchema>;

/** What `tag.rename` and `tag.delete` return to be taken back (tags.ts). */
const tagUndoFields = {
  /** The tag as it was. */
  tag: tagSchema,
  /** The tag its operations took instead; null when it was deleted. */
  into: idSchema.nullable(),
  /** `into` was made by the rename: undone, it goes once nothing uses it. */
  made: z.boolean(),
  /** Each operation that had the tag, and whether it had `into` already. */
  rows: z.array(
    z.object({ ...id, at: z.int().nonnegative(), kept: z.boolean() }),
  ),
};
export type TagUndo = z.output<z.ZodObject<typeof tagUndoFields>>;

/** A record before and after a plan save (null: not there). */
const change = <K extends string, S extends z.ZodType>(kind: K, schema: S) =>
  z.object({
    ...id,
    kind: z.literal(kind),
    before: schema.nullable(),
    after: schema.nullable(),
  });

/** Every command, parsed by the store before it runs (a failure is `invalid`). */
export const commandSchema = z.discriminatedUnion("type", [
  // settings, setup (settings.ts, start-day.ts, setup.ts; before-pocket.ts)
  command("settings.patch", { body: settingsPatchSchema }),
  command("settings.startDay", { body: startDayRequestSchema }),
  command("setup.patch", { body: setupPatchSchema }),
  command("beforePocket.set", { body: beforePocketRequestSchema }),

  // accounts (accounts.ts; correct.ts)
  command("account.create", { body: accountCreateSchema }),
  command("account.patch", { ...id, body: accountPatchSchema }),
  command("account.archive", id),
  command("account.unarchive", conditionalId),
  command("account.correct", { ...id, body: accountCorrectRequestSchema }),

  // pots (pots.ts)
  command("pot.create", { body: potCreateSchema }),
  command("pot.patch", { ...id, body: potPatchSchema }),
  command("pot.archive", id),
  command("pot.unarchive", conditionalId),

  // groups (groups.ts)
  command("group.create", { body: groupCreateSchema }),
  command("group.patch", { ...id, body: groupPatchSchema }),
  command("group.archive", id),
  /** `only`: that one line comes back with its group, and no other (plan B2). */
  command("group.unarchive", { ...id, only: idSchema.optional() }),
  command("group.delete", id),

  // lines and month overrides (lines.ts, overrides.ts, instalment.ts, set-aside.ts)
  command("line.create", { body: lineCreateSchema }),
  command("line.patch", {
    ...conditionalId,
    body: linePatchSchema,
    scope: z
      .object({
        month: monthKeySchema,
        only: z.boolean(),
        /** Earlier exceptions already present before Prévoir. */
        keepEarlier: z
          .array(
            z.object({
              month: monthKeySchema,
              amount: lineOverridePutSchema.shape.amount.nonnegative(),
            }),
          )
          .optional(),
        /** Prévoir undo restores the one-month amount alongside the regular one. */
        restoreOverride: lineOverridePutSchema.shape.amount
          .nonnegative()
          .optional(),
      })
      .optional(),
  }),
  command("line.delete", id),
  command("line.archive", id),
  command("line.unarchive", id),
  command("lineOverride.put", {
    ...overrideTarget,
    restoreSkip: z.literal(true).optional(),
    body: lineOverridePutSchema,
  }),
  command("lineOverride.delete", overrideTarget),
  command("instalment.create", { body: instalmentRequestSchema }),
  command("setAside.create", { body: setAsideRequestSchema }),

  // transactions (transactions.ts), due items (due.ts), move money (move.ts)
  command("transaction.upsert", { ...id, body: transactionUpsertSchema }),
  command("transaction.delete", conditionalId),
  command("transaction.restore", id),
  command("due.validate", {
    pendingOnly: z.literal(true).optional(),
    body: dueValidateRequestSchema,
  }),
  command("due.skip", {
    pendingOnly: z.literal(true).optional(),
    body: dueSkipRequestSchema,
  }),
  command("plan.move", { body: planMoveRequestSchema }),

  // pending transfers (transfers.ts)
  command("transfer.done", {
    ...conditionalId,
    expectedAmount: positiveCentsSchema.optional(),
    body: pendingTransferDoneSchema,
  }),
  command("transfer.update", { ...id, body: pendingTransferPatchSchema }),
  command("transfer.delete", {
    ...conditionalId,
    expectedAmount: positiveCentsSchema.optional(),
  }),
  command("transfer.restore", conditionalId),

  // close (close.ts)
  command("month.close", {
    month: monthKeySchema,
    body: closeRequestSchema,
    // What the owner reviewed, before the device caught up: the close is
    // refused if it changed. Without it, the month closes as it is.
    expected: closePreviewSchema.optional(),
  }),
  command("month.reopen", { month: monthKeySchema }),

  // check-in (checkin.ts)
  command("checkIn.done", { body: checkInDoneRequestSchema }),

  // newer than the web services: no legacy route (account-month.ts)
  /** _Début du mois_: the account's own start day, null for _Comme le budget_. */
  command("account.monthStart", {
    ...id,
    body: accountMonthStartSchema.pick({ startDay: true }),
  }),

  /** The star: the account's page on Home (accounts.ts). */
  command("account.star", {
    ...conditionalId,
    body: z.object({ starred: z.boolean() }),
  }),

  // newer than the web services too (first-month.ts)
  /** _Commencer_, at the end of setup; _Repartir d’aujourd’hui_, in the first month. */
  command("month.begin", { body: monthBeginSchema }),
  /** _Annuler_ after a restart. */
  command("month.undoRestart", {}),

  // One local write and one undo for the whole purchase, including a split.
  command("transaction.activity", {
    transaction: transactionSchema,
    action: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("edit"), body: transactionUpsertSchema }),
      z.object({
        kind: z.literal("split"),
        amount: positiveCentsSchema,
        lineId: idSchema.nullable(),
      }),
      z.object({ kind: z.literal("repeat") }),
      activityUndoSchema,
    ]),
  }),

  command("future.save", {
    action: z.discriminatedUnion("kind", [
      futureUndoSchema,
      z.object({
        kind: z.literal("project"),
        name: lineFields.name,
        amount: positiveCentsSchema,
        month: monthKeySchema,
        accountId: idSchema,
        billId: idSchema.optional(),
      }),
      z.object({
        kind: z.literal("new"),
        name: lineFields.name,
        amount: positiveCentsSchema,
        day: z.int().min(1).max(31),
        annualMonth: z.int().min(1).max(12).nullable(),
      }),
      z.object({
        kind: z.literal("stop"),
        items: z
          .array(
            z.object({
              ...id,
              next: z
                .object({
                  month: monthKeySchema,
                  date: isoDateSchema,
                  amount: positiveCentsSchema,
                })
                .nullable(),
            }),
          )
          .min(1),
        after: z.boolean(),
      }),
      z.object({ kind: z.literal("resume"), id: idSchema }),
      z.object({ kind: z.literal("attach"), id: idSchema }),
      z.object({
        kind: z.literal("price"),
        from: positiveCentsSchema,
        id: idSchema,
        amount: positiveCentsSchema,
      }),
      z.object({
        kind: z.literal("remind"),
        id: idSchema,
        value: z.enum(["week", "month"]).nullable(),
      }),
    ]),
  }),
  // run by the store, not a screen (automatic.ts, import.ts)
  /** `ensureAutomaticLogged`'s successor: at launch, on foreground, after each pull. */
  command("automatic.materialize", {}),
  /** The icon move (icons.ts, D16.36): run with it, writes nothing once done. */
  command("icons.move", {}),
  /** The first-run migration: the legacy server's `export.json` as records, ids kept. */
  command("legacy.import", { body: exportJsonSchema }),

  // D14, local-first only (checkin.ts, lines.ts)
  /** _Laisser hors plan_, remembered, and its undo. */
  command("checkIn.keepUnplanned", { body: unplannedKeepRequestSchema }),
  command("checkIn.unkeepUnplanned", { body: unplannedKeepRequestSchema }),

  // the actions round, local-first only: they write existing record shapes,
  // so an app that doesn't know them reads what they leave
  // (tags.ts, removals.ts, plan-restore.ts)
  /** A name another tag has merges into that one. */
  command("tag.rename", { ...id, body: z.object({ name: tagNameSchema }) }),
  command("tag.delete", id),
  command("tag.undo", tagUndoFields),
  /** Refused once anything uses the account, or while the pot isn't empty (removals.ts). */
  command("account.delete", id),
  command("account.restore", id),
  command("pot.delete", id),
  command("pot.restore", id),
  /** _Annuler_ after a plan save: built by `planRestoreOf`. */
  command("plan.restore", {
    closed: z.array(monthKeySchema),
    rows: z
      .array(
        z.discriminatedUnion("kind", [
          change("line", lineSchema),
          change("lineOverride", lineOverrideSchema),
          change("group", groupSchema),
          change("pot", potSchema),
          change("transaction", transactionRecordSchema),
        ]),
      )
      .min(1),
  }),

  // the sans-date round, local-first only (lines.ts)
  /** _Déplacer en janvier_: a purchase with no date, to the month after `month`. */
  command("line.postpone", { ...id, month: monthKeySchema }),
]);

/** A command as the store runs it (defaults applied). */
export type Command = z.output<typeof commandSchema>;
/** A command as a screen builds it (defaults optional). */
export type CommandInput = z.input<typeof commandSchema>;
export type CommandType = Command["type"];
export type CommandOf<T extends CommandType> = Extract<Command, { type: T }>;

export const COMMAND_TYPES = commandSchema.options.map(
  (o) => o.shape.type.value,
) as readonly CommandType[];

/** `{ ok: true }`, as the routes that only acknowledge. */
export type Ok = { ok: true };

/** What each command returns: the matching route's response. */
export type CommandResults = {
  "settings.patch": SettingsResponse;
  "settings.startDay": StartDayResponse;
  "setup.patch": SetupState;
  "beforePocket.set": BeforePocketResponse;
  "account.create": Account;
  "account.patch": Account;
  "account.archive": Account;
  "account.unarchive": Account;
  "account.correct": AccountCorrectResponse;
  "pot.create": Pot;
  "pot.patch": Pot;
  "pot.archive": Pot;
  "pot.unarchive": Pot;
  "group.create": Group;
  "group.patch": Group;
  "group.archive": Group;
  "group.unarchive": Group;
  "group.delete": Ok;
  "line.create": Line;
  "line.patch": Line;
  "line.delete": Ok;
  "line.archive": Line;
  "line.unarchive": Line;
  /** The line that holds the purchase now, and its month. */
  "line.postpone": { lineId: Id; month: MonthKey };
  "lineOverride.put": LineOverride;
  "lineOverride.delete": Ok;
  "instalment.create": InstalmentResponse;
  "setAside.create": SetAsideResponse;
  "transaction.upsert": TransactionResponse;
  "transaction.activity": { transaction: Transaction; undo: ActivityUndo };
  "transaction.delete": TransactionResponse;
  "transaction.restore": TransactionResponse;
  "due.validate": DueValidateResponse;
  "due.skip": DueSkipResponse;
  "plan.move": PlanMoveResponse;
  "transfer.done": TransferDoneResponse;
  "transfer.update": PendingTransferResponse;
  "transfer.delete": PendingTransferResponse;
  "transfer.restore": PendingTransferResponse;
  "month.close": CloseResponse;
  "month.reopen": ReopenResponse;
  "checkIn.done": CheckIn;
  "checkIn.keepUnplanned": UnplannedKept;
  "checkIn.unkeepUnplanned": Ok;
  "tag.rename": {
    /** The tag its operations have now: the renamed one, or the one merged into. */
    tag: Tag;
    merged: boolean;
    /** Null when nothing changed. */
    undo: TagUndo | null;
  };
  "tag.delete": { undo: TagUndo };
  "tag.undo": Tag;
  "account.delete": Ok;
  "account.restore": Account;
  "pot.delete": Ok;
  "pot.restore": Pot;
  "plan.restore": Ok;
  "account.monthStart": Account;
  "account.star": Account;
  "month.begin": MonthBeginResponse;
  "month.undoRestart": Record<string, never>;
  "future.save": { undo: FutureUndo | null; message: string };
  /**
   * How many automatic entries it wrote (0: nothing due). `more`: one pass
   * did its share and another may find some; `LocalStore.run` goes on by
   * itself and answers the total.
   */
  "automatic.materialize": { logged: number; more?: true };
  /** How many groups, pots and lines got their new icon (0: nothing left). */
  "icons.move": { moved: number };
  /** How many records the import wrote. */
  "legacy.import": { records: number };
};
// Every command has a result, and nothing else does.
type _ResultsCover = [CommandType] extends [keyof CommandResults]
  ? [keyof CommandResults] extends [CommandType]
    ? true
    : never
  : never;
const _resultsCover: _ResultsCover = true;
void _resultsCover;

export type ResultOf<T extends CommandType> = CommandResults[T];

/**
 * What a command may read besides the state. `newId` is the only source of a
 * new random id (UUID v7 on a device, a counter in tests), so a command stays
 * pure and a test replays it exactly; natural keys use `idFor`.
 */
export type CommandContext = {
  /** Today in Europe/Paris. */
  today: IsoDate;
  now: IsoDateTime;
  deviceId: Id;
  newId: () => Id;
};

/**
 * One record to write, distributive over its kind.
 *
 * - `data`: the whole new row (the store parses it with its kind's schema);
 *   null writes a tombstone, which keeps the record's last data until the
 *   30-day wipe (a soft delete: restore writes the row again).
 * - `deletedAt`: a tombstone that carries its own data and deletion time:
 *   only for a row already soft-deleted elsewhere (the legacy import).
 * - `zeroClock`: stamped `hlcZero(deviceId)` instead of the next clock, so
 *   any real write beats it (automatic materialization, design §5.3).
 * - `purge`: with `data: null`, a tombstone that keeps no data, as after the
 *   30-day wipe: the row is gone for good, nothing reads or restores it (the
 *   legacy hard delete: `beforePocket.set`'s replaced rows).
 */
export type RecordWrite<K extends RecordKind = RecordKind> =
  K extends RecordKind
    ? {
        kind: K;
        id: Id;
        data: DataOf<K> | null;
        deletedAt?: IsoDateTime;
        zeroClock?: true;
        purge?: true;
      }
    : never;

/** Something the screen tells the person after a write or a merge. */
export type Note =
  /** The transaction's line was deleted (here or, after a merge, elsewhere): it reads as _Hors plan_. */
  | { code: "lineGone"; transactionId: Id }
  /** The write landed in a closed month: a late change, carried into the first open month. */
  | { code: "closedMonth"; month: MonthKey }
  /** _Modifiée ailleurs, puis remplacée par cette version._ (added by the store after a superseded push). */
  | { code: "conflict"; kind: RecordKind; id: Id };

/** The refusals a command can answer, with the services' French messages. */
export type CommandErrorCode = "invalid" | "not_found" | "conflict";
const _errorCodes: CommandErrorCode extends ErrorCode ? true : never = true;
void _errorCodes;

export type CommandOutcome<R> =
  | { writes: RecordWrite[]; result: R; notes: Note[] }
  | { error: CommandErrorCode; message: string };

/** One command's rule. */
export type CommandHandler<T extends CommandType> = (
  state: LocalState,
  command: CommandOf<T>,
  ctx: CommandContext,
) => CommandOutcome<ResultOf<T>>;

/** A file's rules, one per command it owns. */
export type CommandHandlers<T extends CommandType> = {
  [K in T]: CommandHandler<K>;
};
