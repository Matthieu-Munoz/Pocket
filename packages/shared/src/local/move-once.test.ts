// A plan move runs once per client id (Phase 7, ledger R2): it is relative
// (10 € more on one line, 10 € less on another), so the store itself answers
// a repeated id and writes nothing, in this launch and after the store is
// opened again. It keeps the ids of the last moves in its meta, of this
// device alone, written with the move's rows.
import { afterEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import { DEC, Ledger } from "../commands/ledger.testkit";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import { type Id, POCKET_TIME_ZONE, todayIn } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import { LocalStore, MOVES_KEPT } from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";

const L = X.lines;
const NOW = Date.parse("2026-12-10T18:00:00.000Z");
const idOf = (n: number) =>
  `0193a5b2-7c00-7000-8000-0000000a${n.toString(16).padStart(4, "0")}` as Id;

const stores: LocalStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
});

/** A device holding the example world, its adapter kept to open it again. */
async function device() {
  const ledger = new Ledger();
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const adapter = new MemoryAdapter();
  const open = async () => {
    const store = await LocalStore.open(adapter, p, keys, {
      pocketId: TEST_POCKET_ID,
      deviceId: ledger.deviceId,
      wallMs: () => NOW,
      today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
      newId: () => ledger.newId(),
    });
    stores.push(store);
    return store;
  };
  const store = await open();
  const rows = await Promise.all(
    [...ledger.records.values()].map((r) =>
      sealedRow({ slotOf, sealRecord }, p, keys, r),
    ),
  );
  await store.applyPulled(rows, 1, { complete: true });
  return { adapter, store, open };
}

/** 10 € from Coiffeur (25 €) to Sorties (60 €), in décembre. */
const move = (id: Id | undefined, amount = 1000) => ({
  type: "plan.move" as const,
  body: {
    ...(id ? { id } : {}),
    month: DEC,
    fromLineId: L.coiffeur,
    toLineId: L.sorties,
    amount,
  },
});
const planned = (store: LocalStore) =>
  Object.fromEntries(
    store.state
      .all("lineOverride")
      .filter(
        (o) =>
          o.month === DEC &&
          (o.lineId === L.coiffeur || o.lineId === L.sorties),
      )
      .map((o) => [o.lineId === L.coiffeur ? "coiffeur" : "sorties", o.amount]),
  );
const ONCE = { coiffeur: 1500, sorties: 7000 };

describe("plan.move runs once per id (R2)", () => {
  it("run twice: the money moves once, and the repeat answers what undo needs", async () => {
    const { adapter, store } = await device();
    let told = 0;
    store.subscribe(() => {
      told++;
    });
    const first = await store.run(move(idOf(1)));
    if ("error" in first) throw new Error(first.message);
    expect(planned(store)).toEqual(ONCE);
    expect(first.writes).toHaveLength(2);
    const commits = adapter.commits.length;

    let counted = 0;
    const again = await store.run(move(idOf(1)), {
      beforeEmit: () => {
        counted++;
      },
    });
    expect(again).toEqual({ result: first.result, writes: [], notes: [] });
    expect(planned(store)).toEqual(ONCE);
    expect(adapter.commits).toHaveLength(commits);
    expect(told).toBe(1);
    expect(counted).toBe(0);
  });

  it("two runs sent at once (a double tap) move once", async () => {
    const { store } = await device();
    const [a, b] = await Promise.all([
      store.run(move(idOf(1))),
      store.run(move(idOf(1))),
    ]);
    if ("error" in a || "error" in b) throw new Error("refused");
    expect(b.result).toEqual(a.result);
    expect(b.writes).toEqual([]);
    expect(planned(store)).toEqual(ONCE);
  });

  it("run again once the store is opened again: refused as already done, nothing written", async () => {
    const { adapter, store, open } = await device();
    await store.run(move(idOf(1)));
    store.close();

    const again = await open();
    const commits = adapter.commits.length;
    expect(await again.run(move(idOf(1)))).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.moveDone,
    });
    expect(planned(again)).toEqual(ONCE);
    expect(adapter.commits).toHaveLength(commits);
    // Another id is another move.
    expect("result" in (await again.run(move(idOf(2))))).toBe(true);
    expect(planned(again)).toEqual({ coiffeur: 500, sorties: 8000 });
  });

  it("a refused move keeps no id: the same sheet sends it again with a smaller amount", async () => {
    const { adapter, store } = await device();
    expect(await store.run(move(idOf(1), 900_000))).toMatchObject({
      error: "invalid",
    });
    expect(adapter.meta?.movesDone).toBeUndefined();
    expect("result" in (await store.run(move(idOf(1))))).toBe(true);
    expect(planned(store)).toEqual(ONCE);
  });

  it("the id lands with the move's rows, or neither does", async () => {
    const { adapter, store } = await device();
    adapter.failCommits = 1;
    await expect(store.run(move(idOf(1)))).rejects.toThrow("commit failed");
    expect(adapter.meta?.movesDone).toBeUndefined();

    expect("result" in (await store.run(move(idOf(1))))).toBe(true);
    const tx = adapter.commits.at(-1);
    expect(tx?.put).toHaveLength(2);
    expect(tx?.meta?.movesDone).toEqual([idOf(1)]);
    expect(planned(store)).toEqual(ONCE);
  });

  it("a move with no id runs each time, as before, and keeps nothing", async () => {
    const { adapter, store } = await device();
    await store.run(move(undefined));
    await store.run(move(undefined));
    expect(planned(store)).toEqual({ coiffeur: 500, sorties: 8000 });
    expect(adapter.meta).not.toHaveProperty("movesDone");
  });

  it("keeps the last ids only, and nothing of the move but its id", async () => {
    const { adapter, store, open } = await device();
    for (let n = 1; n <= MOVES_KEPT + 3; n++) {
      expect("result" in (await store.run(move(idOf(n), 1)))).toBe(true);
    }
    expect(adapter.meta?.movesDone).toEqual(
      Array.from({ length: MOVES_KEPT }, (_, i) => idOf(i + 4)),
    );
    store.close();
    const again = await open();
    expect(await again.run(move(idOf(4), 1))).toMatchObject({
      error: "conflict",
    });
    // Kept across the next commits of the meta.
    await again.run(move(idOf(900), 1));
    expect(adapter.meta?.movesDone).toHaveLength(MOVES_KEPT);
    expect(adapter.meta?.movesDone?.at(-1)).toBe(idOf(900));
  });

  it("is of this device alone: in no record, so never sealed, sent or exported", async () => {
    const { store } = await device();
    await store.run(move(idOf(1)));
    const unsent = await store.unsentRecords();
    expect(unsent).toHaveLength(2);
    expect(JSON.stringify(unsent)).not.toContain(idOf(1));
    expect(JSON.stringify(store.state.records("meta"))).not.toMatch(
      /movesDone/,
    );
  });

  it("a store written before it opens, and moves", async () => {
    const { adapter, store, open } = await device();
    store.close();
    expect(adapter.meta).not.toHaveProperty("movesDone");
    const again = await open();
    expect("result" in (await again.run(move(idOf(1))))).toBe(true);
    expect(planned(again)).toEqual(ONCE);
  });
});
