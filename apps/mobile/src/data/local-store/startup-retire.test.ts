// The launch removes the old cache's file once the owner's migration is
// done (local-first, Task RMT1; keys' progress item says `done`), and the
// sign-out then counts nothing of it without creating it again.
import { describe, expect, it, vi } from "vitest";

const secureItems = vi.hoisted(
  () => new Map<string, string>([["pocket.migration.v1", "done"]]),
);
vi.mock("@/safety/services", () => ({ saveBackup: async () => "saved" }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => secureItems.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    secureItems.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    secureItems.delete(k);
  },
}));
vi.mock("expo-crypto", () => ({}));
// The keys' services reach the native modules: what a sign-out asks of them.
vi.mock("@/keys/services", () => ({
  unnotedWords: async () => false,
  wordsWait: async () => null,
  finishWords: async () => {},
  otherDevices: async () => false,
  provider: {},
  keysApi: {},
  currentKey: async () => null,
  heldKey: async () => null,
  ensureClaimed: async () => "none",
}));
vi.mock("../../../modules/google-sign-in", () => ({
  signInWithGoogle: vi.fn(),
  clearGoogleCredential: vi.fn(async () => {}),
}));
const controller = vi.hoisted(() => ({
  unsentCount: async () => 0,
  wipe: async () => {},
  closeKeys: () => () => {},
  sync: () => null,
  syncMode: async () => "cloud" as const,
}));
vi.mock("./device", () => ({
  setBeforeSync: vi.fn(),
  localController: () => controller,
  setLocalSession: vi.fn(),
}));
const old = vi.hoisted(() => ({
  exists: true,
  removed: [] as string[],
  opened: 0,
  closed: 0,
  unreadable: 0,
}));
vi.mock("expo-file-system", () => ({
  File: class {
    get exists() {
      return old.exists;
    }
  },
}));
vi.mock("expo-sqlite", () => ({
  defaultDatabaseDirectory: "/data/user/0/fr.pocket/files/SQLite",
  deleteDatabaseAsync: async (name: string) => {
    old.removed.push(name);
    old.exists = false;
  },
  openDatabaseAsync: async () => {
    old.opened++;
    if (!old.exists)
      throw new Error("the old cache isn't opened once it is gone");
    return {
      getAllAsync: async (sql: string) => [
        { n: sql.includes("ops_unreadable") ? old.unreadable : 0 },
      ],
      closeAsync: async () => {
        old.closed++;
      },
    };
  },
}));

const { localDataPort } = await import("../auth");
const { oldCacheRetired } = await import("./startup");

describe("the launch after the migration", () => {
  it("removes pocket.db, then the sign-out counts nothing of it without opening it", async () => {
    expect(await oldCacheRetired).toBe("removed");
    expect(old.removed).toEqual(["pocket.db"]);
    expect(await localDataPort().unsent()).toBe(0);
    await localDataPort().wipe();
    expect(old.opened).toBe(1);
    expect(old.closed).toBe(1);
  });
});

it("defers background removal if a migration opened the file during launch", async () => {
  vi.resetModules();
  old.exists = true;
  old.removed = [];
  const { onOldStoreRelease, releaseOldStore } = await import(
    "./old-store-release"
  );
  const release = vi.fn(async () => {});
  onOldStoreRelease(release);
  const launch = await import("./startup");
  expect(await launch.oldCacheRetired).toBe("kept");
  expect(old.removed).toEqual([]);
  expect(release).not.toHaveBeenCalled();
  await releaseOldStore();
  expect(release).toHaveBeenCalledTimes(1);
});

it("a done marker does not erase unreadable changes, even when the owner migration was skipped", async () => {
  vi.resetModules();
  old.exists = true;
  old.unreadable = 1;
  old.removed = [];
  const launch = await import("./startup");
  expect(await launch.oldCacheRetired).toBe("kept");
  expect(old.removed).toEqual([]);
  const { localDataPort: port } = await import("../auth");
  expect(await port().unsent()).toBe(1);
});
