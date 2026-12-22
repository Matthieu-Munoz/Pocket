// The trusted today offline (Phase 7, Task K1, ledger G-5): an anchor to the
// relay's `Date` on the phone's since-boot clock holds the corrected clock,
// whatever the wall clock says, until the phone restarts. The world is the
// hostile tests' (commands/hostile.test.ts): real commands, real sealing.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEC, Ledger } from "../commands/ledger.testkit";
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
const IN_2030 = Date.parse("2030-06-15T10:00:00.000Z");
const IN_2023 = Date.parse("2023-06-16T10:00:00.000Z");
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

/** A phone: its wall clock can be set; its since-boot clock only counts. */
let wall = REAL;
let boot: BootClock | null = { elapsedMs: 5 * HOUR, boot: 41 };
/** Time passes, deep sleep included: on both clocks. */
const pass = (ms: number) => {
  wall += ms;
  if (boot) boot = { ...boot, elapsedMs: boot.elapsedMs + ms };
};
const restart = () => {
  if (boot) boot = { elapsedMs: 20_000, boot: boot.boot + 1 };
};

let ledger: Ledger;
let adapter: MemoryAdapter;
const open: LocalStore[] = [];
let ids = 0;

beforeEach(() => {
  wall = REAL;
  boot = { elapsedMs: 5 * HOUR, boot: 41 };
  ledger = new Ledger();
  adapter = new MemoryAdapter();
});
afterEach(() => {
  for (const s of open.splice(0)) s.close();
});

/** The corrected clock every reader uses: the device's plus the meta's offset. */
const corrected = (store: LocalStore) => wall + store.meta.clockOffsetMs;

/** The app launched: the store opened over what the last run left. */
async function launch(relayNow?: () => number | null): Promise<LocalStore> {
  for (const s of open.splice(0)) s.close();
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const store = await LocalStore.open(adapter, p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: ledger.deviceId,
    wallMs: () => wall,
    relayNow,
    bootClock: () => boot,
    today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
    newId: () =>
      `0193a5b2-7c00-7000-8000-0000${(++ids).toString(16).padStart(8, "0")}` as Id,
  });
  open.push(store);
  return store;
}

/** A sync answered: the relay's `Date`, then its one page, the example world. */
async function synced(store: LocalStore): Promise<void> {
  await store.anchorClock(REAL);
  await pulled(store);
}
async function pulled(store: LocalStore): Promise<void> {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  await store.applyPulled(
    await Promise.all(
      [...ledger.records.values()].map((r) =>
        sealedRow({ slotOf, sealRecord }, p, keys, r),
      ),
    ),
    1,
    { complete: true },
  );
}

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

const datesOf = (store: LocalStore) =>
  store.state
    .all("transaction")
    .filter((t) => t.deletedAt === null)
    .map((t) => t.date);

async function holdsTheRealDay(store: LocalStore, day = "2026-12-10") {
  expect(todayIn(POCKET_TIME_ZONE, new Date(corrected(store)))).toBe(day);
  const before = new Set(store.state.all("transaction").map((t) => t.id));
  await store.run({ type: "automatic.materialize" } as never);
  expect(datesOf(store).filter((d) => d > day)).toEqual([]);
  // What was logged belongs to the month under way, never to a past of 2023.
  for (const t of store.state.all("transaction")) {
    if (!before.has(t.id)) expect(t.occurrenceMonth).toBe(DEC);
  }
  expect(await store.run(expense(day) as never)).not.toHaveProperty("error");
  const added = store.state.all("transaction").filter((t) => !before.has(t.id));
  expect(added.some((t) => t.date === day)).toBe(true);
  expect(await store.run(expense("2030-06-15") as never)).toHaveProperty(
    "error",
  );
  // The clock the relay checks (`clock_skew`) is on the real time too.
  const hlcMs = Number(store.meta.lastHlc.slice(0, 13));
  expect(Math.abs(hlcMs - corrected(store))).toBeLessThan(MAX_CLOCK_AHEAD_MS);
}

