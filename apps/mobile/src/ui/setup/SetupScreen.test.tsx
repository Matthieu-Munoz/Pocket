// Back in setup stays in the same screen on another step (`setParams`), so
// the step before slides in from its side; a `replace` would open a second
// screen, with nothing to slide from.
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({
  went: [] as unknown[][],
  /** The bar's buttons, by what they say. */
  bar: new Map<string, () => void>(),
  stored: [] as unknown[],
  restart: false,
  hardware: null as (() => boolean) | null,
  /** Whether setup is the screen on top. */
  onTop: null as ((on: boolean) => void) | null,
  data: null as unknown,
}));
const nothing = () => null;

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reactNative,
    BackHandler: {
      addEventListener: (_: string, fn: () => boolean) => {
        seen.hardware = fn;
        return {
          remove() {
            if (seen.hardware === fn) seen.hardware = null;
          },
        };
      },
    },
  })),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("expo-router", async () => {
  const { useEffect, useState } = await import("react");
  const go =
    (how: string) =>
    (...to: unknown[]) =>
      void seen.went.push([how, ...to]);
  return {
    useFocusEffect: (effect: () => undefined | (() => void)) => {
      const [on, setOn] = useState(true);
      seen.onTop = setOn;
      useEffect(() => (on ? effect() : undefined), [on, effect]);
    },
    router: {
      setParams: go("setParams"),
      replace: go("replace"),
      push: go("push"),
      navigate: go("navigate"),
      back: go("back"),
      canGoBack: () => true,
      canDismiss: () => false,
    },
  };
});
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/pocket-store", () => ({
  localApi: {
    setupPatch: async (p: { body: unknown }) => void seen.stored.push(p.body),
  },
  usePocketData: () => ({ data: seen.data, failed: false }),
  useStoreView: () => seen.restart,
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../system/IconButton", async () => {
  const { useEffect } = await import("react");
  return {
    IconButton: (p: { label: string; onPress: () => void }) => {
      useEffect(() => {
        seen.bar.set(p.label, p.onPress);
        return () => void seen.bar.delete(p.label);
      });
      return null;
    },
  };
});
vi.mock("../system/StoreGate", () => ({ StoreFailed: nothing }));
vi.mock("../system/BottomBar", () => ({ BottomBar: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/haptics", () => ({ haptic: nothing }));
vi.mock("../system/Screen", () => ({
  Screen: (p: { header?: ReactNode; children?: ReactNode }) => (
    <>
      {p.header}
      {p.children}
    </>
  ),
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./steps/AccountsStep", () => ({ AccountsStep: nothing }));
vi.mock("./steps/BeginStep", () => ({ BeginStep: nothing }));
vi.mock("./steps/LinesStep", () => ({ LinesStep: nothing }));
vi.mock("./steps/StartDayStep", () => ({ StartDayStep: nothing }));

const { SetupScreen } = await import("./SetupScreen");

const settings = (setupStep: string | null, setupDoneAt: string | null) => {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  seen.data = {
    ...data,
    settings: { ...data.settings, setupStep, setupDoneAt },
  };
};

beforeEach(() => {
  settings("lines", null);
  seen.went = [];
  seen.stored = [];
  seen.restart = false;
});

it("back, the bar's or the phone's, puts the step before in this screen", async () => {
  const root = await mount(<SetupScreen param="lines" />);
  await live(() => seen.bar.get("Étape précédente")?.());
  expect(seen.went).toEqual([["setParams", { step: "accounts" }]]);
  await live(() => seen.hardware?.());
  expect(seen.went.slice(1)).toEqual([["setParams", { step: "accounts" }]]);
  await root.unmount();
});

it("under a screen a reminder opened, the phone's back is that screen's", async () => {
  const root = await mount(<SetupScreen param="lines" />);
  await live(() => seen.onTop?.(false));
  expect(seen.hardware).toBeNull();
  await live(() => seen.onTop?.(true));
  await live(() => seen.hardware?.());
  expect(seen.went).toEqual([["setParams", { step: "accounts" }]]);
  await root.unmount();
});

it("on the first step, the phone's back leaves setup, as Terminer plus tard does", async () => {
  settings("start-day", null);
  const root = await mount(<SetupScreen param="start-day" />);
  expect([...seen.bar.keys()]).toEqual(["Terminer plus tard"]);
  await live(() => seen.hardware?.());
  expect(seen.went).toEqual([["replace", "/"]]);
  // Launch stops opening it.
  expect(seen.stored).toEqual([{ step: null }]);
  await root.unmount();
});

it("a setup stopped at Poches or Groupes shows the plan, under its link too", async () => {
  for (const old of ["pots", "groups"]) {
    settings(old, null);
    seen.went = [];
    const root = await mount(<SetupScreen param={old} />);
    expect(seen.went).toEqual([]);
    await live(() => seen.bar.get("Étape précédente")?.());
    expect(seen.went).toEqual([["setParams", { step: "accounts" }]]);
    await root.unmount();
  }
});

it("the restart has only the way back", async () => {
  settings(null, "2026-12-07T10:00:00.000Z");
  seen.restart = true;
  const root = await mount(<SetupScreen param="already" />);
  expect([...seen.bar.keys()]).toEqual(["Retour"]);
  await live(() => seen.bar.get("Retour")?.());
  expect(seen.went).toEqual([["back"]]);
  await root.unmount();
});
