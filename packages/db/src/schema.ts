// The v1 data model: every table of roadmap §2.2, created in one migration.
//
// Rows read back as the domain types of @pocket/shared, field for field (see
// schema.test.ts): ids, dates and month keys are branded strings, amounts are
// integer cents (`bigint` read as a JS number), timestamps are ISO 8601 strings
// (`2026-12-08T20:14:00.000Z`). The server-only tables (`sync_ops`, and the
// local-first ones at the end) have no domain schema and use `Date` timestamps.
//
// The admin console's views (`admin.*`, migration 0012) read columns of
// `users`, `devices`, `sessions`, `pockets`, `pocket_members`, `sync_records`
// and `deletion_journal`: a migration that drops or retypes one of those
// columns must drop the view first and create it again.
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
  DEVICE_PLATFORMS,
  FREQUENCIES,
  GROUP_COLORS,
  IDENTITY_PROVIDERS,
  type Id,
  type IsoDate,
  KEY_ENVELOPE_KINDS,
  type LeftoverChoice,
  LINE_KINDS,
  MEMBER_ROLES,
  type MonthKey,
  type MonthSnapshot,
  newId,
  PENDING_TRANSFER_KINDS,
  type Reminders,
  SESSION_CLIENTS,
  type SetupStep,
  SYNC_MODES,
  type SyncResult,
  type Timestamp,
  TRANSACTION_SOURCES,
  TRANSACTION_TYPES,
} from "@pocket/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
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

// ---- local-first: accounts, devices, keys and the relay ----
//
// The tables the server keeps once the data lives on the devices (local-first
// design §5.4, §9; plan Task K1). Server-only, `Date` timestamps. The legacy
// tables above stay read-only until cleanup-docs drops them; none of them
// gains `pocket_id`. Bytes (`bytea`) read back as `Uint8Array`.

/** `bytea` as a `Uint8Array` (postgres-js reads a Buffer, which is one). */
const bytes = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  fromDriver: (value) => new Uint8Array(value),
  toDriver: (value) =>
    Buffer.from(value.buffer, value.byteOffset, value.byteLength),
});
const at = (name: string) => timestamp(name, { withTimezone: true });

export const sessionClient = pgEnum("session_client", SESSION_CLIENTS);
export const identityProvider = pgEnum("identity_provider", IDENTITY_PROVIDERS);
export const memberRole = pgEnum("member_role", MEMBER_ROLES);
export const syncMode = pgEnum("sync_mode", SYNC_MODES);
export const devicePlatform = pgEnum("device_platform", DEVICE_PLATFORMS);
export const keyEnvelopeKind = pgEnum("key_envelope_kind", KEY_ENVELOPE_KINDS);

/**
 * A person, refreshed from Google at each sign-in. No unique `email`: the
 * identity is the Google `sub`. Signing back in clears `deletion_requested_at`.
 *
 * A migration must not set a comment on this table: it holds the account
 * state's mark (apps/web/src/server/services/account-state.ts).
 */
export const users = pgTable("users", {
  ...serverRow(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  pictureUrl: text("picture_url"),
  lastSignInAt: at("last_sign_in_at").notNull().defaultNow(),
  deletionRequestedAt: at("deletion_requested_at"),
});

/** One Google account (or dev identity) = one user. */
export const identities = pgTable(
  "identities",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: identityProvider("provider").notNull(),
    /** Google's `sub`; `dev:<email>` for the dev sign-in. */
    subject: text("subject").notNull(),
    emailAtLink: text("email_at_link").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("identities_provider_subject_key").on(t.provider, t.subject),
    index("identities_user_id_idx").on(t.userId),
  ],
);

/**
 * A Pocket: the data-home facts only (design §8). `last_seq` is the relay's
 * cursor, bumped on every kept push. `pending_key_epoch` is set between a
 * rotation's begin and commit, while both epochs are kept (§6.6).
 * `home_device_id` is set when `sync_mode` is `local`.
 */