describe("the trusted today offline (G-5)", () => {
  for (const [name, jump] of [
    ["2030", IN_2030],
    ["2023", IN_2023],
  ] as const) {
    it(`the last sync answered, then offline, the clock set to ${name}: the real day`, async () => {
      const store = await launch();
      await synced(store);
      pass(HOUR);
      wall = jump;
      expect(corrected(store)).toBe(REAL + HOUR);
      await holdsTheRealDay(store);
      pass(30 * HOUR);
      expect(corrected(store)).toBe(REAL + 31 * HOUR);
    });

    it(`the app killed and reopened offline after the jump to ${name}, same boot: the first materialization included`, async () => {
      await synced(await launch());
      pass(HOUR);
      wall = jump;
      const again = await launch();
      expect(corrected(again)).toBe(REAL + HOUR);
      await holdsTheRealDay(again);
    });
  }

  it("synced while the clock said 2030, then put back offline: the real day (C-2)", async () => {
    wall = IN_2030;
    const store = await launch();
    await synced(store);
    expect(corrected(store)).toBe(REAL);
    pass(HOUR);
    wall = REAL + HOUR;
    expect(corrected(store)).toBe(REAL + HOUR);
    await holdsTheRealDay(store);
  });

  it("after a restart: the wall clock plus the kept offset", async () => {
    wall = REAL + 10 * 60_000; // ten minutes fast
    const store = await launch();
    await synced(store);
    pass(2 * HOUR);
    restart();
    const again = await launch();
    expect(corrected(again)).toBe(REAL + 2 * HOUR);
    // Every later write in the new boot too: the old anchor never counts.
    pass(9 * HOUR);
    expect(corrected(again)).toBe(REAL + 11 * HOUR);
  });

  it("after a restart with the clock set back: never before the anchor", async () => {
    await synced(await launch());
    wall = IN_2023;
    restart();
    const again = await launch();
    expect(corrected(again)).toBe(REAL);
    await holdsTheRealDay(again);
  });

  it("a boot clock below the anchor's, the same boot count (a restored emulator): read as a restart", async () => {
    const store = await launch();
    await synced(store);
    pass(HOUR);
    boot = { elapsedMs: 1_000, boot: 41 };
    expect(corrected(store)).toBe(REAL + HOUR);
  });

  it("the next relay contact after a restart anchors the new boot", async () => {
    await synced(await launch());
    wall = IN_2030;
    restart();
    const again = await launch();
    await again.anchorClock(REAL + 3 * HOUR);
    expect(corrected(again)).toBe(REAL + 3 * HOUR);
    wall = IN_2023;
    expect(corrected(again)).toBe(REAL + 3 * HOUR);
  });

  it("no relay date ever: the device clock", async () => {
    const store = await launch();
    await pulled(store);
    wall = IN_2030;
    expect(corrected(store)).toBe(IN_2030);
    expect(store.meta.clockAnchor).toBeUndefined();
    await store.run({ type: "automatic.materialize" } as never);
    expect(datesOf(store).some((d) => d > "2029-01-01")).toBe(true);
  });

  it("no since-boot clock (the web): no anchor, the offset rule as before", async () => {
    boot = null;
    const store = await launch();
    expect(await store.anchorClock(REAL)).toBe(false);
    await store.setClockOffset(-5_000);
    expect(corrected(store)).toBe(REAL - 5_000);
    expect(store.meta).not.toHaveProperty("clockAnchor");
  });

  it("a store written before the anchor opens, its offset kept until the first anchor", async () => {
    const store = await launch();
    await store.setClockOffset(REAL - IN_2030);
    wall = IN_2030;
    const again = await launch();
    expect(again.meta).not.toHaveProperty("clockAnchor");
    expect(corrected(again)).toBe(REAL);
    await again.anchorClock(REAL);
    wall = REAL;
    expect(corrected(again)).toBe(REAL);
  });
});

describe("the offset kept when the app goes to the background (C-2)", () => {
  it("the clock moved by hand offline, then a restart: the latest offset, not the last sync's", async () => {
    for (const [from, to] of [
      [REAL, IN_2030],
      [IN_2030, REAL],
      [REAL, IN_2023],
    ] as const) {
      adapter = new MemoryAdapter();
      wall = from;
      const store = await launch();
      await synced(store);
      const start = store.meta.clockAnchor?.serverMs ?? 0;
      pass(HOUR);
      wall = to;
      await store.background();
      pass(60_000);
      restart();
      const again = await launch();
      expect(corrected(again)).toBe(start + HOUR + 60_000);
      await holdsTheRealDay(again);
    }
  });

  it("after a restart with the clock set back: never before the app was last seen", async () => {
    const store = await launch();
    await synced(store);
    pass(30 * HOUR);
    await store.background();
    wall = IN_2023;
    restart();
    expect(corrected(await launch())).toBe(REAL + 30 * HOUR);
  });

  it("moves nothing the app reads: the same corrected clock, the last pull kept", async () => {
    const store = await launch();
    await synced(store);
    const pulledAt = store.meta.lastPulledAt;
    pass(HOUR);
    wall = IN_2030;
    await store.background();
    expect(corrected(store)).toBe(REAL + HOUR);
    expect(store.meta.lastPulledAt).toBe(pulledAt);
  });

  it("in a boot the relay never dated, the kept offset stays as it was: an unsure clock is never kept as sure", async () => {
    await synced(await launch());
    restart();
    wall = IN_2030;
    const store = await launch();
    const before = adapter.meta;
    await store.background();
    expect(adapter.meta).toEqual(before);
    // The clock put right (the network's time): followed, not held at 2030.
    wall = REAL + HOUR;
    expect(corrected(store)).toBe(REAL + HOUR);
  });

  it("twice in a minute, the clock untouched: one write; no anchor (the web, no sync yet): none", async () => {
    const store = await launch();
    await synced(store);
    pass(HOUR);
    await store.background();
    const kept = store.meta.clockAnchor;
    pass(10_000);
    await store.background();
    expect(store.meta.clockAnchor).toEqual(kept);

    adapter = new MemoryAdapter();
    const bare = await launch();
    await bare.background();
    expect(bare.meta).not.toHaveProperty("clockAnchor");
  });

  it("the offset can't be written: the snapshot still is", async () => {
    const store = await launch();
    await synced(store);
    await store.run(expense("2026-12-10") as never);
    pass(HOUR);
    const commit = adapter.commit.bind(adapter);
    adapter.commit = async () => {
      throw new Error("disk full");
    };
    let written = 0;
    const writeSnapshot = adapter.writeSnapshot.bind(adapter);
    adapter.writeSnapshot = async (s) => {
      written++;
      await writeSnapshot(s);
    };
    await store.background();
    expect(written).toBe(1);
    adapter.commit = commit;
  });
});

