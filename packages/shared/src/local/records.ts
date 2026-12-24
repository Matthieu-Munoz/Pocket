// Each record kind's data schema and version (local-first plan, Task K1;
// design §5.2). Orchestrator-owned: a lane that needs a change asks.
//
// The data of a record is the domain row as the domain schemas define it,
// with two changes: `transaction.tags` holds tag record ids (the folded
// `transaction_tags`), and the two kinds with no table, `device` and `meta`,
// get their own schemas here. Fields are only ever added, with a default
// (design §7.6); a breaking change bumps the kind's `RECORD_VERSION` and
// ships a data migration command.
import { z } from "zod";
import { devicePlatformSchema } from "../api/devices";
import { publicKeySchema } from "../api/relay";
import { accountSchema } from "../domain/accounts";
import { hasNoNul, NO_NUL, rowFields, timestampSchema } from "../domain/common";
import { groupSchema } from "../domain/groups";
import {
  checkInSchema,
  closedMonthEditSchema,
  unplannedKeptSchema,
} from "../domain/habits";
import { lineOverrideSchema, lineSchema } from "../domain/lines";
import {
  carriedEntrySchema,
  firstMonthSchema,
  monthCloseSchema,
} from "../domain/months";
import { potSchema } from "../domain/pots";
import { idSchema } from "../domain/primitives";
import { monthStartRuleRowSchema, settingsSchema } from "../domain/settings";
import { tagSchema, transactionSchema } from "../domain/transactions";
import { pendingTransferSchema } from "../domain/transfers";
import { originOf } from "./hlc";
import { type LocalRecord, RECORD_KINDS, type RecordKind } from "./types";

/** `Hlc`'s shape (`local/types.ts`): 13-digit millis, 4 hex digits, a device id. */
export const hlcSchema = z
  .string()
  .regex(
    /^\d{13}-[0-9a-f]{4}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  );

// One definition each, shared with the wire contracts (`api/devices.ts`,
// `api/relay.ts`): the package index re-exports both modules.
export {
  DEVICE_PLATFORMS,
  type DevicePlatform,
  devicePlatformSchema,
} from "../api/devices";
export { publicKeySchema } from "../api/relay";

/**
 * The encrypted device roster, one record per device (`id` = the device's
 * id, as the server's `devices.id`). Rotation wraps the next data key to
 * these public keys, never to the server's copy, which it could forge
 * (design §6.6).
 */
export const deviceRecordSchema = z.object({
  ...rowFields,
  platform: devicePlatformSchema,
  /** _Pixel 8_, _Navigateur Firefox_; editable. */
  label: z.string().refine(hasNoNul, NO_NUL).trim().min(1).max(80),
  /** The device's X25519 public key. */
  publicKey: publicKeySchema,
  /** Set by _Retirer cet appareil_. */
  revokedAt: timestampSchema.nullable(),
});
export type DeviceRecord = z.infer<typeof deviceRecordSchema>;

/**
 * The Pocket's own record, `idFor("meta", [])`: written by the first device
 * with the data key, and the known record a newly paired device decrypts to
 * check the key it received (design §6.4).
 */
export const metaRecordSchema = z.object({
  ...rowFields,
  pocketId: idSchema,
  /** The device that made the data key. */
  createdByDeviceId: idSchema,
});
export type MetaRecord = z.infer<typeof metaRecordSchema>;

/** A transaction as a record: `tags` are tag record ids, not names. */
export const transactionRecordSchema = transactionSchema.extend({
  tags: z.array(idSchema).default([]),
});
export type TransactionRecord = z.infer<typeof transactionRecordSchema>;

/** Each kind's data schema, parsed on write and on read. */
export const recordSchemas = {
  /** The singleton, `idFor("settings", [])`. */
  settings: settingsSchema,
  /** `idFor("monthStartRule", [fromMonth])`. */
  monthStartRule: monthStartRuleRowSchema,
  account: accountSchema,
  pot: potSchema,
  group: groupSchema,
  line: lineSchema,
  /** `idFor("lineOverride", [lineId, month])`. */
  lineOverride: lineOverrideSchema,
  /** An automatic entry: `idFor("transaction", [lineId, occurrenceMonth])`, zero clock. */
  transaction: transactionRecordSchema,
  /** `idFor("tag", [name])` (the name folded: NFC, lowercase, accents kept). */
  tag: tagSchema,
  /** Random ids (no unique key). */
  pendingTransfer: pendingTransferSchema,
  /** A close's rollover and leftover carries: `idFor("carriedEntry", [month, lineId | "leftover"])`. */
  carriedEntry: carriedEntrySchema,
  /** `idFor("monthClose", [month])`; `lateChangesIn` frozen at close. */
  monthClose: monthCloseSchema,
  /** Random ids: an append-only log, one record per write (plan, Checked at kick-off point 1). */
  closedMonthEdit: closedMonthEditSchema,
  /** `idFor("checkIn", [week])`. */
  checkIn: checkInSchema,
  device: deviceRecordSchema,
  meta: metaRecordSchema,
  /** The singleton, `idFor("firstMonth", [])`: what the first month starts from (owner round 4). */
  firstMonth: firstMonthSchema,
  /** `idFor("unplannedKept", [transactionId])`: _Laisser hors plan_, remembered (D14). */
  unplannedKept: unplannedKeptSchema,
} as const satisfies Record<RecordKind, z.ZodType>;

