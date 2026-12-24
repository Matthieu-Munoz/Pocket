// The keys' screens in motion. A secret has no way out of its own: the
// pairing code and the 12 words typed are gone in the commit that takes them
// away, with no copy fading out behind (what would be on the glass, and read
// by TalkBack, after its time). What replaces them fades in. Everything is
// given a size first (`layOutAll`), as on a phone.
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, moves, played, reset, shownTexts } from "@/test/motion-host";
import { layOutAll } from "../test-layout";

type Props = Record<string, unknown> & { children?: ReactNode };
const world = vi.hoisted(() => ({
  /** What is mounted now, copies on their way out included. */
  codes: new Set<symbol>(),
  fields: new Set<symbol>(),
  actions: new Set<symbol>(),
  typed: [] as ((text: string) => void)[],
  buttons: new Map<string, () => void>(),
  poll: async (): Promise<unknown> => ({ status: "waiting" }),
  expiresAt: "",
  revoke: null as null | ((lost: boolean) => void),
  rows: new Map<string, () => void>(),
  haptics: [] as string[],
}));
const mounted = (all: Set<symbol>) => {
  useEffect(() => {
    const id = Symbol();
    all.add(id);
    return () => void all.delete(id);
  }, [all]);
  return null;
};
const nothing = () => null;

vi.mock("@/safety/BackupParts", () => ({ saveBackupNow: async () => {} }));
vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("react-native-svg", () => ({
  default: (p: Props) => p.children,
  Rect: nothing,
  Path: () => mounted(world.codes),
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: { replace() {}, push() {}, back() {}, canGoBack: () => true },
    useLocalSearchParams: () => ({}),
    usePreventRemove: () => () => {},
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
  };
});
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({ state: "sending", pulled: false }),
  syncLocalNow: async () => {},
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({
    pocketPref: async () => null,
    setPocketPref: async () => {},
    unsentCount: async () => 0,
  }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-13" }));
vi.mock("@/ui/account/SignOutButton", () => ({ SignOutButton: nothing }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/settings/SettingsBlock", async () => {
  const { Text } = await import("react-native");
  return {
    SettingsSection: (p: Props) => p.children,
    SettingsRow: (p: { label: string; onPress: () => void }) => {
      world.rows.set(p.label, p.onPress);
      return <Text>{p.label}</Text>;
    },
  };
});
vi.mock("@/ui/system/BottomBar", () => ({
  BottomBar: (p: Props) => p.children,
}));
vi.mock("@/ui/system/Screen", () => ({
  Screen: (p: Props) => p.children,
  ScreenScrollView: (p: Props) => p.children,
}));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    world.buttons.set(p.label, p.onPress);
    return mounted(world.actions);
  },
}));
vi.mock("@/ui/system/TextField", () => ({
  TextField: (p: { onChangeText: (text: string) => void }) => {
    world.typed.push(p.onChangeText);
    return mounted(world.fields);
  },
}));
vi.mock("@/ui/system/InfoSheet", () => ({
  InfoSheet: (p: { children: () => ReactNode }) => p.children(),
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({ DiscardDialog: nothing }));
vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: nothing }));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show() {} };
  return { useSnackbar: () => snackbar };
});
vi.mock("@/ui/system/haptics", () => ({
  haptic: (kind: string) => void world.haptics.push(kind),
}));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../dialogs", () => ({
  RenameDialog: nothing,
  RevokeDialog: (p: { onRevoke: (lost: boolean) => void }) => {
    world.revoke = p.onRevoke;
    return null;
  },
}));
vi.mock("../rotation-refused", () => ({
  RotationRefusedError: class extends Error {},
}));
const device = (n: string, label: string) => ({
  id: `0193a5b2-7c00-7000-8000-0000000000${n}${n}`,
  platform: "android",
  label,
  publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  appVersion: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  lastSeenAt: "2026-12-13T10:00:00.000Z",
  revokedAt: null,
});
vi.mock("../services", () => ({
  openPhonePairing: async () => ({
    qr: "pocket:pair:v1:secret",
    expiresAt: world.expiresAt,
  }),
  pollPhonePairing: () => world.poll(),
  startWithHandover: async () => {},
  unlockWithWords: async () => {},
  keysApi: {
    me: async () => ({
      deviceId: device("a", "").id,
      devices: [device("a", "Pixel 8"), device("b", "Galaxy")],
    }),
    devicesRevoke: async () => {},
  },
  settleRotation: async () => null,
  rotateFromPhone: async () => ({ newWords: false }),
}));

