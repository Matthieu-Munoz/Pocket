import { ApiError, type Id } from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { followMode, turnOffWith } from "./services";

const host = vi.hoisted(() => {
  const ready = (pocketId: string) => ({
    phase: "ready",
    store: { meta: { pocketId } },
  });
  let phase = ready("a");
  const controller = {
    getPhase: () => phase,
    syncMode: vi.fn(async () => "cloud"),
    setSyncMode: vi.fn(async (_: string) => {}),
    pocketPref: async () => null,
    setPocketPref: vi.fn(async () => {}),
    getSyncStatus: () => ({ state: "idle", outbox: 0 }),
  };
  return {
    controller,
    activate: (pocketId: string) => {
      phase = ready(pocketId);
    },
    me: vi.fn(),
    ask: vi.fn(),
    uploading: vi.fn(),
  };
});
vi.mock("@/data/local-store/device", () => ({
  localController: () => host.controller,
}));
vi.mock("@/data/local-store", () => ({}));
vi.mock("@/data/local-store/controller", () => ({
  HOME_LABEL_PREF: "label",
  SYNC_STOPPED_PREF: "stopped",
}));
vi.mock("@/data/auth", () => ({}));
vi.mock("@/keys/services", () => ({
  keysApi: { me: host.me, pocketSyncMode: host.ask },
}));
vi.mock("expo-secure-store", () => ({ getItemAsync: host.uploading }));
vi.mock("./export-plain", () => ({}));
const mode = (syncMode: string) => ({
  pocket: {
    id: "a",
    syncMode,
    homeDevice: syncMode === "local" ? { id: "phone", label: "phone" } : null,
  },
  deviceId: "phone",
  devices: [{ id: "other", label: "Other" }],
});
beforeEach(() => {
  vi.clearAllMocks();
  host.activate("a");
  host.controller.syncMode.mockResolvedValue("cloud");
  host.me.mockResolvedValue(mode("cloud"));
  host.uploading.mockResolvedValue(null);
});

it.each(["b", "a"])(
  "ignores an old cloud decision after replacing the store with %s",
  async (next) => {
    const wait = Promise.withResolvers<null>();
    const entered = Promise.withResolvers<void>();
    host.uploading.mockImplementationOnce(() => {
      entered.resolve();
      return wait.promise;
    });
    const follow = followMode();
    await entered.promise;
    host.activate(next);
    host.controller.syncMode.mockResolvedValue("local");
    wait.resolve(null);
    expect(await follow).toBeNull();
    expect(host.controller.setSyncMode).not.toHaveBeenCalled();
    expect(host.controller.setPocketPref).not.toHaveBeenCalled();
  },
);
it("does not apply the previous home to a new Pocket", async () => {
  const wait = Promise.withResolvers<ReturnType<typeof mode>>();
  host.me.mockReturnValueOnce(wait.promise);
  const old = followMode();
  host.activate("b");
  wait.resolve(mode("local"));
  expect(await old).toBeNull();
  expect(host.controller.setSyncMode).not.toHaveBeenCalled();
});
it("keeps local mode on the intended home", async () => {
  host.me.mockResolvedValue(mode("local"));
  expect(await followMode()).toBeNull();
  expect(host.controller.setSyncMode).toHaveBeenCalledExactlyOnceWith("local");
});

it("a late cloud response loses to a fresher local read on the same store", async () => {
  const wait = Promise.withResolvers<null>();
  const entered = Promise.withResolvers<void>();
  host.uploading.mockImplementationOnce(() => {
    entered.resolve();
    return wait.promise;
  });
  const old = followMode();
  await entered.promise;
  host.me.mockResolvedValue(mode("local"));
  await followMode();
  host.controller.syncMode.mockResolvedValue("local");
  wait.resolve(null);
  expect(await old).toBeNull();
  expect(host.controller.setSyncMode).toHaveBeenCalledExactlyOnceWith("local");
});

it("does not ask the server to remove its copy if local mode cannot be persisted", async () => {
  host.controller.setSyncMode.mockRejectedValueOnce(new Error("locked"));
  await expect(turnOffWith("other" as Id)).rejects.toThrow("locked");
  expect(host.ask).not.toHaveBeenCalled();
});
it("restores the original mode when the server refuses a stopped phone", async () => {
  host.ask.mockRejectedValueOnce(new ApiError(409, "home_stopped", "refused"));
  expect(await turnOffWith("other" as Id)).toBe("homeStopped");
  expect(host.controller.setSyncMode.mock.calls).toEqual([
    ["local"],
    ["cloud"],
  ]);
  expect(host.controller.setPocketPref).not.toHaveBeenCalled();
});
