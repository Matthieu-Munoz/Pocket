// _J’ai mes 12 mots_ (pairing.md § The 12-word fallback; ledger Y4): once the
// words opened the key, the first sync's progress shows until the store has
// pulled to the end, then Home; never straight to Home.
import { describe, expect, it, vi } from "vitest";
import type { RelaySyncStatus } from "@/data/local-store";

vi.mock("@/safety/BackupParts", () => ({ saveBackupNow: async () => {} }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("expo-router", () => ({
  router: {},
  useLocalSearchParams: () => ({}),
  usePreventRemove: () => () => {},
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => null }));
vi.mock("@/ui/system/ConfirmDialog", () => ({ DiscardDialog: () => null }));
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("@/ui/system/TextField", () => ({ TextField: () => null }));
vi.mock("../parts", () => ({
  Page: () => null,
  Para: () => null,
  FirstSyncProgress: () => null,
  Appear: () => null,
  Note: () => null,
}));
vi.mock("../services", () => ({ unlockWithWords: async () => {} }));

const { wordsStage } = await import("./WordsEntryScreen");

const status = (over: Partial<RelaySyncStatus>): RelaySyncStatus => ({
  state: "idle",
  outbox: 0,
  quarantine: 0,
  lastSyncedAt: null,
  error: null,
  ...over,
});

describe("wordsStage", () => {
  it("the form until the words opened the key", () => {
    expect(wordsStage(false, status({}))).toBe("form");
  });

  it("then the first sync's progress while the store hasn't pulled to the end", () => {
    expect(wordsStage(true, status({ state: "sending", pulled: false }))).toBe(
      "progress",
    );
    expect(wordsStage(true, status({ state: "idle" }))).toBe("progress");
  });

  it("then Home, once pulled (or offline: Home says why)", () => {
    expect(wordsStage(true, status({ state: "idle", pulled: true }))).toBe(
      "home",
    );
    expect(wordsStage(true, status({ state: "offline" }))).toBe("home");
  });
});
