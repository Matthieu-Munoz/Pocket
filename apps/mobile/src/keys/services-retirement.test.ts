// Exercise the migration's flush callback without entering any later steps.
import { ApiError } from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";
import {
  onOldStoreRelease,
  releaseOldStore,
} from "@/data/local-store/old-store-release";
import { NotLegacyOwnerError } from "./migration-key";
import { keysApi, runOwnerMigration } from "./services";

const legacy = vi.hoisted(() => ({
  start: vi.fn(),
  syncNow: vi.fn(),
  getStatus: vi.fn(),
}));
const durable = vi.hoisted(() => vi.fn(async () => 0));
const getStore = vi.hoisted(() => vi.fn(() => legacy));
vi.mock("@/data/device", () => ({ dataStore: getStore }));
vi.mock("@/data/local-store/old-cache-file", () => ({
  oldCacheMayExist: () => true,
  withOldCache: durable,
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
  legacy.getStatus.mockReturnValue({ queued: 0, failed: 0 });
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

it.each([
  { failed: 1 },
  { unreadable: 1 },
  { storageTrouble: true },
  { queued: 1 },
])(
  "the owner cannot advance past %j, but can retry after recovery",
  async (status) => {
    legacy.getStatus.mockReturnValueOnce({ queued: 0, failed: 0, ...status });
    const close = vi.fn(async () => {});
    onOldStoreRelease(close);
    const probe = vi
      .spyOn(keysApi, "legacyExport")
      .mockResolvedValueOnce({} as never);
    try {
      await expect(migrate()).rejects.toThrow(/queue/);
      expect(close).toHaveBeenCalledTimes(1);
      await expect(migrate()).resolves.toMatchObject({ status: "done" });
      expect(probe).toHaveBeenCalledTimes(1);
    } finally {
      probe.mockRestore();
      await releaseOldStore();
    }
  },
);

it("only the export's 403 permits skipping a blocked queue", async () => {
  legacy.getStatus.mockReturnValue({ queued: 0, failed: 1 });
  const probe = vi
    .spyOn(keysApi, "legacyExport")
    .mockRejectedValueOnce(new ApiError(403, "forbidden", "no"))
    .mockRejectedValueOnce(new ApiError(503, "server", "offline"));
  try {
    await expect(migrate()).rejects.toBeInstanceOf(NotLegacyOwnerError);
    await expect(migrate()).rejects.toMatchObject({ status: 503 });
  } finally {
    probe.mockRestore();
  }
});

it.each(["unsent", "unreadable"])(
  "checks for %s operations on disk even if the status looks empty",
  async (reason) => {
    if (reason === "unsent") durable.mockResolvedValueOnce(1);
    else durable.mockRejectedValueOnce(new Error("locked"));
    const probe = vi
      .spyOn(keysApi, "legacyExport")
      .mockResolvedValueOnce({} as never);
    try {
      await expect(migrate()).rejects.toThrow(/queue/);
    } finally {
      probe.mockRestore();
    }
  },
);