/** A record kind's data, as its schema outputs it (defaults applied). */
export type DataOf<K extends RecordKind> = z.output<(typeof recordSchemas)[K]>;

/** The record schema version this app writes, per kind. */
export const RECORD_VERSION = {
  settings: 1,
  monthStartRule: 1,
  account: 1,
  pot: 1,
  group: 1,
  line: 1,
  lineOverride: 1,
  transaction: 1,
  tag: 1,
  pendingTransfer: 1,
  carriedEntry: 1,
  monthClose: 1,
  closedMonthEdit: 1,
  checkIn: 1,
  device: 1,
  meta: 1,
  firstMonth: 1,
  unplannedKept: 1,
} as const satisfies Record<RecordKind, number>;

/**
 * Raised when a schema takes fewer values than before (2: the budget's years
 * and 120 instalments at most): a snapshot from before is rebuilt once, so a
 * value now refused is set aside from it as from the journal.
 */
export const RECORD_CHECKS = 2;

/**
 * Every kind's version as one string, `settings:1,monthStartRule:1,…` in
 * `RECORD_KINDS` order, then `checks:2` (`RECORD_CHECKS`): a snapshot written under other versions is rebuilt
 * from the journal (`SealedSnapshot.recordVersions`).
 */
export function recordVersionsKey(): string {
  return [
    ...RECORD_KINDS.map((k) => `${k}:${RECORD_VERSION[k]}`),
    `checks:${RECORD_CHECKS}`,
  ].join(",");
}

const isRecordKind = (kind: string): kind is RecordKind =>
  (RECORD_KINDS as readonly string[]).includes(kind);

/** The record around the data, before the kind's own schema. */
export const recordEnvelopeSchema = z.object({
  kind: z.string(),
  id: idSchema,
  v: z.int().min(1),
  hlc: hlcSchema,
  origin: hlcSchema.optional(),
  potOrder: z
    .string()
    .regex(/^\d{13}-[0-9a-f]{4}$/)
    .optional(),
  deletedAt: timestampSchema.nullable(),
  data: z.unknown(),
});

export type ParsedRecord =
  | { ok: true; record: LocalRecord }
  | { ok: false; reason: "schema" | "version" };

/**
 * A decrypted or written record, checked (design §5.2): an unknown kind or a
 * `v` above `RECORD_VERSION` is `version` (a newer app wrote it); a bad
 * envelope, data failing its kind's schema, data whose `id` isn't the
 * record's, or no data on a live record is `schema`. Both go to quarantine,
 * never dropped. An older `v` parses with today's schema (fields are only
 * added with defaults). The record returned carries the parsed data.
 */
export function parseRecord(input: unknown): ParsedRecord {
  const envelope = recordEnvelopeSchema.safeParse(input);
  if (!envelope.success) return { ok: false, reason: "schema" };
  const { kind, id, v, hlc, origin, deletedAt, data } = envelope.data;
  const clock = origin ? { hlc, origin } : { hlc };
  if (!isRecordKind(kind) || v > RECORD_VERSION[kind]) {
    return { ok: false, reason: "version" };
  }
  if (data === null) {
    if (deletedAt === null) return { ok: false, reason: "schema" };
    return {
      ok: true,
      record: { kind, id, v, ...clock, deletedAt, data: null } as LocalRecord,
    };
  }
  const parsed = recordSchemas[kind].safeParse(data);
  if (!parsed.success || parsed.data.id !== id) {
    return { ok: false, reason: "schema" };
  }
  return {
    ok: true,
    record: {
      kind,
      id,
      v,
      ...clock,
      deletedAt,
      data: parsed.data,
      ...(kind === "transaction" && envelope.data.potOrder
        ? { potOrder: envelope.data.potOrder }
        : {}),
    } as LocalRecord,
  };
}

/**
 * A revision replaces its clock. Keep the original posting order on the
 * first edit so a renamed deposit cannot fund an earlier shortfall. No
 * device identity is needed: truly concurrent movements tie by row id.
 * Older edits without an initial clock retain their creation-time fallback.
 */
export function potOrderOf(record?: LocalRecord | null): string | undefined {
  if (record?.kind !== "transaction" || !record.data) return;
  const row = record.data;
  if (!row.potId && !row.toPotId) return;
  if (record.potOrder) return record.potOrder;
  if (
    row.createdAt === row.updatedAt &&
    !originOf(record).startsWith("0000000000000")
  )
    return originOf(record).slice(0, 18);
  const at = Date.parse(row.createdAt);
  return at >= 0 && at < 1e13
    ? `${String(at).padStart(13, "0")}-0000`
    : undefined;
}
