// The v1 data model: every table of roadmap §2.2, created in one migration.
//
// Rows read back as the domain types of @pocket/shared, field for field (see
// schema.test.ts): ids, dates and month keys are branded strings, amounts are
// integer cents (`bigint` read as a JS number), timestamps are ISO 8601 strings
// (`2026-12-08T20:14:00.000Z`). The server-only table (`sync_ops`) has no
// domain schema and uses `Date` timestamps.
//
// Foreign keys are `on delete restrict` (accounts, groups, and lines that feed
// or draw on a pot), except where history must outlive what it points at:
// - `transaction_tags` and `line_overrides` cascade: they belong to their row;
// - `transactions.line_id` and `carried_entries.line_id` set null: the money
//   stays, hors plan, so a line with history stays deletable;
// - every reference to a pot from `transactions` and `pending_transfers` sets
//   null: an empty pot can be deleted and its money history stays on the
//   accounts (patterns.md, Confirmations);
// - `pending_transfers.source_transaction_id` and `transfer_transaction_id`
//   set null, so purging soft-deleted transactions is never blocked.
import {
  ACCOUNT_KINDS,
  CARRIED_REASONS,
  CLOSED_MONTH_EDIT_KINDS,
  type CloseEffects,
  DEFAULT_REMINDERS,
  FREQUENCIES,
  GROUP_COLORS,
  type Id,
  type IsoDate,
  type LeftoverChoice,
  LINE_KINDS,
  type MonthKey,
  type MonthSnapshot,
  newId,
  PENDING_TRANSFER_KINDS,
  type Reminders,
  type SetupStep,
  type SyncResult,
  type Timestamp,
  TRANSACTION_SOURCES,
  TRANSACTION_TYPES,
} from "@pocket/shared";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---- column helpers ----

/** `timestamptz` read and written as an ISO 8601 string in UTC. */
const isoTimestamp = customType<{ data: Timestamp; driverData: string }>({
  dataType: () => "timestamp with time zone",
  fromDriver: (value) => new Date(value).toISOString(),
  toDriver: (value) => value,
});

const nowIso = () => new Date().toISOString();

/** UUID v7: from the client or server (`newId()`), or Postgres 18's `uuidv7()` for raw SQL. */
const id = () =>
  uuid("id")
    .$type<Id>()
    .primaryKey()
    .default(sql`uuidv7()`)
    .$defaultFn(() => newId());
const ref = (name: string) => uuid(name).$type<Id>();
const cents = (name: string) => bigint(name, { mode: "number" });
const isoDate = (name: string) =>
  date(name, { mode: "string" }).$type<IsoDate>();
const monthKey = (name: string) => text(name).$type<MonthKey>();

/** id, created_at, updated_at: every domain table. */
const row = () => ({
  id: id(),
  createdAt: isoTimestamp("created_at").notNull().default(sql`now()`),
  updatedAt: isoTimestamp("updated_at")
    .notNull()
    .default(sql`now()`)
    .$onUpdate(nowIso),
});
const archivedAt = () => isoTimestamp("archived_at");

