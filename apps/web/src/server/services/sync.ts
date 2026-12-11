// POST sync (roadmap §2.4; phase 2 plan, Task S2; hardening plan, Decisions):
// the phone's queue, applied in order through the transactions service, and
// the due items' (phase 3 plan, Task A3) through the due service.
//
// - One batch at a time: the batch runs in one DB transaction that first
//   takes `pg_advisory_xact_lock(SYNC_LOCK_KEY)`, so two batches (a resend
//   after a timeout while the first still runs) never interleave.
// - Each op runs in its own savepoint with its ledger row in `sync_ops`: a
//   resent op answers its stored result and writes nothing.
// - An op that fails is answered on its own and the rest of the batch goes on:
//   - a ServiceError (validation, an unknown account or id) answers
//     `rejected` with its code and French message, recorded, except
//     `setupNotStarted` (before the start day): not recorded, so the same op
//     resent after setup is applied;
//   - a Postgres data or constraint error (classes 22 and 23) answers
//     `rejected` `conflict` (23505, 23503) or `invalid`, recorded;
//   - anything else (a deadlock, a lost connection, a bug) answers `rejected`
//     `invalid` without a ledger row, so a resend tries it again.
// - Unknown kinds and ops their schema refuses answer `invalid` without
//   reaching the service; they write nothing and aren't recorded, so the
//   same op can go through once its kind exists. `due.validate` and
//   `due.skip` go through the due service (phase 3), idempotent by op id like
//   the rest; a closed month is `conflict`. `transfer.done` (_C’est fait_,
//   phase 4) goes through the transfers service; a deleted pending transfer
//   is `not_found`. `checkIn.done` (_Terminer_, phase 6) stores the week
//   once, its first `doneAt` the time the server applies it;
//   `settings.reminders` patches the fields it carries (last write wins).
// - Automatic entries due by today are logged (`ensureAutomaticLogged`) after
//   the batch commits and before the answer: a skip or a manual expense the
//   phone queued offline on an automatic line lands first, so the server
//   doesn't log an occurrence the phone already handled (counted twice, or a
//   skipped item settled), and ops never reference an automatic row the phone
//   hasn't seen. The next bootstrap brings the entries.
// - A batch holds at most SYNC_BATCH_MAX ops (400 above).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  idSchema,
  SCHEMA_MESSAGES,
  SYNC_BATCH_MAX,
  type SyncOp,
  type SyncResponse,
  type SyncResult,
  syncOpSchema,
} from "@pocket/shared";
import { z } from "zod";
import { type DbOrTx, pgCode, ServiceError } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { markCheckInDone } from "./checkin";
import { skipDue, validateDue } from "./due";
import { patchReminders } from "./settings";
import {
  deleteTransaction,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";
import { markTransferDone } from "./transfers";

const { syncOps } = schema;

/** `reason` of the kinds the server doesn't handle yet (plan, Decisions). */
export const UNSUPPORTED = "unsupported";

/** How long a batch waits for the sync lock before failing as a 5xx. */
export const SYNC_LOCK_TIMEOUT_MS = 15_000;

/** The `pg_advisory_xact_lock` key every batch takes: one batch at a time. */
export const SYNC_LOCK_KEY = 0x706f636b; // "pock"

const SUPPORTED_KINDS = new Set<string>([
  "tx.upsert",
  "tx.delete",
  "tx.restore",
  "due.validate",
  "due.skip",
  "transfer.done",
  "checkIn.done",
  "settings.reminders",
]);

/**
 * The route's body: `syncRequestSchema` with each op checked only for its
 * `opId`, so one op the schema refuses (an older or newer phone) is rejected
 * alone instead of failing the whole batch with a 400. Capped like the
 * contract's (`SYNC_BATCH_MAX`), with the French 400 message.
 */
export const syncBatchSchema = z.object({
  ops: z
    .array(z.looseObject({ opId: idSchema }))
    .max(SYNC_BATCH_MAX, { message: SCHEMA_MESSAGES.invalidRequest }),
});

/** One op as the route hands it over: its id checked, the rest checked here. */
export type SyncOpInput = z.output<typeof syncBatchSchema>["ops"][number];

async function storedResult(db: DbOrTx, opId: Id): Promise<SyncResult | null> {
  const [row] = await db
    .select({ result: syncOps.result })
    .from(syncOps)
    .where(sql`${syncOps.opId} = ${opId}`);
  return row?.result ?? null;
}

/** When an op is applied: today in Paris, and the clock (a check-in's `doneAt`). */
type Applied = { today: IsoDate; now: Date };

async function write(
  db: DbOrTx,
  op: SyncOp,
  { today, now }: Applied,
): Promise<void> {
  if (op.kind === "tx.upsert") {
    await upsertTransaction(db, op.id, op.body, {
      today,
      clientOpId: op.opId,
    });
  } else if (op.kind === "tx.delete") {
    await deleteTransaction(db, op.id, { clientOpId: op.opId, today });
  } else if (op.kind === "tx.restore") {
    await restoreTransaction(db, op.id, { clientOpId: op.opId, today });
  } else if (op.kind === "due.validate") {
    await validateDue(db, op.body, { today, clientOpId: op.opId });
  } else if (op.kind === "transfer.done") {
    await markTransferDone(db, op.id, op.body, { today, clientOpId: op.opId });
  } else if (op.kind === "checkIn.done") {
    await markCheckInDone(db, op.body, { now });
  } else if (op.kind === "settings.reminders") {
    await patchReminders(db, op.body);
  } else {
    await skipDue(db, op.body, { today });
  }
}

/** A failed op's answer, and whether it is final (recorded) or may be retried. */
function failure(
  opId: Id,
  error: unknown,
): { result: SyncResult; record: boolean } {
  const rejected = (code: ServiceError["code"], reason: string) => ({
    opId,
    status: "rejected" as const,
    code,
    reason,
  });
  if (error instanceof ServiceError) {
    // Before the start day is a passing state: the same op goes through
    // once setup has chosen it, so it isn't recorded.
    const passing = error.message === CONFLICT_MESSAGES.setupNotStarted;
    return { result: rejected(error.code, error.message), record: !passing };
  }
  const code = pgCode(error);
  if (code === "23505" || code === "23503") {
    return {
      result: rejected("conflict", ERROR_MESSAGES.invalid),
      record: true,
    };
  }
  if (code?.startsWith("22") || code?.startsWith("23")) {
    return {
      result: rejected("invalid", ERROR_MESSAGES.invalid),
      record: true,
    };
  }
  return { result: rejected("invalid", ERROR_MESSAGES.invalid), record: false };
}

async function runOne(
  tx: DbOrTx,
  input: SyncOpInput,
  applied: Applied,
): Promise<SyncResult> {
  const rejected = (reason: string): SyncResult => ({
    opId: input.opId,
    status: "rejected",
    code: "invalid",
    reason,
  });
  if (typeof input.kind !== "string" || !SUPPORTED_KINDS.has(input.kind)) {
    return rejected(UNSUPPORTED);
  }
  const parsed = syncOpSchema.safeParse(input);
  if (!parsed.success) {
    return rejected(
      parsed.error.issues[0]?.message ?? SCHEMA_MESSAGES.invalidRequest,
    );
  }
  const op = parsed.data;

  const stored = await storedResult(tx, op.opId);
  if (stored) return stored;

  const ok: SyncResult = { opId: op.opId, status: "ok" };
  try {
    // The op's savepoint: its write and its ledger row stand or fall together.
    await tx.transaction(async (sp) => {
      await write(sp, op, applied);
      await sp.insert(syncOps).values({ opId: op.opId, result: ok });
    });
    return ok;
  } catch (error) {
    const { result, record } = failure(op.opId, error);
    if (record) await tx.insert(syncOps).values({ opId: op.opId, result });
    return result;
  }
}

/** Applies `ops` in order, one batch at a time; answers one result per op, in the same order. */
export async function runSync(
  db: Db,
  ops: readonly SyncOpInput[],
  opts: {
    today: IsoDate;
    /** The server's clock (a check-in's `doneAt`); now by default. */
    now?: Date;
    /** How long a batch waits for the one before it (tests shorten it). */
    lockTimeoutMs?: number;
  },
): Promise<SyncResponse> {
  if (ops.length > SYNC_BATCH_MAX) {
    throw new ServiceError(400, "invalid", SCHEMA_MESSAGES.invalidRequest);
  }
  const response = await applyBatch(db, ops, opts);
  // After the ops, never before: see the header (phase 3).
  await ensureAutomaticLogged(db, opts.today);
  return response;
}

async function applyBatch(
  db: Db,
  ops: readonly SyncOpInput[],
  opts: { today: IsoDate; now?: Date; lockTimeoutMs?: number },
): Promise<SyncResponse> {
  if (ops.length === 0) return { results: [] };
  const applied: Applied = { today: opts.today, now: opts.now ?? new Date() };
  const lockTimeoutMs = opts.lockTimeoutMs ?? SYNC_LOCK_TIMEOUT_MS;
  return db.transaction(async (tx) => {
    // A resend waits for the batch before it, but not forever: past the bound
    // it fails (55P03, a 5xx) and the phone backs off instead of holding a
    // pool connection. The bound covers this lock only; the ops' own row
    // locks go back to the session's setting.
    const [previous] = await tx.execute<{ value: string }>(
      sql`select current_setting('lock_timeout') as value`,
    );
    await tx.execute(
      sql`select set_config('lock_timeout', ${`${lockTimeoutMs}ms`}, true)`,
    );
    await tx.execute(sql`select pg_advisory_xact_lock(${SYNC_LOCK_KEY})`);
    await tx.execute(
      sql`select set_config('lock_timeout', ${previous?.value ?? "0"}, true)`,
    );
    const results: SyncResult[] = [];
    for (const op of ops) results.push(await runOne(tx, op, applied));
    return { results };
  });
}
