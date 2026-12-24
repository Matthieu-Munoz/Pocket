// A relay date far from what this device knows of the time (`doubtedDate`):
// pulls and writes go on, and nothing that can't be undone runs on it until
// the device's clock agrees or the person confirms the date.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Ledger } from "../commands/ledger.testkit";
import type { CommandInput } from "../commands/types";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id } from "../domain/primitives";
import { POCKET_TIME_ZONE, todayIn } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import { type BootClock, LocalStore, MAX_CLOCK_AHEAD_MS } from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";

const REAL = Date.parse("2026-12-10T18:00:00.000Z");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const YEAR = 365 * DAY;

let wall = REAL;
let boot: BootClock | null = null;
let ledger: Ledger;
let adapter: MemoryAdapter;
const open: LocalStore[] = [];
let ids = 0;

beforeEach(() => {
  wall = REAL;
  boot = null;
  ledger = new Ledger();
  adapter = new MemoryAdapter();
});
afterEach(() => {
  for (const s of open.splice(0)) s.close();
});

async function launch(): Promise<LocalStore> {
  for (const s of open.splice(0)) s.close();
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const store = await LocalStore.open(adapter, p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: ledger.deviceId,
    wallMs: () => wall,
    bootClock: () => boot,
    today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
    newId: () =>
      `0193a5b2-7c00-7000-8000-0000${(++ids).toString(16).padStart(8, "0")}` as Id,
  });
  open.push(store);
  return store;
}

async function pulled(store: LocalStore): Promise<void> {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const rows = [...ledger.records.values()].map((r) =>
    sealedRow({ slotOf, sealRecord }, p, keys, r),
  );
  await store.applyPulled(await Promise.all(rows), 1, { complete: true });
}

/** The relay's `Date`, told as a platform does: anchored, or as an offset. */
async function relaySays(store: LocalStore, ms: number): Promise<void> {
  if (!(await store.anchorClock(ms))) await store.setClockOffset(ms - wall);
}

const corrected = (store: LocalStore) => wall + store.meta.clockOffsetMs;
const materialize = { type: "automatic.materialize" } as CommandInput;
const expense = (date: string): CommandInput =>
  ({
    type: "transaction.upsert",
    id: ledger.newId(),
    body: {
      type: "expense",
      amount: 1290,
      date,
      accountId: X.accounts.compteCourant,
    },
  }) as unknown as CommandInput;

describe.each([
  ["an offset (the web)", null],
  ["an anchor (Android)", { elapsedMs: 5 * HOUR, boot: 41 }],
] as const)("a relay date a year ahead, kept by %s", (_name, clock) => {
  beforeEach(() => {
    boot = clock;
  });

  it("changes neither the day nor a record; the pull goes on", async () => {
    const store = await launch();
    await relaySays(store, REAL + YEAR);
    await pulled(store);
    expect(store.doubtedDate).toBe(REAL + YEAR);
    expect(corrected(store)).toBe(REAL);
    expect(store.state.all("account").length).toBeGreaterThan(0);
    // What is due by the device's own day is logged, nothing later.
    await store.run(materialize as never);
    for (const t of store.state.all("transaction"))
      expect(t.date <= "2027-01-31").toBe(true);
    await store.run(expense("2026-12-10") as never);
    expect(Number(store.meta.lastHlc.slice(0, 13))).toBeLessThan(
      REAL + MAX_CLOCK_AHEAD_MS,
    );
  });

  it("is used once the device's clock agrees", async () => {
    const store = await launch();
    await relaySays(store, REAL + YEAR);
    expect(store.doubtedDate).not.toBeNull();
    wall = REAL + YEAR;
    if (boot) boot = { ...boot, elapsedMs: boot.elapsedMs };
    await relaySays(store, REAL + YEAR);
    expect(store.doubtedDate).toBeNull();
    expect(corrected(store)).toBe(REAL + YEAR);
  });

  it("is used once the person confirms it, and stays after a relaunch", async () => {
    const store = await launch();
    expect(await store.confirmDate()).toBe(false);
    await relaySays(store, REAL + YEAR);
    expect(await store.confirmDate()).toBe(true);
    expect(store.doubtedDate).toBeNull();
    expect(corrected(store)).toBe(REAL + YEAR);
    expect(corrected(await launch())).toBe(REAL + YEAR);
  });

  it("stays in doubt after a relaunch", async () => {
    await relaySays(await launch(), REAL + YEAR);
    expect((await launch()).doubtedDate).toBe(REAL + YEAR);
  });

  it("is never reached in steps that are each small", async () => {
    const store = await launch();
    for (let day = 1; day <= 30; day++)
      await relaySays(store, REAL + day * DAY);
    expect(corrected(store)).toBeLessThanOrEqual(REAL + 4 * DAY);
    expect(store.doubtedDate).not.toBeNull();
  });
});

it("the relay's date earlier than records it already took: nothing automatic is logged, nothing purged", async () => {
  const store = await launch();
  await pulled(store);
  await store.run(expense("2026-12-10") as never);
  await store.acknowledge(
    store.pending(10).map((r) => r.slot),
    [],
    2,
  );
  await relaySays(store, REAL - 5 * YEAR);
  expect(store.doubtedDate).toBe(REAL - 5 * YEAR);
  const before = store.state.all("transaction").length;
  expect(await store.run(materialize as never)).toMatchObject({
    error: "conflict",
  });
  expect(store.state.all("transaction")).toHaveLength(before);
  expect(await store.wipeTombstoneData("2026-12-10" as never)).toBe(0);
  // The person's own entries still go in.
  expect(await store.run(expense("2026-12-10") as never)).not.toHaveProperty(
    "error",
  );
});

it("a device clock set ahead is put right, and the records it stamped are offered again, sent or not", async () => {
  wall = REAL + YEAR;
  const store = await launch();
  const causes: (string | undefined)[] = [];
  await store.run({
    type: "account.create",
    body: {
      name: "Compte",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  } as never);
  const [row] = store.pending(10);
  if (!row) throw new Error("no row");
  store.subscribe((_notes, _more, cause) => causes.push(cause));
  await store.setClockOffset(-YEAR);
  expect(corrected(store)).toBe(REAL);
  for (const r of store.pending(10))
    expect(Number(r.hlc.slice(0, 13))).toBeLessThanOrEqual(
      REAL + MAX_CLOCK_AHEAD_MS,
    );
  // A correction says so: no sync starts from its own change.
  expect(new Set(causes)).toEqual(new Set(["clock"]));
});

it("a record already taken, stamped ahead of the corrected clock, is stamped again and waits", async () => {
  wall = REAL + DAY;
  const store = await launch();
  await store.run({
    type: "account.create",
    body: {
      name: "Compte",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  } as never);
  await store.acknowledge(
    store.pending(10).map((r) => r.slot),
    [],
    1,
  );
  expect(store.outboxCount).toBe(0);
  await store.setClockOffset(-DAY);
  expect(store.outboxCount).toBeGreaterThan(0);
  for (const r of store.state.records("account"))
    expect(Number(r.hlc.slice(0, 13))).toBeLessThanOrEqual(
      REAL + MAX_CLOCK_AHEAD_MS,
    );
});