export const pockets = pgTable("pockets", {
  id: id(),
  createdAt: at("created_at").notNull().defaultNow(),
  syncMode: syncMode("sync_mode").notNull().default("cloud"),
  homeDeviceId: ref("home_device_id").references(
    (): AnyPgColumn => devices.id,
    { onDelete: "set null" },
  ),
  keyEpoch: integer("key_epoch").notNull().default(1),
  pendingKeyEpoch: integer("pending_key_epoch"),
  /**
   * SHA-256 of the current key's relay proof: a write shows the proof. Null
   * in a Pocket from before proofs until `scripts/confirm-key.ts` sets it.
   */
  keyVerifier: bytes("key_verifier"),
  /** The next key's, from the rotation's `begin` to its commit. */
  pendingKeyVerifier: bytes("pending_key_verifier"),
  /** The device that began the rotation: removing it ends the rotation. */
  pendingKeyDeviceId: ref("pending_key_device_id").references(
    (): AnyPgColumn => devices.id,
    { onDelete: "set null" },
  ),
  lastSeq: bigint("last_seq", { mode: "number" }).notNull().default(0),
});

/** At launch the code keeps one membership per user and one member per Pocket. */
export const pocketMembers = pgTable(
  "pocket_members",
  {
    pocketId: ref("pocket_id")
      .notNull()
      .references(() => pockets.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRole("role").notNull().default("owner"),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.pocketId, t.userId] }),
    index("pocket_members_user_id_idx").on(t.userId),
  ],
);

/**
 * A phone or a browser (design §5.4). Metadata only: the roster other
 * devices trust is an encrypted record. Revoking sets `revoked_at` and
 * deletes the device's sessions.
 */
