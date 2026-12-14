// Stores converge (Task S3; Review Focus 1): devices writing offline, a relay
// delivering in any order with duplicates, drops and cut pulls, then a full
// sync: every device holds the same records and computes the same figures.
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { leftToSpend } from "../engine/month";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { recordsFromWorld } from "../fixtures/state-from-world";
import { monthInputFor } from "../views/month-input";
import { idFor } from "./ids";
import { LocalStore } from "./store";
import {
  AUTOMATIC_LINE,
  bytes,
  expense,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  TestRelay,
  testProvider,
} from "./test-support";
import { type LocalState, RECORD_KINDS, type SealedRow } from "./types";

vi.mock("../crypto/envelope", async (importOriginal) =>
  (await import("./test-support")).withFallback(await importOriginal()),
);
vi.mock("../commands/run", async (importOriginal) =>
  (await import("./test-support")).withTestRules(await importOriginal()),
);

const T0 = Date.parse("2026-12-12T09:00:00.000Z");
const DAY = 86_400_000;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const DEVICES = [
  "0193a5b2-7c00-7000-8000-0000000000a1",
  "0193a5b2-7c00-7000-8000-0000000000b2",
  "0193a5b2-7c00-7000-8000-0000000000c3",
] as Id[];
/** New transactions, then three of the example world's. */
const POOL = [
  "0193a5b2-7c00-7000-8000-00000000f001",
  "0193a5b2-7c00-7000-8000-00000000f002",
  "0193a5b2-7c00-7000-8000-00000000f003",
  X.transactions.coursesDimanche,
  X.transactions.sortiesResto,
  X.transactions.cadeaux,
] as Id[];

const p: CryptoProvider = testProvider();
const keys: PocketKeys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
/** The example world, sealed once: what the relay holds before the devices write. */
const seedRows: SealedRow[] = await Promise.all(
  recordsFromWorld(W).map((r) => sealedRow({ slotOf, sealRecord }, p, keys, r)),
);

let open: LocalStore[] = [];
afterEach(() => {
  for (const s of open) s.close();
  open = [];
});

/** The world, the devices and the relay of one run. */
class World {
  wall = T0;
  readonly relay = new TestRelay();
  readonly devices: {
    id: Id;
    adapter: MemoryAdapter;
    store: LocalStore;
    skew: number;
  }[] = [];

  static async start(count: number, skews: number[] = []): Promise<World> {
    const w = new World();
    w.relay.push(seedRows);
    for (let i = 0; i < count; i++) {
      const id = DEVICES[i] as Id;
      const adapter = new MemoryAdapter();
      const skew = skews[i] ?? 0;
      const store = await w.openStore({ id, adapter, skew });
      w.devices.push({ id, adapter, skew, store });
      await w.pullAll(i);
    }
    return w;
  }

  get today(): IsoDate {
    return new Date(this.wall).toISOString().slice(0, 10) as IsoDate;
  }

  async openStore(d: {
    id: Id;
    adapter: MemoryAdapter;
    skew: number;
  }): Promise<LocalStore> {
    let n = 0;
    const store = await LocalStore.open(d.adapter, p, keys, {
      pocketId: TEST_POCKET_ID,
      deviceId: d.id,
      wallMs: () => this.wall + d.skew,
      today: () => this.today,
      newId: () =>
        `0193a5b2-7c00-7000-8000-${d.id.slice(-4)}${(++n).toString(16).padStart(8, "0")}` as Id,
    });
    open.push(store);
    return store;
  }

  store(i: number): LocalStore {
    return (this.devices[i] as { store: LocalStore }).store;
  }

  /** Relay answers on their way back, by device: delivered by `ack`, so writes can happen in between. */
  readonly answers = new Map<
    number,
    { rows: SealedRow[]; superseded: { slot: Uint8Array; hlc: string }[] }
  >();

  /** One push: the relay keeps what beats its copy; the answer may be lost, or the request dropped. */
  async push(i: number, fate: "ok" | "ackLost" | "dropped" = "ok") {
    await this.ack(i);
    const rows = this.store(i).pending(100);
    if (rows.length === 0 || fate === "dropped") return;
    const superseded = this.relay.push(rows);
    if (fate === "ackLost") return;
    this.answers.set(i, { rows, superseded });
  }

  /** The relay's answer to the device's last push arrives. */
  async ack(i: number) {
    const answer = this.answers.get(i);
    if (!answer) return;
    this.answers.delete(i);
    const lost = new Set(answer.superseded.map((s) => s.slot));
    await this.store(i).acknowledge(
      answer.rows.filter((r) => !lost.has(r.slot)).map((r) => r.slot),
      answer.superseded,
      this.relay.seq,
    );
  }

