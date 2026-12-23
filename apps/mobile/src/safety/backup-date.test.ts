import { expect, it, vi } from "vitest";
import { renderHook } from "@/keys/test-hooks";
import { useLastBackup } from "./BackupParts";

const host = vi.hoisted(() => ({
  read: vi.fn(),
  key: "a",
  focus: () => () => {},
  blur: () => {},
  notify: () => {},
}));
vi.mock("react", async () => (await import("@/keys/test-hooks")).hooks);
vi.mock("expo-router", () => ({
  useFocusEffect: (focus: () => () => void) => {
    if (host.focus !== focus) {
      host.focus = focus;
      host.blur = focus();
    }
  },
}));
vi.mock("react-native", () => ({ StyleSheet: { create: (x: unknown) => x } }));
vi.mock("@/data/local-store", () => ({}));
vi.mock("@/ui/fonts", () => ({}));
vi.mock("@/ui/settings/SettingsBlock", () => ({}));
vi.mock("@/ui/system/Button", () => ({}));
vi.mock("@/ui/system/Icon", () => ({}));
vi.mock("@/ui/system/snackbar", () => ({}));
vi.mock("@/ui/theme", () => ({}));
vi.mock("@/keys/services", () => ({
  currentKey: async () => ({ pocketId: host.key }),
}));
vi.mock("./services", () => ({
  backupHistory: {
    read: host.read,
    subscribe: (notify: () => void) => {
      host.notify = notify;
      return () => {
        host.notify = () => {};
      };
    },
  },
}));

it("ignores an earlier backup read after a newer notification or a change of focus", async () => {
  const delayed = Promise.withResolvers<string>();
  const older = Promise.withResolvers<string>();
  host.read
    .mockResolvedValueOnce("2026-01-02")
    .mockReturnValueOnce(delayed.promise)
    .mockReturnValueOnce(older.promise)
    .mockResolvedValueOnce("2026-03-03")
    .mockResolvedValueOnce("2026-04-04");
  let day: string | null | undefined;
  const hook = renderHook(() => {
    day = useLastBackup();
  });
  try {
    await hook.settle();
    expect(day).toBe("2026-01-02");
    host.notify();
    await hook.settle();
    host.notify();
    await hook.settle();
    host.notify();
    await hook.settle();
    expect(day).toBe("2026-03-03");
    older.resolve("2026-02-02");
    await hook.settle();
    expect.soft(day).toBe("2026-03-03");
    host.blur();
    host.key = "b";
    host.blur = host.focus();
    await hook.settle();
    expect(day).toBe("2026-04-04");
    delayed.resolve("2026-01-03");
    await hook.settle();
    expect(day).toBe("2026-04-04");
    expect(host.read.mock.calls.map(([id]) => id)).toEqual([
      "a",
      "a",
      "a",
      "a",
      "b",
    ]);
  } finally {
    host.blur();
    hook.unmount();
  }
});
