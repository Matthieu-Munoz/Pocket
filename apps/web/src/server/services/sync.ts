// POST sync (roadmap §2.4; phase 2 plan, Task S2 and Decisions after wave 2a):
// the phone's queue, applied in order through the transactions service.
//
// - Each op runs in its own DB transaction, which also records its opId and
//   result in `sync_ops`: a resent op (a batch retried after a timeout)
//   answers its stored result and writes nothing. Two identical batches at
//   once race to that insert; the loser's unique violation on
//   `sync_ops.op_id` rolls its write back and it answers the winner's result.
// - A rejected op (validation, an unknown account or id) answers `rejected`
//   with its error code and French message, and the next ops still run.
//   `tx.delete` of an id the server doesn't have answers `not_found`.
// - Kinds not implemented yet (`due.validate`, `due.skip`, `transfer.done`),
//   unknown kinds and ops their schema refuses answer `invalid` without
//   reaching the service; they write nothing and aren't recorded, so the same
//   op can go through once its kind exists.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type Id,
  type IsoDate,
  idSchema,
  SCHEMA_MESSAGES,
  type SyncOp,
  type SyncResponse,
  type SyncResult,
  syncOpSchema,
} from "@pocket/shared";
import { z } from "zod";
import { ServiceError } from "@/server/api";
import { isUniqueViolation } from "./create-once";
import {
  deleteTransaction,
  restoreTransaction,
  upsertTransaction,
} from "./transactions";

const { syncOps } = schema;

/** `reason` of the kinds the server doesn't handle yet (plan, Decisions). */
export const UNSUPPORTED = "unsupported";

const SUPPORTED_KINDS = new Set<string>([
  "tx.upsert",
  "tx.delete",
  "tx.restore",
]);

/**
 * The route's body: `syncRequestSchema` with each op checked only for its
 * `opId`, so one op the schema refuses (an older or newer phone) is rejected
 * alone instead of failing the whole batch with a 400.
 */
export const syncBatchSchema = z.object({
  ops: z.array(z.looseObject({ opId: idSchema })),
});

/** One op as the route hands it over: its id checked, the rest checked here. */
export type SyncOpInput = z.output<typeof syncBatchSchema>["ops"][number];

type TxOp = Extract<SyncOp, { kind: "tx.upsert" | "tx.delete" | "tx.restore" }>;

async function storedResult(db: Db, opId: Id): Promise<SyncResult | null> {
  const [row] = await db
    .select({ result: syncOps.result })
    .from(syncOps)
    .where(sql`${syncOps.opId} = ${opId}`);
  return row?.result ?? null;
}

/** The op's write and its ledger row, in one DB transaction. */
async function apply(db: Db, op: TxOp, today: IsoDate): Promise<SyncResult> {
  return db.transaction(async (tx) => {
    let result: SyncResult;
    try {
      // Each service write runs in a savepoint: a rejected one rolls back alone.
      if (op.kind === "tx.upsert") {
        await upsertTransaction(tx, op.id, op.body, {
          today,
          clientOpId: op.opId,
        });
      } else if (op.kind === "tx.delete") {
        await deleteTransaction(tx, op.id, { clientOpId: op.opId });
      } else {
        await restoreTransaction(tx, op.id, { clientOpId: op.opId });
      }
      result = { opId: op.opId, status: "ok" };
    } catch (error) {
      if (!(error instanceof ServiceError)) throw error;
      result = {
        opId: op.opId,
        status: "rejected",
        code: error.code,
        reason: error.message,
      };
    }
    await tx.insert(syncOps).values({ opId: op.opId, result });
    return result;
  });
}

async function runOne(
  db: Db,
  input: SyncOpInput,
  today: IsoDate,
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
  const op = parsed.data as TxOp;

  const stored = await storedResult(db, op.opId);
  if (stored) return stored;
  try {
    return await apply(db, op, today);
  } catch (error) {
    if (!isUniqueViolation(error, "sync_ops_op_id_unique")) throw error;
    // The same op, sent at the same time, got there first.
    const winner = await storedResult(db, op.opId);
    if (!winner) throw error;
    return winner;
  }
}

/** Applies `ops` in order; answers one result per op, in the same order. */
export async function runSync(
  db: Db,
  ops: readonly SyncOpInput[],
  opts: { today: IsoDate },
): Promise<SyncResponse> {
  const results: SyncResult[] = [];
  for (const op of ops) results.push(await runOne(db, op, opts.today));
  return { results };
}