  /** One page from the device's cursor; applied twice, or cut by a failing commit. */
  async pullPage(
    i: number,
    limit: number,
    fate: "ok" | "twice" | "cut" = "ok",
  ) {
    const store = this.store(i);
    const page = this.relay.pull(store.cursor, limit);
    const complete = page.rows.length < limit;
    if (fate === "cut") {
      (this.devices[i] as { adapter: MemoryAdapter }).adapter.failCommits = 1;
      await expect(
        store.applyPulled(page.rows, page.cursor, { complete }),
      ).rejects.toThrow();
      return;
    }
    await store.applyPulled(page.rows, page.cursor, { complete });
    if (fate === "twice") await store.applyPulled(page.rows, page.cursor);
    return complete;
  }

  async pullAll(i: number) {
    while (!(await this.pullPage(i, 50))) {
      // until a short page
    }
  }

  async pushAll(i: number) {
    await this.ack(i);
    while (this.store(i).pending(100).length > 0) {
      await this.push(i);
      await this.ack(i);
    }
  }

  /** Close and open again from storage (the app killed and restarted). */
  async restart(i: number) {
    const d = this.devices[i] as World["devices"][number];
    d.store.close();
    d.store = await this.openStore(d);
  }

  /** Everyone pushes, then everyone pulls, until nothing is left to send. */
  async fullSync() {
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < this.devices.length; i++) await this.pushAll(i);
      for (let i = 0; i < this.devices.length; i++) await this.pullAll(i);
      if (this.devices.every((d) => d.store.pending(1).length === 0)) return;
    }
    throw new Error("sync: still sending after 6 rounds");
  }
}

/** Every record, every kind, tombstones included, as comparable text. */
const recordsOf = (store: LocalStore) =>
  JSON.stringify(RECORD_KINDS.flatMap((k) => store.state.records(k)));

/** The state back as a world (tag ids as names), for the engine's fixture adapter. */
function worldOf(state: LocalState) {
  const tagNames = new Map(state.all("tag").map((t) => [t.id, t.name]));
  return {
    ...W,
    settings: state.all("settings")[0] ?? W.settings,
    rules: state
      .all("monthStartRule")
      .map(({ fromMonth, startDay }) => ({ fromMonth, startDay })),
    accounts: state.all("account"),
    pots: state.all("pot"),
    groups: state.all("group"),
    lines: state.all("line"),
    overrides: state.all("lineOverride"),
    tags: state.all("tag"),
    transactions: state
      .all("transaction")
      .map((t) => ({ ...t, tags: t.tags.map((id) => tagNames.get(id) ?? "") })),
    pendingTransfers: state.all("pendingTransfer"),
    carried: state.all("carriedEntry"),
    closes: state.all("monthClose"),
    baselineExcludes: [],
  };
}

/** The month's engine input and left to spend: the shared view once Task P3 lands, the fixture adapter until then. */
function figuresOf(state: LocalState, month: MonthKey) {
  let input: ReturnType<typeof monthInputFor>;
  try {
    input = monthInputFor(state, month);
  } catch (e) {
    if (!(e instanceof Error && e.message === "not implemented")) throw e;
    input = buildMonthInput(worldOf(state), month);
  }
  return { input, left: leftToSpend(input, W.today).leftToSpend };
}

function expectConverged(w: World) {
  const [first, ...rest] = w.devices.map((d) => d.store);
  if (!first) throw new Error("no device");
  for (const store of rest) {
    expect(recordsOf(store)).toBe(recordsOf(first));
    expect(store.quarantineCount).toBe(0);
    for (const month of [DEC, JAN]) {
      expect(figuresOf(store.state, month)).toEqual(
        figuresOf(first.state, month),
      );
    }
  }
}

// --- the random runs --------------------------------------------------------

const txId = fc.constantFrom(...POOL);
const amount = fc.integer({ min: 1, max: 50_000 });
const month = fc.constantFrom(DEC, JAN);
const line = fc.constantFrom(X.lines.courses, X.lines.sorties);

const commandArb = fc.oneof(
  fc.record({
    op: fc.constant("upsert" as const),
    id: txId,
    amount,
    tag: fc.constantFrom(null, "Courses", "courses", "Vacances"),
  }),
  fc.record({ op: fc.constant("delete" as const), id: txId }),
  fc.record({ op: fc.constant("restore" as const), id: txId }),
  fc.record({ op: fc.constant("override" as const), line, month, amount }),
  fc.record({ op: fc.constant("unoverride" as const), line, month }),
  fc.record({ op: fc.constant("materialize" as const) }),
);
type CommandSpec = typeof commandArb extends fc.Arbitrary<infer C> ? C : never;

