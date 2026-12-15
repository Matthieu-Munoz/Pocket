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
// the way the browser keeps a remembered one: the app's own `rememberKeyIn`
// (src/local/key.ts), run in the page. A test on a Pocket the next test
// shares ends once its store has sent everything (`waitForPush`).
import { expect, type Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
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
import { applyWrites, txRow } from "@pocket/shared/views/testing";
import { storeDatabaseName } from "../src/local/adapter";
import { rememberKeyIn } from "../src/local/key";
import { fileDb } from "./db";
import { E2E_DATA_KEY } from "./world";

/** The other device a spec's changes come from (never the browser's). */
const SPEC_DEVICE = "01939a00-0000-7000-8000-0000000e2e00" as Id;

const provider = webCryptoProvider(globalThis.crypto);

/** The Pocket each test's page opens (set by the `page` fixture). */
const pockets = new WeakMap<Page, string>();

/** Notes the Pocket `page`'s store opens (the `page` fixture does it). */
export function notePocket(page: Page, pocketId: string): void {
  pockets.set(page, pocketId);
}

/** The Pocket the test's page opens. */
export function pocketOf(page: Page): string {
  const pocketId = pockets.get(page);
  if (!pocketId) throw new Error("e2e store: this page opens no Pocket");
  return pocketId;
}

/**
 * Remembers the test key for `pocketId` in this browser, as pairing with
 * _Se souvenir de ce navigateur_ does: the app's own `rememberKeyIn`, run
 * in the page. Run before the app's first page: from a page of the site
 * outside the app (the store isn't open there).
 */
export async function unlockStore(page: Page, pocketId: string, epoch = 1) {
  await page.goto("/confidentialite");
  await page.evaluate(rememberKeyIn, {
    pocketId,
    epoch,
    dataKey: [...E2E_DATA_KEY],
  });
}

/**
 * How many changes the page's store still has to send (its outbox, as the
 * app's `unsentInBrowser` counts it); 0 when the browser never opened that
 * Pocket's store. Throws when the page can't be read.
 */
export function unsent(page: Page, pocketId: string): Promise<number> {
  return page.evaluate(
    async (name) => {
      const known = await indexedDB.databases();
      if (!known.some((d) => d.name === name)) return 0;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        if (!db.objectStoreNames.contains("outbox")) return 0;
        return await new Promise<number>((resolve, reject) => {
          const count = db
            .transaction(["outbox"], "readonly")
            .objectStore("outbox")
            .count();
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(count.error);
        });
      } finally {
        db.close();
      }
    },
    storeDatabaseName(pocketId as Id),
  );
}

/**
 * The ids of the plan moves the page's store ran (`StoreMeta.movesDone`, R2):
 * what keeps a move sent again from moving twice, here or in another tab.
 */
export function movesDone(page: Page, pocketId: string): Promise<string[]> {
  return page.evaluate(
    async (name) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        const meta = await new Promise<{ movesDone?: string[] } | undefined>(
          (resolve, reject) => {
            const get = db
              .transaction(["state"], "readonly")
              .objectStore("state")
              .get("meta");
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
          },
        );
        return meta?.movesDone ?? [];
      } finally {
        db.close();
      }
    },
    storeDatabaseName(pocketId as Id),
  );
}

/**
 * Holds this page's IndexedDB writes (the store's commits) until the
 * returned function lets them go: a save to the browser's store then stays
 * on its way, as a slow disk would keep it (patterns § Saving states).
 * Every readwrite transaction commits; only its `complete` waits.
 */
export async function holdStoreWrites(
  page: Page,
): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    type Held = { hold: boolean; queue: (() => void)[] };
    const w = window as unknown as { __pocketHeld?: Held };
    if (!w.__pocketHeld) {
      const held: Held = { hold: false, queue: [] };
      w.__pocketHeld = held;
      const proto = IDBTransaction.prototype;
      const own = Object.getOwnPropertyDescriptor(proto, "oncomplete");
      if (!own?.set || !own.get) throw new Error("no oncomplete accessor");
      const { get, set } = own;
      Object.defineProperty(proto, "oncomplete", {
        configurable: true,
        get() {
          return get.call(this);
        },
        set(handler: ((ev: Event) => void) | null) {
          const tx = this as IDBTransaction;
          set.call(
            tx,
            handler === null
              ? null
              : (ev: Event) => {
                  if (held.hold && tx.mode === "readwrite") {
                    held.queue.push(() => handler.call(tx, ev));
                  } else {
                    handler.call(tx, ev);
                  }
                },
          );
        },
      });
    }
    w.__pocketHeld.hold = true;
  });
  return async () => {
    await page.evaluate(() => {
      const held = (
        window as unknown as {
          __pocketHeld: { hold: boolean; queue: (() => void)[] };
        }
      ).__pocketHeld;
      held.hold = false;
      for (const done of held.queue.splice(0)) done();
    });
  };
}

/**
 * The id of the tab's one store (the root layout's marker), once it has
 * started: a soft navigation (setup ↔ the app, a segment to another) keeps
 * it; only a reload makes a new one.
 */
export async function storeTab(page: Page): Promise<string> {
  const marker = page.locator("[data-local-tab]");
  await expect(marker).not.toHaveAttribute("data-local-tab", "");
  return (await marker.getAttribute("data-local-tab")) ?? "";
}

/**
 * Waits until the page's store has sent every change to the relay (the
 * next test's browser, or a spec reading the relay, then has them). A page
 * that can't be read (closed, or never on the app) is an error, never 0.
 */
export async function waitForPush(
  page: Page,
  pocketId: string = pocketOf(page),
  timeout = 15_000,
): Promise<void> {
  const deadline = Date.now() + timeout;
  for (;;) {
    if (page.isClosed()) {
      throw new Error("waitForPush: the page closed before its store sent");
    }
    let left: number | null = null;
    let failure: unknown = null;
    try {
      left = await unsent(page, pocketId);
    } catch (error) {
      // A navigation in flight: read again.
      failure = error;
    }
    if (left === 0) return;
    if (Date.now() > deadline) {
      throw new Error(
        left === null
          ? `waitForPush: the store's outbox couldn't be read (${String(failure)})`
          : `waitForPush: the store still has ${left} changes to send`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** The relay's records for `pocketId`, opened with the test key. */
export async function relayRecords(pocketId: string): Promise<LocalRecord[]> {
  const client = await fileDb();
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
}

/** What the relay holds for `pocketId`, as a state the views read. */
export async function relayState(pocketId: string): Promise<LocalState> {
  return stateFromRecords(await relayRecords(pocketId));
}

/** Seals `records` and puts them in the relay, each as a new version of its slot. */
async function push(pocketId: string, records: LocalRecord[]): Promise<void> {
  const client = await fileDb();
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