export const devices = pgTable(
  "devices",
  {
    id: id(),
    pocketId: ref("pocket_id")
      .notNull()
      .references(() => pockets.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    platform: devicePlatform("platform").notNull(),
    label: text("label").notNull(),
    /** X25519, 32 bytes. */
    publicKey: bytes("public_key").notNull(),
    appVersion: text("app_version"),
    createdAt: at("created_at").notNull().defaultNow(),
    lastSeenAt: at("last_seen_at").notNull().defaultNow(),
    revokedAt: at("revoked_at"),
    /** Last pull page offered. A restore can reuse a sequence but not this receipt. */
    pullReceipt: uuid("pull_receipt"),
    /**
     * The relay `seq` this device last pulled up to (`GET sync/changes`'s
     * answer): turning sync off picks a home caught up to the relay's
     * newest row only (design §8.3 step 1).
     */
    pulledSeq: bigint("pulled_seq", { mode: "number" }).notNull().default(0),
    /**
     * Set when sync was turned off with another device as the data home:
     * this device's copy froze then. Its pushes are refused and it can't be
     * picked as the home; only a restart (`POST devices/key`), a new budget
     * on it or taking its own budget back clears it, never a pull.
     */
    stoppedAt: at("stopped_at"),
    /** Of the key this device last showed it holds (`POST devices/key`, a push). */
    keyVerifier: bytes("key_verifier"),
    /** Of the key it had when it was last the data home: it may take its budget back. */
    homeKeyVerifier: bytes("home_key_verifier"),
    /**
     * The Pocket's epoch when that home key first became its key: orders the
     * homes, so one that takes its budget back ends only the later ones.
     */
    homeKeyEpoch: integer("home_key_epoch"),
  },
  (t) => [index("devices_pocket_id_idx").on(t.pocketId)],
);

/**
 * An opaque random token held by the client; only its sha-256 is kept.
 * `device_id` is set once the session's device registers (`POST devices`).
 * The Pocket comes from the user's membership at request time.
 */
export const sessions = pgTable(
  "sessions",
  {
    ...serverRow(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: ref("device_id").references(() => devices.id, {
      onDelete: "cascade",
    }),
    /** sha-256 of the token, hex. */
    tokenHash: text("token_hash").notNull().unique(),
    client: sessionClient("client").notNull(),
    expiresAt: at("expires_at").notNull(),
    lastSeenAt: at("last_seen_at").notNull().defaultNow(),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    index("sessions_device_id_idx").on(t.deviceId),
  ],
);

/**
 * A revoked device's sessions, by token hash only (design §6.6): the device's
 * next request answers 401 `device_revoked` rather than a plain expiry, so it
 * says it was removed. Nothing here lets a request act: the session row is
 * deleted with the revoke. Kept until the session would have expired.
 */
export const revokedSessions = pgTable(
  "revoked_sessions",
  {
    /** sha-256 of the token, hex (as `sessions.token_hash`). */
    tokenHash: text("token_hash").primaryKey(),
    deviceId: ref("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    expiresAt: at("expires_at").notNull(),
  },
  (t) => [index("revoked_sessions_device_id_idx").on(t.deviceId)],
);

/** Sign-in attempts per salted IP hash, for the per-IP limit; kept 24 h. */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: id(),
    at: at("at").notNull().defaultNow(),
    ipHash: text("ip_hash").notNull(),
    ok: boolean("ok").notNull(),
  },
  (t) => [
    index("auth_attempts_ip_hash_at_idx").on(t.ipHash, t.at),
    index("auth_attempts_at_idx").on(t.at),
  ],
);

/**
 * The relay (design §5.4, §7.2): one sealed row per record, the newest by
 * HLC. The server never parses `blob`. `seq` is the Pocket's `last_seq`
 * when the row was last written; pulls page by it.
 */
export const syncRecords = pgTable(
  "sync_records",
  {
    pocketId: ref("pocket_id")
      .notNull()
      .references(() => pockets.id, { onDelete: "cascade" }),
    /** 16 bytes: `HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)[0..16]`. */
    slot: bytes("slot").notNull(),
    epoch: integer("epoch").notNull(),
    hlc: text("hlc").notNull(),
    /** The device that pushed this version; null once that device row is gone. */
    deviceId: ref("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    seq: bigint("seq", { mode: "number" }).notNull(),
    blob: bytes("blob").notNull(),
    /** `octet_length(blob)`, for the metrics (design §9.2). */
    size: integer("size").notNull(),
    updatedAt: at("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.pocketId, t.slot] }),
    index("sync_records_pocket_seq_idx").on(t.pocketId, t.seq),
    check("sync_records_size_check", sql`${t.size} = octet_length(${t.blob})`),
  ],
);

/** One incomplete encrypted upload per device. Invisible to pulls until verified. */
export const syncParts = pgTable(
  "sync_parts",
  {
    deviceId: ref("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "cascade" }),
    pocketId: ref("pocket_id")
      .notNull()
      .references(() => pockets.id, { onDelete: "cascade" }),
    upload: text("upload").notNull(),
    part: integer("part").notNull(),
    blob: bytes("blob").notNull(),
    /** An upload left unfinished is dropped after a day. */
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.part] })],
);

/** The data key wrapped by the recovery phrase, per epoch (design §6.1). */
export const keyEnvelopes = pgTable(
  "key_envelopes",
  {
    pocketId: ref("pocket_id")
      .notNull()
      .references(() => pockets.id, { onDelete: "cascade" }),
    kind: keyEnvelopeKind("kind").notNull(),
    epoch: integer("epoch").notNull(),
    blob: bytes("blob").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
    /**
     * The device that wrote it: only it replaces the envelope without a
     * precondition (`PUT keys/envelope`'s `replaces`). Null: written before
     * this column, or by a device since deleted.
     */
    writtenBy: ref("written_by").references(() => devices.id, {
      onDelete: "set null",
    }),
  },
  (t) => [primaryKey({ columns: [t.pocketId, t.kind, t.epoch] })],
);

/** A QR pairing (design §6.4): 5 minutes, approved once, read once, then deleted. */
export const pairings = pgTable("pairings", {
  id: id(),
  pocketId: ref("pocket_id")
    .notNull()
    .references(() => pockets.id, { onDelete: "cascade" }),
  createdByDevice: ref("created_by_device")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  /** The approving device's sealed handover; null until approved. */
  payload: bytes("payload"),
  expiresAt: at("expires_at").notNull(),
  createdAt: at("created_at").notNull().defaultNow(),
});

/**
 * The ids of purged users (design §16.19). No foreign key: it outlives the
 * user, and is re-applied after a restore so a dump can't bring one back.
 */
export const deletionJournal = pgTable("deletion_journal", {
  userId: ref("user_id").primaryKey(),
  purgedAt: at("purged_at").notNull(),
});
