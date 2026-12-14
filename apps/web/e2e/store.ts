// The browser's local store in the E2E suite (local-first plan, Task WT1).
//
// A spec's browser opens its Pocket's store with the fixed test key, put
// where a pairing leaves it (remembered in this browser's IndexedDB), and
// pulls the rows `seedEncrypted` put in the relay. A spec changes the budget
// as another device would (`runOnRelay`: a command run in Node on the
// relay's records, its writes sealed and pushed), then reloads to pull; it
// reads what the browser sent through the relay (`relayState`).
//
// The production build E2E runs refuses POCKET_DEV_KEY, so the key goes in
// the way the browser keeps a remembered one (src/local/key.ts): sealed by a
// non-extractable AES-GCM key this browser generates, under the Pocket's id.
import type { Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import {
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  deriveKeys,
  type Hlc,
  hlcNow,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  openRecord,
  parseRecord,
  type ResultOf,
  runCommand,
  sealRecord,
  slotOf,
  webCryptoProvider,
} from "@pocket/shared";
import {
  type ExampleWorld,
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromRecords } from "@pocket/shared/fixtures/state-from-world";
import { applyWrites, txRow } from "../../../packages/shared/src/views/testing";
import { E2E_DATA_KEY } from "./world";

/** The other device a spec's changes come from (never the browser's). */
const SPEC_DEVICE = "01939a00-0000-7000-8000-0000000e2e00" as Id;

const provider = webCryptoProvider(globalThis.crypto);

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("e2e store: no database (ask for `server` first)");
  return createDb(url);
}

/**
 * Remembers the test key for `pocketId` in this browser, as pairing with
 * _Se souvenir de ce navigateur_ does. Run before the app's first page:
 * from a page of the site outside the app (the store isn't open there).
 */