const { PairScreen } = await import("./PairScreen");
const { WordsEntryScreen } = await import("./WordsEntryScreen");
const { DevicesScreen } = await import("./DevicesScreen");
const { Appear } = await import("../parts");

const POLL = 2_000;
const tick = (ms: number) => live(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  reset();
  world.codes.clear();
  world.fields.clear();
  world.actions.clear();
  world.typed = [];
  world.haptics = [];
  world.buttons.clear();
  world.expiresAt = new Date(Date.now() + 600_000).toISOString();
  world.poll = async () => ({ status: "waiting" });
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

const Secret = () => mounted(world.codes);
/** What comes in with a fade: the springs to full opacity. */
const fadedIn = () =>
  moves.filter((m) => m.how === "spring" && m.to === 1).length;

it("Appear fades its content in, once, and lets it go at once", async () => {
  const root = await mount(
    <Appear>
      <Secret />
    </Appear>,
  );
  expect(world.codes.size).toBe(1);
  expect(played()).toEqual([["spring", 1]]);
  await root.rerender(null);
  expect(world.codes.size).toBe(0);
  expect(played()).toEqual([]);
  await root.unmount();
});

describe("the pairing code", () => {
  it("fades in, and is gone at once when it has expired", async () => {
    const root = await mount(<PairScreen />);
    await tick(0);
    expect(world.codes.size).toBe(1);
    await layOutAll();
    reset();
    world.poll = async () => ({ status: "gone" });
    await tick(POLL);
    expect(world.codes.size).toBe(0);
    expect(world.buttons.has("Nouveau code")).toBe(true);
    // Its sentence opens; nothing else plays.
    expect(moves.length).toBeLessThanOrEqual(2);
    await root.unmount();
  });

  it("is gone at once when the other phone has read it", async () => {
    const root = await mount(<PairScreen />);
    await tick(0);
    expect(world.codes.size).toBe(1);
    expect(world.actions.size).toBe(1);
    await layOutAll();
    world.poll = async () => ({ status: "approved", handover: {} });
    await tick(POLL);
    expect(world.codes.size).toBe(0);
    // The bar goes with the page it belonged to.
    expect(world.actions.size).toBe(0);
    expect(shownTexts().join(" ")).toContain("Récupération de tes données");
    await root.unmount();
  });

  it("a new one is the only one: the old one is not under it", async () => {
    const root = await mount(<PairScreen />);
    await tick(0);
    await layOutAll();
    world.poll = async () => ({ status: "gone" });
    await tick(POLL);
    await layOutAll();
    reset();
    await live(() => world.buttons.get("Nouveau code")?.());
    await tick(0);
    expect(world.codes.size).toBe(1);
    expect(fadedIn()).toBe(1);
    await root.unmount();
  });
});

describe("the 12 words typed", () => {
  it("go with their fields as soon as they opened the budget", async () => {
    const root = await mount(<WordsEntryScreen />);
    expect(world.fields.size).toBe(12);
    await live(() =>
      world.typed.at(-12)?.(
        Array.from({ length: 12 }, () => "abeille").join(" "),
      ),
    );
    await layOutAll();
    expect(world.actions.size).toBe(1);
    await live(() => world.buttons.get("Ouvrir mon budget")?.());
    await tick(0);
    expect(world.fields.size).toBe(0);
    expect(world.actions.size).toBe(0);
    expect(shownTexts().join(" ")).toContain("Récupération de tes données");
    await root.unmount();
  });
});

describe("a device removed here", () => {
  it("leaves its list out of reach, its line with it, and says it is done", async () => {
    const root = await mount(<DevicesScreen />);
    await tick(0);
    // Read once: the rows are there, they don't open.
    expect(shownTexts()).toContain("Galaxy");
    await live(() => world.rows.get("Galaxy")?.());
    await live(() => world.buttons.get("Retirer cet appareil")?.());
    reset();
    await live(async () => {
      world.revoke?.(false);
      await vi.advanceTimersByTimeAsync(0);
    });
    const leaving = drawn.filter(
      (d) =>
        d.type === "Animated.View" &&
        d.props.importantForAccessibility === "no-hide-descendants",
    );
    expect(leaving.length).toBeGreaterThan(0);
    expect(leaving.at(-1)?.props.pointerEvents).toBe("none");
    expect(world.haptics).toEqual(["confirm"]);
    await tick(1000);
    await root.unmount();
  });
});
