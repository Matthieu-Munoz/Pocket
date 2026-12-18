import { DatabaseSync } from "node:sqlite";
import {
  closePreviewOf,
  type Id,
  type IsoDate,
  LocalStore,
  type MonthKey,
  monthSummaryOf,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  BENCH_DEVICE_ID,
  BENCH_POCKET_ID,
  benchWrites,
  launchBench,
  openBench,
  seedBench,
  worldImport,
} from "./bench";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
  testKeys,
} from "./test-support";

describe("the emulator bench", () => {
  it("seeds N records, opens from the journal, then from the snapshot", async () => {
    const raw = new DatabaseSync(":memory:");
    const adapter = createSqliteAdapter(testDb(raw));
    expect(await seedBench(adapter, provider, TEST_DATA_KEY, 1_200)).toBe(
      1_200,
    );
    const perf = () => performance.now();
    const first = await openBench(adapter, provider, TEST_DATA_KEY, perf);
    const second = await openBench(
      createSqliteAdapter(testDb(raw)),
      provider,
      TEST_DATA_KEY,
      perf,
    );
    expect(second.records).toBe(first.records);
    expect(first.records).toBeGreaterThan(1_000);
    first.store.close();
    second.store.close();
  });

  it("times a launch as the app's: the database's open, the key, the meta and the store", async () => {
    const raw = new DatabaseSync(":memory:");
    await seedBench(
      createSqliteAdapter(testDb(raw)),
      provider,
      TEST_DATA_KEY,
      300,
    );
    const items = new Map<string, string>();
    const secure: SecureStoreLike = {
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => {
        items.set(k, v);
      },
      deleteItemAsync: async (k) => {
        items.delete(k);
      },
    };
    const keys = createKeyStore(secure, "pocket.benchColdKey.v1");
    await keys.save({
      pocketId: BENCH_POCKET_ID,
      deviceId: BENCH_DEVICE_ID,
      epoch: 1,
      dataKey: TEST_DATA_KEY,
    });
    let clock = 1_000;
    const opened = await launchBench(
      async () => {
        clock += 40; // the database's open
        return createSqliteAdapter(testDb(raw));
      },
      keys,
      provider,
      () => clock,
    );
    expect(opened.ms).toBeGreaterThanOrEqual(40);
    expect(opened.records).toBeGreaterThan(200);
    opened.store.close();
  });

  it("every write kind runs over the imported world", async () => {
    let n = 0;
    const newId = () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id;
    const store = await LocalStore.open(
      createSqliteAdapter(testDb()),
      provider,
      await testKeys(),
      {
        pocketId: TEST_POCKET_ID,
        deviceId: TEST_DEVICE_ID,
        wallMs: () => Date.parse("2026-12-13T10:00:00.000Z") + n,
        today: () => "2026-12-13" as IsoDate,
        newId,
      },
    );
    const imported = await store.run(worldImport() as never);
    expect("error" in imported ? imported : "ok").toBe("ok");
    for (const command of benchWrites(newId)) {
      const outcome = await store.run(command as never);
      expect([
        command.type,
        "error" in outcome ? outcome.message : "ok",
      ]).toEqual([command.type, "ok"]);
    }
    store.close();
  });

  it("imports novembre's transactions too: 126,40 € closed, −12 € late, 114,40 € reopened", async () => {
    const store = await LocalStore.open(
      createSqliteAdapter(testDb()),
      provider,
      await testKeys(),
      {
        pocketId: TEST_POCKET_ID,
        deviceId: TEST_DEVICE_ID,
        wallMs: () => Date.parse("2026-12-13T10:00:00.000Z"),
        today: () => "2026-12-13" as IsoDate,
        newId: () => "01939a00-0000-7000-8000-00000000c105" as Id,
      },
    );
    await store.run(worldImport() as never);
    const today = "2026-12-13" as IsoDate;
    const november = "2026-11" as MonthKey;
    // As the web seed (close.spec.ts): the close's 126,40 € and the 12 €
    // added on 8 décembre as its only late change, not the whole month.
    const closed = monthSummaryOf(store.state, november, today);
    expect(closed?.close?.snapshot.leftover).toBe(12_640);
    expect(closed?.lateChange).toBe(-1_200);
    const reopened = await store.run({
      type: "month.reopen",
      month: november,
    } as never);
    expect("error" in reopened ? reopened : "ok").toBe("ok");
    expect(monthSummaryOf(store.state, november, today)?.status).toBe("open");
    const preview = closePreviewOf(store.state, november, today);
    expect("leftover" in preview ? preview.leftover : preview).toBe(11_440);
    store.close();
  });
});