describe("the anchor's upkeep", () => {
  it("a right clock keeps its last pull, and the same minute writes nothing again", async () => {
    const store = await launch();
    await synced(store);
    const pulledAt = store.meta.lastPulledAt;
    expect(pulledAt).toBe(iso(REAL));
    const anchor = store.meta.clockAnchor;
    pass(10_000);
    await store.anchorClock(wall - 900);
    expect(store.meta.clockAnchor).toEqual(anchor);
    pass(HOUR);
    await store.anchorClock(wall - 900);
    expect(store.meta.clockAnchor).toEqual({
      serverMs: wall - 900,
      elapsedMs: boot?.elapsedMs,
      boot: 41,
    });
    expect(store.meta.lastPulledAt).toBe(pulledAt);
  });

  it("the offset a restart needs follows the wall clock moved since the anchor", async () => {
    const store = await launch();
    await synced(store);
    pass(10_000);
    wall = IN_2030;
    // A sync in the same minute: the corrected clock is right, the offset not.
    await store.anchorClock(REAL + 10_000);
    restart();
    expect(corrected(await launch())).toBe(REAL + 10_000);
  });

  it("a corrected clock that moved forgets the pull's time and stamps the unsent rows again", async () => {
    wall = IN_2030;
    const store = await launch();
    await store.applyPulled([], 1, { complete: true });
    expect(store.meta.lastPulledAt?.startsWith("2030-")).toBe(true);
    await store.run({
      type: "account.create",
      body: {
        name: "Livret",
        kind: "savings",
        startingBalance: 0,
        startingDate: "2026-12-01",
        sortOrder: 9,
      },
    } as never);
    const before = store.pending(10);
    expect(before.length).toBeGreaterThan(0);
    await store.anchorClock(REAL);
    expect(store.meta.lastPulledAt).toBeNull();
    expect(store.firstPullDone).toBe(true);
    const after = store.pending(10);
    expect(after).toHaveLength(before.length);
    for (const row of after) {
      expect(Number(row.hlc.slice(0, 13))).toBeLessThanOrEqual(
        REAL + MAX_CLOCK_AHEAD_MS,
      );
    }
  });

  it("stays on the device: in the meta alone, never in a record or a row to send", async () => {
    const store = await launch();
    await synced(store);
    await store.run(expense("2026-12-10") as never);
    expect(adapter.meta?.clockAnchor).toEqual({
      serverMs: REAL,
      elapsedMs: 5 * HOUR,
      boot: 41,
    });
    for (const row of store.pending(100)) {
      expect(Object.keys(row).sort()).toEqual(["blob", "epoch", "hlc", "slot"]);
    }
    for (const r of await store.unsentRecords()) {
      expect(JSON.stringify(r)).not.toMatch(/elapsedMs|clockAnchor/);
    }
  });
});

it.each(["saved offset", "wall clock"] as const)(
  "checks the relay at execution if the %s changed in the queue",
  async (kind) => {
    boot = null;
    let header: number | null = null;
    const store = await launch(() => header);
    await pulled(store);
    if (kind === "saved offset") {
      wall = IN_2023;
      await store.setClockOffset(REAL - IN_2023);
    }
    const autos = store.run({ type: "automatic.materialize" } as never);
    const manual = store.run(expense("2027-01-11") as never);
    header = REAL;
    wall = kind === "saved offset" ? REAL : IN_2030;
    expect(await autos).not.toHaveProperty("error");
    expect(await manual).toHaveProperty("error");
    expect(datesOf(store).filter((d) => d > "2026-12-10")).toEqual([]);
    expect(await store.run(expense("2026-12-10") as never)).not.toHaveProperty(
      "error",
    );
  },
);