const device = fc.integer({ min: 0, max: 2 });
const actionArb = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.record({
      type: fc.constant("command" as const),
      device,
      command: commandArb,
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant("push" as const),
      device,
      fate: fc.constantFrom(
        "ok" as const,
        "ackLost" as const,
        "dropped" as const,
      ),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant("pull" as const),
      device,
      limit: fc.integer({ min: 1, max: 4 }),
      fate: fc.constantFrom("ok" as const, "twice" as const, "cut" as const),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant("tick" as const),
      ms: fc.oneof(fc.integer({ min: 0, max: 120_000 }), fc.constant(31 * DAY)),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constantFrom(
        "wipe" as const,
        "restart" as const,
        "ack" as const,
      ),
      device,
    }),
  },
);

async function runCommand(store: LocalStore, c: CommandSpec) {
  switch (c.op) {
    case "upsert":
      return store.run(
        expense(c.id, c.amount, { tags: c.tag === null ? [] : [c.tag] }),
      );
    case "delete":
      return store.run({ type: "transaction.delete", id: c.id });
    case "restore":
      return store.run({ type: "transaction.restore", id: c.id });
    case "override":
      return store.run({
        type: "lineOverride.put",
        lineId: c.line,
        month: c.month,
        body: { amount: c.amount },
      });
    case "unoverride":
      return store.run({
        type: "lineOverride.delete",
        lineId: c.line,
        month: c.month,
      });
    case "materialize":
      return store.run({ type: "automatic.materialize" });
  }
}