/** id, created_at, updated_at with `Date` timestamps: server-only tables. */
const serverRow = () => ({
  id: id(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ---- enums ----

export const accountKind = pgEnum("account_kind", ACCOUNT_KINDS);
export const groupColor = pgEnum("group_color", GROUP_COLORS);
export const lineKind = pgEnum("line_kind", LINE_KINDS);
export const frequency = pgEnum("frequency", FREQUENCIES);
export const transactionType = pgEnum("transaction_type", TRANSACTION_TYPES);
export const transactionSource = pgEnum(
  "transaction_source",
  TRANSACTION_SOURCES,
);
export const pendingTransferKind = pgEnum(
  "pending_transfer_kind",
  PENDING_TRANSFER_KINDS,
);
export const carriedReason = pgEnum("carried_reason", CARRIED_REASONS);
export const closedMonthEditKind = pgEnum(
  "closed_month_edit_kind",
  CLOSED_MONTH_EDIT_KINDS,
);

// ---- settings and the calendar ----

export const accounts = pgTable("accounts", {
  ...row(),
  name: text("name").notNull(),
  kind: accountKind("kind").notNull(),
  /** The balance on `starting_date`. For a loan: what is still owed. */
  startingBalance: cents("starting_balance").notNull(),
  startingDate: isoDate("starting_date").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: archivedAt(),
  /** The last day the balance was checked against the bank (_Vérifié le_). */
  checkedOn: isoDate("checked_on"),
});

/** One row only (the unique index on a constant enforces it). */
export const settings = pgTable(
  "settings",
  {
    ...row(),
    defaultAccountId: ref("default_account_id").references(() => accounts.id, {
      onDelete: "restrict",
    }),
    reminders: jsonb("reminders")
      .$type<Reminders>()
      .notNull()
      .default(DEFAULT_REMINDERS),
    /** The first unfinished setup step; null once done (or before it starts). */
    setupStep: text("setup_step").$type<SetupStep>(),
    setupDoneAt: isoTimestamp("setup_done_at"),
  },
  () => [uniqueIndex("settings_singleton").on(sql`(true)`)],
);

export const monthStartRules = pgTable(
  "month_start_rules",
  {
    ...row(),
    fromMonth: monthKey("from_month").notNull().unique(),
    startDay: integer("start_day").notNull(),
  },
  (t) => [
    check(
      "month_start_rules_start_day_check",
      sql`${t.startDay} between 1 and 31`,
    ),
  ],
);

// ---- money places ----

export const pots = pgTable("pots", {
  ...row(),
  /** The savings account the pot lives in. */
  accountId: ref("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
  startingBalance: cents("starting_balance").notNull(),
  targetAmount: cents("target_amount"),
  targetMonth: monthKey("target_month"),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: archivedAt(),
});

// ---- the plan ----

export const groups = pgTable("groups", {
  ...row(),
  name: text("name").notNull(),
  icon: text("icon").notNull(),
  /** Not unique: Prêts shares Ardoise. */
  color: groupColor("color").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  archivedAt: archivedAt(),
});

export const lines = pgTable(
  "lines",
  {
    ...row(),
    groupId: ref("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    kind: lineKind("kind").notNull(),
    /** Per occurrence; per week for a weekly line. */
    amount: cents("amount").notNull(),
    frequency: frequency("frequency").notNull(),
    /** Weekly lines only: ISO weekday 1 Monday … 7 Sunday; null = days ÷ 7. */
    weekDay: integer("week_day"),
    /** First occurrence; the month of a `once` line. */
    anchorMonth: monthKey("anchor_month"),
    /** Required for income, bills and savings (checked by the zod schema). */
    dueDay: integer("due_day"),
    startMonth: monthKey("start_month").notNull(),
    endMonth: monthKey("end_month"),
    automatic: boolean("automatic").notNull().default(false),
    subscription: boolean("subscription").notNull().default(false),
    rollover: boolean("rollover").notNull().default(false),
    defaultAccountId: ref("default_account_id").references(() => accounts.id, {
      onDelete: "restrict",
    }),
    /** Savings line: the pot it feeds. */
    potId: ref("pot_id").references(() => pots.id, { onDelete: "restrict" }),
    /** Set-aside bill: the pot that pays it. */
    paidFromPotId: ref("paid_from_pot_id").references(() => pots.id, {
      onDelete: "restrict",
    }),
    /** Loan payment line: the loan account it pays down. */
    loanAccountId: ref("loan_account_id").references(() => accounts.id, {
      onDelete: "restrict",
    }),
    instalmentTotal: cents("instalment_total"),
    instalmentCount: integer("instalment_count"),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: archivedAt(),
  },
  (t) => [
    index("lines_group_id_idx").on(t.groupId),
    check("lines_amount_check", sql`${t.amount} > 0`),
    check("lines_due_day_check", sql`${t.dueDay} between 1 and 31`),
    check("lines_week_day_check", sql`${t.weekDay} between 1 and 7`),
  ],
);

/**
 * A different amount for one budget month. Replaces the planned amount; on a
 * weekly line it is an extra on top of its month base (`weeklyBase`). Skip = 0.
 */
export const lineOverrides = pgTable(
  "line_overrides",
  {
    ...row(),
    lineId: ref("line_id")
      .notNull()
      .references(() => lines.id, { onDelete: "cascade" }),
    month: monthKey("month").notNull(),
    amount: cents("amount").notNull(),
  },
  (t) => [uniqueIndex("line_overrides_line_month_key").on(t.lineId, t.month)],
);

// ---- what happened ----

export const transactions = pgTable(
  "transactions",
  {
    ...row(),
    type: transactionType("type").notNull(),
    /** More than 0, the sign comes from the type; an adjustment is signed. */
    amount: cents("amount").notNull(),
    date: isoDate("date").notNull(),
    countsFor: monthKey("counts_for"),
    accountId: ref("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    potId: ref("pot_id").references(() => pots.id, { onDelete: "set null" }),
    toAccountId: ref("to_account_id").references(() => accounts.id, {
      onDelete: "restrict",
    }),
    toPotId: ref("to_pot_id").references(() => pots.id, {
      onDelete: "set null",
    }),
    lineId: ref("line_id").references(() => lines.id, { onDelete: "set null" }),
    description: text("description"),
    /** An expense with no line: its own title and emoji (owner round). */
    name: text("name"),
    emoji: text("emoji"),
    paidFromPotId: ref("paid_from_pot_id").references(() => pots.id, {
      onDelete: "set null",
    }),
    /** Before-Pocket entry: counts in the budget, never in a balance. */
    beforePocket: boolean("before_pocket").notNull().default(false),
    source: transactionSource("source").notNull().default("manual"),
    /** Automatic and due entries: the month of the occurrence it settles. */
    occurrenceMonth: monthKey("occurrence_month"),
    /** Soft delete; purged after 30 days. */
    deletedAt: isoTimestamp("deleted_at"),
    clientOpId: ref("client_op_id"),
  },
  (t) => [
    // Exactly one live automatic entry per line and month, even when two
    // clients materialize at once.
    uniqueIndex("transactions_automatic_occurrence_key")
      .on(t.lineId, t.occurrenceMonth)
      .where(sql`${t.source} = 'automatic' and ${t.deletedAt} is null`),
    index("transactions_date_idx").on(t.date),
    index("transactions_account_id_idx").on(t.accountId),
    index("transactions_line_id_idx").on(t.lineId),
    check(
      "transactions_amount_check",
      sql`(${t.type} = 'adjustment' and ${t.amount} <> 0) or ${t.amount} > 0`,
    ),
  ],
);

export const tags = pgTable(
  "tags",
  {
    ...row(),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("tags_name_lower_key").on(sql`lower(${t.name})`)],
);

export const transactionTags = pgTable(
  "transaction_tags",
  {
    transactionId: ref("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    tagId: ref("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    createdAt: isoTimestamp("created_at").notNull().default(sql`now()`),
    updatedAt: isoTimestamp("updated_at")
      .notNull()
      .default(sql`now()`)
      .$onUpdate(nowIso),
  },
  (t) => [
    primaryKey({ columns: [t.transactionId, t.tagId] }),
    index("transaction_tags_tag_id_idx").on(t.tagId),
  ],
);

/** _C’est fait_ creates the transfer transaction and sets `done_at`. */
export const pendingTransfers = pgTable(
  "pending_transfers",
  {
    ...row(),
    kind: pendingTransferKind("kind").notNull(),
    fromAccountId: ref("from_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    fromPotId: ref("from_pot_id").references(() => pots.id, {
      onDelete: "set null",
    }),
    toAccountId: ref("to_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    toPotId: ref("to_pot_id").references(() => pots.id, {
      onDelete: "set null",
    }),
    amount: cents("amount").notNull(),
    sourceTransactionId: ref("source_transaction_id").references(
      () => transactions.id,
      { onDelete: "set null" },
    ),
    sourceMonth: monthKey("source_month"),
    doneAt: isoTimestamp("done_at"),
    transferTransactionId: ref("transfer_transaction_id").references(
      () => transactions.id,
      { onDelete: "set null" },
    ),
    /** Soft delete: _Supprimer_ (with undo), or its pot-paid expense deleted. */
    deletedAt: isoTimestamp("deleted_at"),
  },
  (t) => [check("pending_transfers_amount_check", sql`${t.amount} > 0`)],
);

// ---- closing months ----

/** Budget-only: moves left to spend between months, never touches a balance. */
export const carriedEntries = pgTable(
  "carried_entries",
  {
    ...row(),
    intoMonth: monthKey("into_month").notNull(),
    /** Signed. */
    amount: cents("amount").notNull(),
    reason: carriedReason("reason").notNull(),
    fromMonth: monthKey("from_month").notNull(),
    /** Set null when the line is deleted: the carried amount stays in the budget. */
    lineId: ref("line_id").references(() => lines.id, { onDelete: "set null" }),
  },
  (t) => [
    index("carried_entries_into_month_idx").on(t.intoMonth),
    // One late-change carry per closed month and open month, upserted to the
    // month's net after every write into it (Phase 5 plan, Late changes).
    uniqueIndex("carried_entries_late_change_key")
      .on(t.fromMonth, t.intoMonth)
      .where(sql`${t.reason} = 'lateChange'`),
  ],
);

export const monthCloses = pgTable("month_closes", {
  ...row(),
  month: monthKey("month").notNull().unique(),
  closedAt: isoTimestamp("closed_at").notNull(),
  reopenedAt: isoTimestamp("reopened_at"),
  /** Null when the leftover was 0. */
  leftoverChoice: jsonb("leftover_choice").$type<LeftoverChoice>(),
  snapshot: jsonb("snapshot").$type<MonthSnapshot>().notNull(),
  /** What the close skipped and archived, undone by a reopen. */
  effects: jsonb("effects")
    .$type<CloseEffects>()
    .notNull()
    .default(
      sql`'{"skippedLineIds":[],"archivedLineIds":[],"archivedAccountIds":[]}'::jsonb`,
    ),
});

/**
 * One write into a closed month (Phase 6): lets _Ajoutée après clôture_ list an
 * operation that left the month. Written beside `carryLateChanges`; a reopen
 * deletes the month's rows.
 */
export const closedMonthEdits = pgTable(
  "closed_month_edits",
  {
    ...row(),
    month: monthKey("month").notNull(),
    /** Set null when the transaction is purged: the edit happened all the same. */
    transactionId: ref("transaction_id").references(() => transactions.id, {
      onDelete: "set null",
    }),
    kind: closedMonthEditKind("kind").notNull(),
  },
  (t) => [index("closed_month_edits_month_idx").on(t.month)],
);

// ---- habits ----

/** A week's check-in marked done (Phase 6). One row per week, its Monday. */
export const checkIns = pgTable("check_ins", {
  ...row(),
  week: isoDate("week").notNull().unique(),
  doneAt: isoTimestamp("done_at").notNull(),
});

// ---- server-only ----

/** Idempotency ledger for /api/sync: a replayed op gets its first result back. */
export const syncOps = pgTable("sync_ops", {
  ...serverRow(),
  opId: ref("op_id").notNull().unique(),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  result: jsonb("result").$type<SyncResult>().notNull(),
});
