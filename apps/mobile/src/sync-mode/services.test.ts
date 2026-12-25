import { ApiError, ERROR_MESSAGES, type Id } from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { followMode, readMode, turnOffWith } from "./services";

const host = vi.hoisted(() => {
  const unread = { count: 0 };
  const ready = (pocketId: string) => ({
    phase: "ready",
    store: {
      meta: { pocketId },
      get quarantineCount() {
        return unread.count;
      },
    },
  });
  let phase = ready("a");
  const prefs = new Map<string, string>();
  const controller = {
    getPhase: () => phase,
    syncMode: vi.fn(async () => "cloud"),
    setSyncMode: vi.fn(async (_: string) => {}),
    pocketPref: async (name: string) => prefs.get(name) ?? null,
    keepOwnUnsent: vi.fn(async (_: { pulledSeq: number }) => 0),
    setPocketPref: vi.fn(async (name: string, value: string | null) => {
      if (value === null) prefs.delete(name);
      else prefs.set(name, value);
    }),
    getSyncStatus: () => ({ state: "idle", outbox: 0 }),
  };
  return {
    controller,
    prefs,
    claim: vi.fn(async () => "held"),
    unread,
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
  SYNC_OFF_PENDING_PREF: "pending",
  HOME_LABEL_PREF: "label",
  SYNC_STOPPED_PREF: "stopped",
  RESTORING_PREF: "restoring",
}));
vi.mock("@/data/auth", () => ({}));
vi.mock("@/keys/services", async () => {
  const { webCryptoProvider } = await import("@pocket/shared");
  return {
    keysApi: { me: host.me, pocketSyncMode: host.ask },
    provider: webCryptoProvider(globalThis.crypto),
    ensureClaimed: host.claim,
    newCopyHere: () => false,
    currentKey: async () => ({
      pocketId: "a",
      epoch: 1,
      dataKey: new Uint8Array(32).fill(3),
    }),
  };
});
vi.mock("expo-secure-store", () => ({ getItemAsync: host.uploading }));
vi.mock("./export-plain", () => ({}));
const mode = (syncMode: string) => ({
  pocket: {
    id: "a",
    keyEpoch: 1,
    pendingKeyEpoch: null as number | null,
    syncMode,
    homeDevice: syncMode === "local" ? { id: "phone", label: "phone" } : null,
  },
  deviceId: "phone",
  devices: [
    { id: "phone", label: "This" },
    { id: "other", label: "Other" },
  ],
});
beforeEach(() => {
  vi.clearAllMocks();
  host.prefs.clear();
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

it.each([
  [
    "rows this phone can't read",
    () => {
      host.unread.count = 1;
    },
  ],
  [
    "a key that isn't the Pocket's",
    () => void host.claim.mockResolvedValueOnce("other"),
  ],
  [
    "a key change under way elsewhere",
    () =>
      void host.me.mockResolvedValue({
        ...mode("cloud"),
        pocket: { ...mode("cloud").pocket, pendingKeyEpoch: 2 },
      }),
  ],
])("never asks the server to remove its copy with %s", async (_, given) => {
  given();
  expect(await turnOffWith("other" as Id)).toBe("notCaughtUp");
  expect(host.ask).not.toHaveBeenCalled();
  host.unread.count = 0;
});

it("shows this phone's key before it reads what the Pocket does", async () => {
  host.claim.mockRejectedValueOnce(new Error("offline"));
  await expect(readMode()).rejects.toThrow("offline");
  expect(host.me).not.toHaveBeenCalled();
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
  expect(host.prefs.size).toBe(0);
});

it("keeps the change pending on a page that isn't Pocket's answer: the next mode read settles it", async () => {
  host.ask.mockRejectedValueOnce(
    new ApiError(403, "server", ERROR_MESSAGES.network),
  );
  await expect(turnOffWith("other" as Id)).rejects.toThrow(ApiError);
  expect(host.controller.setSyncMode.mock.calls).toEqual([["local"]]);
  expect(host.prefs.size).toBe(1);
});

it("recovers another home's missing changes on a fresh mode read and only then clears the stop", async () => {
  host.ask.mockRejectedValueOnce(new Error("reply lost"));
  await expect(turnOffWith("other" as Id)).rejects.toThrow("reply lost");
  host.activate("a");
  host.controller.syncMode.mockResolvedValue("local");
  const remote = mode("local");
  host.me.mockResolvedValue({
    ...remote,
    pocket: {
      ...remote.pocket,
      homeDevice: { id: "other", label: "Other", pulledSeq: 42 },
    },
  });
  host.controller.keepOwnUnsent.mockRejectedValueOnce(new Error("full"));
  await expect(followMode()).rejects.toThrow("full");
  expect(host.prefs.get("pending")).toBeTruthy();
  expect(await followMode()).toBe("/sync/elsewhere");
  expect(await readMode()).toMatchObject({
    screen: "stopped",
    stoppedFrom: "here",
  });
  expect(host.controller.keepOwnUnsent.mock.calls).toEqual([
    [{ pulledSeq: 42 }],
    [{ pulledSeq: 42 }],
  ]);
  expect(host.prefs.get("pending")).toBeUndefined();
});

it("a second submit cannot replace the first request while its answer is pending", async () => {
  const wait = Promise.withResolvers<never>();
  const entered = Promise.withResolvers<void>();
  host.ask.mockImplementationOnce(() => {
    entered.resolve();
    return wait.promise;
  });
  const first = turnOffWith("other" as Id);
  await entered.promise;
  expect(await turnOffWith("other" as Id)).toBe("notCaughtUp");
  wait.reject(new ApiError(409, "home_stopped", "refused"));
  expect(await first).toBe("homeStopped");
  expect(host.ask).toHaveBeenCalledTimes(1);
});

it.each([1, 2])(
  "only resumes a cloud copy on the original key epoch after interruption (%i)",
  async (keyEpoch) => {
    host.ask.mockRejectedValueOnce(new Error("reply lost"));
    await expect(turnOffWith("other" as Id)).rejects.toThrow("reply lost");
    host.controller.syncMode.mockResolvedValue("local");
    const cloud = mode("cloud");
    host.me.mockResolvedValue({
      ...cloud,
      pocket: { ...cloud.pocket, keyEpoch },
    });
    await followMode();
    expect(host.controller.setSyncMode.mock.calls).toEqual(
      keyEpoch === 1 ? [["local"], ["cloud"]] : [["local"]],
    );
  },
);