describe("stores converge", () => {
  it("S3: 2–3 devices, random commands, random delivery with duplicates and drops, then full sync: identical records and figures", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 3 }),
        fc.array(fc.integer({ min: -5_000, max: 5_000 }), {
          minLength: 3,
          maxLength: 3,
        }),
        fc.array(actionArb, { maxLength: 40 }),
        async (count, skews, actions) => {
          const w = await World.start(count, skews);
          for (const a of actions) {
            if (a.type === "tick") {
              w.wall += a.ms;
              continue;
            }
            const i = a.device % count;
            if (a.type === "command") await runCommand(w.store(i), a.command);
            else if (a.type === "push") await w.push(i, a.fate);
            else if (a.type === "pull") await w.pullPage(i, a.limit, a.fate);
            else if (a.type === "ack") await w.ack(i);
            else if (a.type === "wipe")
              await w.store(i).wipeTombstoneData(w.today);
            else await w.restart(i);
          }
          await w.fullSync();
          // Each device wipes old tombstones on its own day; the same day for all, the same records.
          for (let i = 0; i < count; i++) {
            await w.store(i).wipeTombstoneData(w.today);
          }
          expectConverged(w);
          for (const d of w.devices) d.store.close();
          open = [];
        },
      ),
      { numRuns: 60 },
    );
  }, 120_000);

  it("S3: two devices make 'the same' rows offline: one record each, the delete beats the materialization", async () => {
    const w = await World.start(2);
    const [a, b] = [w.store(0), w.store(1)];
    const tx1 = POOL[0] as Id;
    const tx2 = POOL[1] as Id;
    // Both add the tag Courses, both materialize Netflix, both set Courses' override for janvier.
    await a.run(expense(tx1, 1200, { tags: ["Courses"] }));
    await b.run(expense(tx2, 3400, { tags: ["courses"] }));
    await a.run({ type: "automatic.materialize" });
    await b.run({ type: "automatic.materialize" });
    await a.run({
      type: "lineOverride.put",
      lineId: X.lines.courses,
      month: JAN,
      body: { amount: 30_000 },
    });
    w.wall += 1_000;
    await b.run({
      type: "lineOverride.put",
      lineId: X.lines.courses,
      month: JAN,
      body: { amount: 35_000 },
    });
    // One deletes the automatic entry the other just materialized.
    const netflixDec = idFor("transaction", [AUTOMATIC_LINE, DEC]);
    await a.run({ type: "transaction.delete", id: netflixDec });

    await w.fullSync();
    expectConverged(w);
    const tagId = idFor("tag", ["courses"]);
    expect(a.state.all("tag").filter((t) => t.id === tagId)).toHaveLength(1);
    expect(a.state.get("transaction", tx1)?.tags).toEqual([tagId]);
    expect(a.state.get("transaction", tx2)?.tags).toEqual([tagId]);
    expect(
      a.state
        .all("lineOverride")
        .filter((o) => o.lineId === X.lines.courses && o.month === JAN),
    ).toEqual([expect.objectContaining({ amount: 35_000 })]);
    expect(a.state.get("transaction", netflixDec)).toBeNull();
    expect(a.state.record("transaction", netflixDec)?.deletedAt).not.toBeNull();
    expect(
      a.state.get("transaction", idFor("transaction", [AUTOMATIC_LINE, JAN])),
    ).not.toBeNull();
    // Materializing again brings nothing back.
    await b.run({ type: "automatic.materialize" });
    expect(b.pending(10)).toEqual([]);
  });

  it("S3: a 60-day-offline device's edit of a purged transaction doesn't resurrect it", async () => {
    const w = await World.start(3);
    const [a, b, c] = [w.store(0), w.store(1), w.store(2)];
    const id = X.transactions.coursesDimanche;
    // B goes offline. A deletes the transaction; C sees it.
    await a.run({ type: "transaction.delete", id });
    await w.pushAll(0);
    await w.pullAll(2);
    // B, still offline, edits it later than the delete.
    w.wall += 20 * DAY;
    await b.run(expense(id, 9_999));
    // Thirty days on, A and C, caught up, wipe the tombstone's data: purged.
    w.wall += 15 * DAY;
    await w.pullAll(0);
    await w.pullAll(2);
    expect(await a.wipeTombstoneData(w.today)).toBe(1);
    expect(await c.wipeTombstoneData(w.today)).toBe(1);
    // Sixty days on, B comes back: its edit reaches the relay first.
    w.wall += 25 * DAY;
    await w.pushAll(1);
    await w.fullSync();

    for (const s of [a, b, c]) {
      expect(s.state.get("transaction", id)).toBeNull();
      const r = s.state.record("transaction", id);
      expect(r?.deletedAt).not.toBeNull();
      expect(r?.data).toBeNull();
    }
    expectConverged(w);
  });

  it("S3: a restore made while a device is offline survives that device's 30-day wipe", async () => {
    const w = await World.start(2);
    const [a, b] = [w.store(0), w.store(1)];
    const id = X.transactions.coursesDimanche;
    // B deletes the transaction, A pulls the delete, then A goes offline.
    await b.run({ type: "transaction.delete", id });
    await w.pushAll(1);
    await w.pullAll(0);
    // Day 5: B restores it and pushes.
    w.wall += 5 * DAY;
    expect("error" in (await b.run({ type: "transaction.restore", id }))).toBe(
      false,
    );
    await w.pushAll(1);
    // Day 31: A, still offline, isn't caught up: its 31-day-old tombstone stays whole.
    w.wall += 26 * DAY;
    expect(await a.wipeTombstoneData(w.today)).toBe(0);
    expect(a.meta.tombstonesWipedOn).toBeNull();
    await w.fullSync();
    // Caught up now: the restore came in, nothing left to wipe.
    expect(await a.wipeTombstoneData(w.today)).toBe(0);
    for (const s of [a, b]) {
      expect(s.state.get("transaction", id)?.amount).toBe(
        W.transactions.find((t) => t.id === id)?.amount,
      );
    }
    expectConverged(w);
  });

  it("S3: a pull made while the clock read 2030 doesn't keep the device caught up once corrected", async () => {
    const skew = Date.parse("2030-01-01T00:00:00.000Z") - T0;
    const w = await World.start(2, [skew, 0]);
    const [a, b] = [w.store(0), w.store(1)];
    const id = X.transactions.coursesDimanche;
    // B deletes the transaction and pushes; A, its clock in 2030, completes a pull.
    await b.run({ type: "transaction.delete", id });
    await w.pushAll(1);
    await w.pullAll(0);
    expect(a.meta.lastPulledAt?.startsWith("2030-")).toBe(true);
    // The relay answers clock_skew: A's clock is corrected. Then A goes offline.
    await a.setClockOffset(-skew);
    // Day 5: B restores the transaction and pushes.
    w.wall += 5 * DAY;
    expect("error" in (await b.run({ type: "transaction.restore", id }))).toBe(
      false,
    );
    await w.pushAll(1);
    // Day 31: A hasn't pulled since its clock was corrected: not caught up.
    w.wall += 26 * DAY;
    expect(await a.wipeTombstoneData(w.today)).toBe(0);
    expect(a.state.record("transaction", id)?.data).not.toBeNull();
    await w.fullSync();
    expect(await a.wipeTombstoneData(w.today)).toBe(0);
    for (const s of [a, b]) {
      expect(s.state.get("transaction", id)?.amount).toBe(
        W.transactions.find((t) => t.id === id)?.amount,
      );
    }
    expectConverged(w);
  });

  it("S3: a device's own pending write survives a pull of an older version", async () => {
    const w = await World.start(2);
    const [a, b] = [w.store(0), w.store(1)];
    const id = X.transactions.sortiesResto;
    await b.run(expense(id, 1_111));
    await w.pushAll(1);
    w.wall += 60_000;
    await a.run(expense(id, 2_222));
    await w.pullAll(0);
    expect(a.state.get("transaction", id)?.amount).toBe(2_222);
    expect(a.pending(10)).toHaveLength(1);
    await w.fullSync();
    expect(b.state.get("transaction", id)?.amount).toBe(2_222);
    expectConverged(w);
  });
});
