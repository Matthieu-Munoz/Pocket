// What a store under a new key starts from (devices.md § Key rotation): the
// old store's own rows, sealed again under the new key. The new store is
// never opened empty: what this device could read, it still reads, whatever
// the relay holds by then; its first pull merges the relay's rows into it.
import { openRecord, sealRecord, slotOf } from "../crypto/envelope";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import type { Id } from "../domain/primitives";
import { compareHlc } from "./hlc";
import type {
  CarriedRows,
  QuarantinedRow,
  RawRecord,
  RecordKind,
  SealedRow,
  StoreCommit,
  StoreMeta,
} from "./types";

export type StoreSeed = {
  epoch: number;
  rows: SealedRow[];
  quarantine: QuarantinedRow[];
  /** Of `rows`, the edits the relay hasn't taken: still to push. */
  outbox: SealedRow[];
  meta: StoreMeta;
};

/** A record sealed under `keys` in its own slot, under its own clock. */
export async function sealRaw(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  record: RawRecord,
): Promise<SealedRow> {
  const { kind, id, hlc } = record;
  const slot = await slotOf(p, keys, kind as RecordKind, id);
  const blob = await sealRecord(p, keys, { pocketId, slot, hlc }, record);
  return { slot, epoch: keys.epoch, hlc, blob };
}

/**
 * Everything `carried` holds, under `keys`. Every row is opened again and
 * compared before it is handed over: one that doesn't come back as it was
 * throws, and the old store stays. The records of `unsent` (`kind:id`) wait
 * in the new store's outbox.
 */
export async function sealSeed(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  carried: CarriedRows,
  unsent: ReadonlySet<string> = new Set(),
): Promise<StoreSeed> {
  const seal = async (record: RawRecord): Promise<SealedRow> => {
    const row = await sealRaw(p, keys, pocketId, record);
    const { slot, hlc } = row;
    const back = await openRecord(p, keys, { pocketId, slot, hlc }, row.blob);
    if (JSON.stringify(back) !== JSON.stringify(record))
      throw new Error("seed: a record can't be carried over");
    return row;
  };
  const rows = await Promise.all(carried.records.map(seal));
  const aside = await Promise.all(
    carried.aside.map(async ({ record, reason }) => ({
      ...(await seal(record)),
      reason,
    })),
  );
  const { meta } = carried;
  const {
    pullReceipt: _receipt,
    pushed: _pushed,
    unreadRows: _unread,
    ...kept
  } = meta;
  return {
    epoch: keys.epoch,
    rows,
    quarantine: [...aside, ...carried.unread],
    outbox: rows.filter((_, i) => {
      const r = carried.records[i];
      return r !== undefined && unsent.has(`${r.kind}:${r.id}`);
    }),
    meta: {
      ...kept,
      epoch: keys.epoch,
      lastHlc: rows.reduce(
        (last, row) => (compareHlc(row.hlc, last) > 0 ? row.hlc : last),
        meta.lastHlc,
      ),
      // The relay's rows of the new epoch are still to pull, from the start.
      lastPulledAt: null,
      pulledOnce: meta.pulledOnce === true || meta.lastPulledAt !== null,
    },
  };
}

/**
 * The one write that fills the new store. The platform empties every table
 * of the old store and writes this in the same transaction, so a kill leaves
 * one store or the other, whole.
 */
export function seedCommit(
  seed: StoreSeed,
): Required<
  Pick<StoreCommit, "put" | "outboxPut" | "quarantinePut" | "cursor" | "meta">
> {
  return {
    put: seed.rows,
    outboxPut: seed.outbox,
    quarantinePut: seed.quarantine,
    cursor: 0,
    meta: seed.meta,
  };
}