export async function unlockStore(page: Page, pocketId: string, epoch = 1) {
  await page.goto("/confidentialite");
  await page.evaluate(
    async ({ pocketId, key, epoch }) => {
      const dataKey = Uint8Array.from(key);
      const wrappingKey = await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      const nonce = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(
        await crypto.subtle.encrypt(
          {
            name: "AES-GCM",
            iv: nonce,
            additionalData: new TextEncoder().encode(
              `pocket/web-key/v1|${pocketId}|${epoch}`,
            ),
          },
          wrappingKey,
          dataKey,
        ),
      );
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("pocket-keys", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("keys");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const database = open.result;
          const tx = database.transaction(["keys"], "readwrite");
          tx.objectStore("keys").put(
            { epoch, wrappingKey, nonce, sealed },
            pocketId,
          );
          tx.oncomplete = () => {
            database.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { pocketId, key: [...E2E_DATA_KEY], epoch },
  );
}

/** The relay's records for `pocketId`, opened with the test key. */
export async function relayRecords(pocketId: string): Promise<LocalRecord[]> {
  const client = db();
  try {
    const rows = await client
      .select({
        slot: schema.syncRecords.slot,
        epoch: schema.syncRecords.epoch,
        hlc: schema.syncRecords.hlc,
        blob: schema.syncRecords.blob,
      })
      .from(schema.syncRecords)
      .where(sql`${schema.syncRecords.pocketId} = ${pocketId}`);
    const out: LocalRecord[] = [];
    for (const row of rows) {
      const keys = await deriveKeys(provider, E2E_DATA_KEY, row.epoch);
      const plain = await openRecord(
        provider,
        keys,
        {
          pocketId: pocketId as Id,
          slot: new Uint8Array(row.slot),
          hlc: row.hlc as Hlc,
        },
        new Uint8Array(row.blob),
      );
      const parsed = parseRecord(plain);
      if (!parsed.ok) throw new Error(`relay row: ${parsed.reason}`);
      out.push(parsed.record);
    }
    return out;
  } finally {
    await client.$client.end();
  }
}

/** What the relay holds for `pocketId`, as a state the views read. */
export async function relayState(pocketId: string): Promise<LocalState> {
  return stateFromRecords(await relayRecords(pocketId));
}

/** Seals `records` and puts them in the relay, each as a new version of its slot. */
async function push(pocketId: string, records: LocalRecord[]): Promise<void> {
  const client = db();
  try {
    await client.transaction(async (tx) => {
      const [pocket] = await tx
        .select({
          epoch: schema.pockets.keyEpoch,
          lastSeq: schema.pockets.lastSeq,
        })
        .from(schema.pockets)
        .where(sql`${schema.pockets.id} = ${pocketId}`);
      if (!pocket) throw new Error(`e2e store: no Pocket ${pocketId}`);
      const keys = await deriveKeys(provider, E2E_DATA_KEY, pocket.epoch);
      let seq = pocket.lastSeq;
      for (const record of records) {
        const slot = await slotOf(provider, keys, record.kind, record.id);
        const blob = await sealRecord(
          provider,
          keys,
          { pocketId: pocketId as Id, slot, hlc: record.hlc },
          record,
        );
        const row = {
          epoch: pocket.epoch,
          hlc: record.hlc,
          deviceId: null,
          seq: ++seq,
          blob,
          size: blob.length,
        };
        await tx
          .insert(schema.syncRecords)
          .values({ pocketId: pocketId as Id, slot, ...row })
          .onConflictDoUpdate({
            target: [schema.syncRecords.pocketId, schema.syncRecords.slot],
            set: row,
          });
      }
      await tx
        .update(schema.pockets)
        .set({ lastSeq: seq })
        .where(sql`${schema.pockets.id} = ${pocketId}`);
    });
  } finally {
    await client.$client.end();
  }
}

let lastHlc = `0000000000000-0000-${SPEC_DEVICE}` as Hlc;
let ids = 0;

/**
 * Runs `command` as another device would: on what the relay holds, then
 * its writes go to the relay (the browser gets them at its next sync: a
 * reload). Throws when the command is refused.
 */
export async function runOnRelay<T extends CommandType>(
  pocketId: string,
  command: Extract<CommandInput, { type: T }>,
  today: IsoDate,
): Promise<ResultOf<T>> {
  const records = new Map(
    (await relayRecords(pocketId)).map((r) => [`${r.kind}:${r.id}`, r]),
  );
  const now = new Date().toISOString();
  const outcome: CommandOutcome<ResultOf<T>> = runCommand(
    stateFromRecords([...records.values()]),
    command,
    {
      today,
      now: now as never,
      deviceId: SPEC_DEVICE,
      newId: () =>
        `0193a5b2-7c00-7000-8e2e-${(ids++).toString(16).padStart(12, "0")}` as Id,
    },
  );
  if ("error" in outcome)
    throw new Error(`${command.type}: ${outcome.message}`);
  const written = new Map<string, LocalRecord>();
  for (const [key, record] of records) written.set(key, record);
  applyWrites(
    written,
    outcome.writes,
    { now: now as never, deviceId: SPEC_DEVICE },
    () => {
      lastHlc = hlcNow(lastHlc, Date.now(), SPEC_DEVICE);
      return lastHlc;
    },
  );
  await push(
    pocketId,
    outcome.writes.flatMap((w) => {
      const r = written.get(`${w.kind}:${w.id}`);
      return r ? [r] : [];
    }),
  );
  return outcome.result;
}

type WorldTransaction = ExampleWorld["transactions"][number];

/** A transaction for a world: an expense of 1,00 € on Compte courant on 10 December unless told otherwise. */
export function worldTransaction(
  // Plain strings for ids and dates: the world's schema checks them on seed.
  fields: { [K in keyof WorldTransaction]?: unknown } & { id: string },
): WorldTransaction {
  return txRow({
    accountId: exampleIds.accounts.compteCourant,
    date: "2026-12-10" as IsoDate,
    ...fields,
    id: fields.id as Id,
  } as Parameters<typeof txRow>[0]) as WorldTransaction;
}

/**
 * The example world's plan and accounts holding only `transactions`: no
 * automatic line (nothing logs itself on open) and nothing pending, so a
 * month lists just the spec's rows.
 */
export function quietWorld(transactions: WorldTransaction[]): ExampleWorld {
  return {
    ...exampleWorld,
    lines: exampleWorld.lines.map((l) => ({ ...l, automatic: false })),
    transactions,
    pendingTransfers: [],
  };
}

/**
 * A Pocket before Premiers pas: the settings row alone, setup not done (what
 * a fresh account's browser holds). For the specs that set up by hand on
 * the server (plan.spec) until setup writes to the store.
 */
export const blankWorld: ExampleWorld = {
  ...exampleWorld,
  rules: [],
  settings: {
    ...exampleWorld.settings,
    defaultAccountId: null,
    setupStep: null,
    setupDoneAt: null,
  },
  accounts: [],
  pots: [],
  groups: [],
  lines: [],
  overrides: [],
  transactions: [],
  tags: [],
  pendingTransfers: [],
  carried: [],
  closes: [],
  baselineExcludes: [],
};
