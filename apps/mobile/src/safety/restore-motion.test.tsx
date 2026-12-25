// The restore in motion: its button and its progress cross-fade, and no copy
// that fades holds the 12 words. They stay in their one set of fields while
// it runs and go with the screen, at once. Everything is given a size first
// (`layOutAll`), as on a phone.
import { type ReactNode, useEffect, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { layOutAll } from "@/keys/test-layout";
import { live, mount } from "@/test/live-render";
import { reset, shownTexts } from "@/test/motion-host";

type Props = Record<string, unknown> & { children?: ReactNode };
const world = vi.hoisted(() => ({
  fields: new Set<symbol>(),
  typed: [] as ((text: string) => void)[],
  pick: () => {},
  restore: () => {},
  leave: () => {},
  progress: (_: number) => {},
  end: (_?: Error) => {},
}));
const nothing = () => null;

vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  })),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("expo-router", () => ({
  router: { canGoBack: () => true, back() {}, replace: () => world.leave() },
  usePreventRemove: () => {},
}));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsBlock: (p: Props) => p.children,
  SettingsRow: (p: { onPress: () => void }) => {
    world.pick = p.onPress;
    return null;
  },
}));
vi.mock("@/ui/system/BottomBar", () => ({
  BottomBar: (p: Props) => p.children,
}));
vi.mock("@/ui/system/Button", () => ({
  Button: (p: { onPress: () => void }) => {
    world.restore = p.onPress;
    return null;
  },
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({ DiscardDialog: nothing }));
vi.mock("@/ui/system/FormError", () => ({ FormError: nothing }));
vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: nothing }));
vi.mock("@/ui/system/Screen", () => ({
  Screen: (p: Props) => p.children,
  ScreenScrollView: (p: Props) => p.children,
}));
vi.mock("@/ui/system/TextField", () => ({
  TextField: (p: { onChangeText: (text: string) => void }) => {
    world.typed.push(p.onChangeText);
    useEffect(() => {
      const id = Symbol();
      world.fields.add(id);
      return () => void world.fields.delete(id);
    }, []);
    return null;
  },
}));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./restore-model", async (original) => ({
  ...(await original<typeof import("./restore-model")>()),
  pickedFileNote: () => null,
}));
vi.mock("./services", () => ({
  pickBackupFile: async () => ({ name: "pocket.bak", bytes: new Uint8Array() }),
  restoreFromFile: (
    _bytes: Uint8Array,
    _words: string[],
    onProgress: (fraction: number) => void,
  ) =>
    new Promise<void>((done, fail) => {
      world.progress = onProgress;
      world.end = (error) => (error ? fail(error) : done());
    }),
}));

const { RestoreScreen } = await import("./RestoreScreen");

/** The navigator: Home takes the screen's place. */
function Phone() {
  const [home, setHome] = useState(false);
  world.leave = () => setHome(true);
  return home ? null : <RestoreScreen />;
}

beforeEach(() => {
  vi.useFakeTimers();
  reset();
  world.fields.clear();
  world.typed = [];
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

async function restoring() {
  const root = await mount(<Phone />);
  await live(() => world.pick());
  await live(() =>
    world.typed.at(-12)?.(
      Array.from({ length: 12 }, () => "abeille").join(" "),
    ),
  );
  expect(world.fields.size).toBe(12);
  await layOutAll();
  reset();
  await live(() => world.restore());
  await live(() => world.progress(0.42));
  expect(shownTexts().join(" ")).toContain("42");
  return root;
}

it("the words typed have no second copy while it runs, and go at once with the screen", async () => {
  const root = await restoring();
  expect(world.fields.size).toBe(12);
  await layOutAll();
  await live(() => world.end());
  expect(world.fields.size).toBe(0);
  await root.unmount();
});

it("refused, they are still there, once", async () => {
  const root = await restoring();
  await layOutAll();
  await live(() => world.end(new Error("offline")));
  expect(world.fields.size).toBe(12);
  await root.unmount();
});
