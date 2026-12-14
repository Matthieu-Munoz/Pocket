import { DatabaseSync } from "node:sqlite";
import { type Id, type IsoDate, LocalStore } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { benchWrites, openBench, seedBench, worldImport } from "./bench";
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
});
