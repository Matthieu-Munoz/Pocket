// Exercise the migration's flush callback without entering any later steps.
import { beforeEach, expect, it, vi } from "vitest";
import { releaseOldStore } from "@/data/local-store/old-store-release";
import { runOwnerMigration } from "./services";

const legacy = vi.hoisted(() => ({
  start: vi.fn(),
  syncNow: vi.fn(),
  getStatus: () => ({ queued: 0 }),
}));
const getStore = vi.hoisted(() => vi.fn(() => legacy));
vi.mock("@/data/device", () => ({ dataStore: getStore }));
vi.mock("@/data/local-store/old-cache-file", () => ({
  oldCacheMayExist: () => true,
}));
vi.mock("@/data/local-store", () => ({}));
vi.mock("@/data/local-store/device", () => ({ localController: () => ({}) }));
vi.mock("@/data/auth", () => ({ getSessionToken: vi.fn() }));
vi.mock("@/data/api", () => ({
  API_URL: "https://example.invalid",
  apiFetch: vi.fn(),
}));
vi.mock("@/crypto/provider", () => ({ cryptoProvider: () => ({}) }));
vi.mock("../../modules/pocket-print", () => ({}));
vi.mock("expo-device", () => ({}));
vi.mock("expo-secure-store", () => ({}));
vi.mock("@pocket/shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@pocket/shared")>()),
  migrateFromLegacy: async (deps: { flushQueue(): Promise<void> }) => {
    await Promise.resolve();
    await deps.flushQueue();
    return { status: "done" };
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const migrate = () =>
  runOwnerMigration({ onStep: vi.fn(), onChecked: vi.fn() });

it("does not reopen the file if released while migration progress loads", async () => {
  const running = migrate();
  await releaseOldStore();
  await expect(running).rejects.toThrow();
  expect(getStore).not.toHaveBeenCalled();
});

it("stops a migration released during legacy startup before it acquires a second store", async () => {
  legacy.start.mockImplementationOnce(() => releaseOldStore());
  await expect(migrate()).rejects.toThrow();
  expect(getStore).toHaveBeenCalledTimes(1);
  expect(legacy.syncNow).not.toHaveBeenCalled();
});

it("does not advance a migration released during sync", async () => {
  legacy.syncNow.mockImplementationOnce(() => releaseOldStore());
  await expect(migrate()).rejects.toThrow();
  expect(legacy.syncNow).toHaveBeenCalledTimes(1);
});

it("flushes the same live store it opened", async () => {
  await expect(migrate()).resolves.toMatchObject({ status: "done" });
  expect(getStore).toHaveBeenCalledTimes(1);
  expect(legacy.syncNow).toHaveBeenCalledTimes(1);
});
