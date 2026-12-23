import { expect, it } from "vitest";
import { Ledger } from "../commands/ledger.testkit";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { PullSession } from "./pull";
import { LocalStore } from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";

it.each(["first", "later", "repair"])(
  "waits for the custom first payment after an interrupted %s pull and restart",
  async (mode) => {
    const ledger = new Ledger([]);
    ledger.at("2028-01-05" as IsoDate);
    ledger.ok({ type: "settings.startDay", body: { startDay: 5 } });
    const account = ledger.ok({
      type: "account.create",
      body: {
        name: "Courant",
        kind: "current",
        startingBalance: 100000,
        startingDate: ledger.today,
      },
    });
    const group = ledger.ok({
      type: "group.create",
      body: { name: "Plan", icon: "subscriptions", color: "menthe" },
    });
    ledger.ok({ type: "setup.patch", body: { done: true } });
    const payments = [30000, 10000, 10000, 10000];
    const { line } = ledger.ok({
      type: "instalment.create",
      body: {
        name: "Canapé",
        accountId: account.id,
        groupId: group.id,
        dueDay: 11,
        total: 60000,
        payments,
        firstMonth: "2028-01" as MonthKey,
      },
    });
    const p = testProvider();
    const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
    const adapter = new MemoryAdapter();
    const open = () =>
      LocalStore.open(adapter, p, keys, {
        pocketId: TEST_POCKET_ID,
        deviceId: ledger.deviceId,
        wallMs: () => Date.parse("2028-04-18T12:00:00Z"),
        today: () => "2028-04-18" as IsoDate,
        newId: () => ledger.newId(),
      });
    const records = [...ledger.records.values()];
    const delayed = ledger.state
      .records("lineOverride")
      .find((row) => row.data?.amount === 30000);
    if (!delayed) throw new Error("Missing first payment override");
    const seal = (r: (typeof records)[number]) =>
      sealedRow({ slotOf, sealRecord }, p, keys, r);
    const rows = await Promise.all(
      records.filter((r) => r.id !== delayed.id).map(seal),
    );
    const last = await seal(delayed);
    let store = await open();
    if (mode !== "first")
      await store.applyPulled([], 1, { complete: true, receipt: "prior" });
    const page = {
      seq: 2,
      head: 3,
      records: rows,
      more: true,
      receipt: "next",
      ...(mode === "repair" && { replay: true as const }),
    };
    const first = new PullSession(store).apply(page);
    const auto = { type: "automatic.materialize" } as const;
    const during = store.run(auto);
    await first;
    await during;
    expect(store.firstPullDone).toBe(mode !== "first");
    expect(store.meta.lastPulledAt).toBeNull();
    expect(store.meta.pullIncomplete).toBe(true);
    expect(store.state.all("transaction")).toEqual([]);
    expect(store.outboxCount).toBe(0);
    store.close();
    store = await open();
    const finish = async () => {
      const pull = new PullSession(store);
      if (mode === "repair") await pull.apply(page);
      await pull.apply({
        seq: 3,
        head: 3,
        more: false,
        records: [last],
        receipt: "complete",
      });
    };
    if (mode !== "repair") {
      adapter.failCommits = 1;
      await expect(finish()).rejects.toThrow("commit failed");
    }
    await store.run(auto);
    expect(store.state.all("transaction")).toEqual([]);
    await finish();
    expect(store.meta.pullIncomplete).toBe(false);
    expect(store.meta.lastPulledAt).not.toBeNull();
    await store.run(auto);
    await store.run(auto);
    const posted = store.state
      .all("transaction")
      .filter((r) => r.lineId === line.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    expect(posted.map((r) => r.amount)).toEqual(payments);
    expect(posted.map((r) => r.date)).toEqual([
      "2028-01-11",
      "2028-02-11",
      "2028-03-11",
      "2028-04-11",
    ]);
    store.close();
  },
);

it("a direct backup import without a relay does not put offline automatic entries on hold", async () => {
  const ledger = new Ledger();
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const store = await LocalStore.open(new MemoryAdapter(), p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: ledger.deviceId,
    wallMs: () => Date.parse("2026-12-30T12:00:00Z"),
    today: () => "2026-12-30" as IsoDate,
    newId: () => ledger.newId(),
  });
  const rows = await Promise.all(
    [...ledger.records.values()].map((record) =>
      sealedRow({ slotOf, sealRecord }, p, keys, record),
    ),
  );
  await store.applyPulled(rows, store.cursor);
  expect(store.meta.pullIncomplete).toBeUndefined();
  expect(store.firstPullDone).toBe(false);
  const before = store.state.all("transaction").length;
  const result = await store.run({ type: "automatic.materialize" });
  expect(result).not.toHaveProperty("error");
  expect(store.state.all("transaction").length).toBeGreaterThan(before);
  store.close();
});
