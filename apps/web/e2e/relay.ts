// The test's Pocket as the relay holds it, for specs that read or write
// rows themselves (local-first plan, wave LC): the server keeps only sealed
// records, so a spec opens them with the test key (`relayState`) and writes
// by running a command over them and sealing what it writes, as another
// device would push it (`relayRun`, `relayWrite`). A browser sees those
// writes when its store next pulls (a page opened after them does).
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import {
  type CommandInput,
  type CommandType,
  deriveKeys,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  openRecord,
  type PocketKeys,
  parseRecord,
  type RecordWrite,
  type ResultOf,
  runCommand,
  sealRecord,
  slotOf,
  webCryptoProvider,
} from "@pocket/shared";
import { stateFromRecords } from "@pocket/shared/fixtures/state-from-world";
import { applyWrites } from "../../../packages/shared/src/views/testing";
import { pocketOf, waitForPush } from "./store";
import { E2E_DATA_KEY } from "./world";

/** The device a spec's own writes come from (not a row: the relay's `device_id` is null). */
const SPEC_DEVICE = "01939a00-0000-7000-8000-00000000e2ed" as Id;
const provider = () => webCryptoProvider(globalThis.crypto);

type Held = {
  keys: PocketKeys;
  records: Map<string, LocalRecord>;
};

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is unset: ask for `server` first");
  return url;
}

async function load(pocketId: Id): Promise<Held> {
  const db = createDb(databaseUrl());
  try {
    const [pocket] = await db
      .select({ epoch: schema.pockets.keyEpoch })
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    if (!pocket) throw new Error(`relay: no Pocket ${pocketId}`);
    const p = provider();
    const keys = await deriveKeys(p, E2E_DATA_KEY, pocket.epoch);
    const rows = await db
      .select()
      .from(schema.syncRecords)
      .where(sql`${schema.syncRecords.pocketId} = ${pocketId}`);
    const records = new Map<string, LocalRecord>();
    for (const row of rows) {
      const opened = await openRecord(
        p,
        keys,
        { pocketId, slot: row.slot, hlc: row.hlc },
        row.blob,
      );
      const parsed = parseRecord(opened);
      if (!parsed.ok)
        throw new Error(`relay: a record fails (${parsed.reason})`);
      records.set(`${parsed.record.kind}:${parsed.record.id}`, parsed.record);
    }
    return { keys, records };
  } finally {
    await db.$client.end();
  }
}

/**
 * The Pocket's records as the relay holds them, once `page` (the test's,
 * whose Pocket it reads) has sent what it wrote.
 */
export async function relayState(
  page: Page,
  pocketId = pocketOf(page) as Id,
): Promise<LocalState> {
  await waitForPush(page, pocketId);
  return stateFromRecords([...(await load(pocketId)).records.values()]);
}

let tick = 0;
const clock = () =>
  `${String(Date.now()).padStart(13, "0")}-${String(++tick % 10_000).padStart(4, "0")}-${SPEC_DEVICE}`;

/** Seals `changed` and puts each in its slot, newest version, next seqs. */
async function push(
  pocketId: Id,
  keys: PocketKeys,
  changed: readonly LocalRecord[],
): Promise<void> {
  const p = provider();
  const db = createDb(databaseUrl());
  try {
    await db.transaction(async (tx) => {
      const [pocket] = await tx
        .select({ lastSeq: schema.pockets.lastSeq })
        .from(schema.pockets)
        .where(sql`${schema.pockets.id} = ${pocketId}`)
        .for("update");
      let seq = pocket?.lastSeq ?? 0;
      for (const record of changed) {
        const slot = await slotOf(p, keys, record.kind, record.id);
        const blob = await sealRecord(
          p,
          keys,
          { pocketId, slot, hlc: record.hlc },
          record,
        );
        const row = {
          pocketId,
          slot,
          epoch: keys.epoch,
          hlc: record.hlc,
          deviceId: null,
          seq: ++seq,
          blob,
          size: blob.length,
        };
        await tx
          .insert(schema.syncRecords)
          .values(row)
          .onConflictDoUpdate({
            target: [schema.syncRecords.pocketId, schema.syncRecords.slot],
            set: {
              epoch: row.epoch,
              hlc: row.hlc,
              deviceId: null,
              seq: row.seq,
              blob,
              size: row.size,
            },
          });
      }
      await tx
        .update(schema.pockets)
        .set({ lastSeq: seq })
        .where(sql`${schema.pockets.id} = ${pocketId}`);
    });
  } finally {
    await db.$client.end();
  }
}

/** Applies `writes` as a device would and pushes them to the relay. */
async function writeAll(
  pocketId: Id,
  held: Held,
  writes: readonly RecordWrite[],
): Promise<void> {
  const before = new Map(held.records);
  const now = new Date().toISOString();
  applyWrites(held.records, writes, { now, deviceId: SPEC_DEVICE }, clock);
  const changed = [...held.records].flatMap(([key, record]) =>
    before.get(key) === record ? [] : [record],
  );
  await push(pocketId, held.keys, changed);
}

/**
 * Runs a command on the relay's copy of the Pocket and pushes what it
 * writes, as another device would, in the Pocket the test's `page` opens;
 * `page` first sends what it wrote. Throws on a refusal.
 */
export async function relayRun<T extends CommandType>(
  page: Page,
  command: Extract<CommandInput, { type: T }>,
  today: IsoDate = "2026-12-10" as IsoDate,
  pocketId = pocketOf(page) as Id,
): Promise<ResultOf<T>> {
  await waitForPush(page, pocketId);
  const held = await load(pocketId);
  const outcome = runCommand(
    stateFromRecords([...held.records.values()]),
    command,
    {
      today,
      now: new Date().toISOString(),
      deviceId: SPEC_DEVICE,
      newId: () => randomUUID() as Id,
    },
  );
  if ("error" in outcome) {
    throw new Error(`${command.type}: ${outcome.error} ${outcome.message}`);
  }
  await writeAll(pocketId, held, outcome.writes);
  return outcome.result;
}

/** Puts rows straight in (a test's insert or update), pushed as another device's. */
export async function relayWrite(
  page: Page,
  writes: readonly RecordWrite[],
  pocketId = pocketOf(page) as Id,
): Promise<void> {
  await waitForPush(page, pocketId);
  await writeAll(pocketId, await load(pocketId), writes);
}
