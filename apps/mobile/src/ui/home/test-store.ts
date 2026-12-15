// Test only: a real local store (node:sqlite, the vectors' key) holding the
// example world, imported as the first-run migration would (`legacy.import`
// of its export). Imported by *.test.ts files only.
import { DatabaseSync } from "node:sqlite";
import {
  exportDataFrom,
  type Id,
  type IsoDate,
  type LocalStore,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import {
  createLocalController,
  type LocalController,
} from "@/data/local-store/controller";
import { createKeyStore } from "@/data/local-store/key-store";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "@/data/local-store/test-support";

export type WorldStore = {
  store: LocalStore;
  controller: LocalController;
  /** Moves the store's clock and today (`2027-01-06`…). */
  setToday(today: IsoDate): void;
  /** A minute later, the same day. */
  wait(): void;
};

/** The example world, imported into a fresh store. */
export async function worldStore(
  today: IsoDate = W.today as IsoDate,
): Promise<WorldStore> {
  const world = await emptyStore(today);
  await world.store.run({
    type: "legacy.import",
    body: exportDataFrom(stateFromWorld(W)),
  });
  return world;
}

/** A fresh store with the vectors' key, nothing in it. */
export async function emptyStore(
  today: IsoDate = W.today as IsoDate,
): Promise<WorldStore> {
  let n = 0;
  let day = today;
  let waited = 0;
  const items = new Map<string, string>();
  const relay = new FakeRelay();
  const controller = createLocalController({
    adapter: async () =>
      createSqliteAdapter(testDb(new DatabaseSync(":memory:"))),
    keys: createKeyStore({
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => {
        items.set(k, v);
      },
      deleteItemAsync: async (k) => {
        items.delete(k);
      },
    }),
    provider,
    relay: {
      pull: async (after) => relay.pull(after),
      push: async (rows) => relay.push(rows),
    },
    wallMs: () => Date.parse(`${day}T10:00:00.000Z`) + waited + n,
    today: () => day,
    newId: () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
  });
  const store = await controller.startWithKey({
    pocketId: TEST_POCKET_ID,
    deviceId: TEST_DEVICE_ID,
    epoch: 1,
    dataKey: TEST_DATA_KEY,
  });
  controller.sync()?.stop();
  return {
    store,
    controller,
    setToday: (next) => {
      day = next;
    },
    wait: () => {
      waited += 60_000;
    },
  };
}
