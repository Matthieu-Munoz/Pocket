// A sync never interrupts (Review Focus 2, ledger Y11): Add is open on the
// example world's store, 42 typed on the keypad; a pull lands a row from the
// other device and bumps the store's version. The amount stays, Add stays on
// its screen and doesn't leave; on screen 2 the open line picker stays open
// through the next pull. The store and `useStoreData` are the app's own; the
// controls are recorders (their last props).
import { formatMoney, type Id, type IsoDate } from "@pocket/shared";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ids, upsertBody } from "@/data/test-fixtures";
import { live, mount } from "../home/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  props: {} as Record<string, Props>,
  pickers: 0,
  left: [] as string[],
}));
const record = (name: string) => (p: Props) => {
  seen.props[name] = p;
  return null;
};

vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  const none = { addEventListener: () => ({ remove() {} }) };
  return { ...reactNative, AppState: none, BackHandler: none };
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    ReduceMotion: { Never: "never", System: "system" },
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown) => value,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  const left = (how: string) => () => {
    seen.left.push(how);
  };
  return {
    router: {
      back: left("back"),
      dismissTo: left("dismissTo"),
      replace: left("replace"),
      canGoBack: () => true,
    },
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
    useNavigation: () => ({ getState: () => undefined, dispatch: () => {} }),
    usePreventRemove: () => {},
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../home/writes", () => ({ writes: {} }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../system/Screen", () => ({
  useSheetKeyboard: () => ({ keyboard: 0, ref: { current: null } }),
}));
const nothing = () => null;
vi.mock("../system/Chip", () => ({ Chip: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("./PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("./EmojiSheet", () => ({ EmojiSheet: nothing }));
vi.mock("./AmountEntry", () => ({ AmountEntry: record("amount") }));
vi.mock("./Keypad", () => ({ Keypad: record("keypad") }));
vi.mock("./WhatStep", () => ({ WhatStep: record("what") }));
vi.mock("./sheets", () => ({
  AccountSheet: nothing,
  DateSheet: nothing,
  DiscardDialog: nothing,
  OptionsSheet: nothing,
  PotSheet: nothing,
  // One instance per opening: a remount would count a second one.
  LinePickerSheet: (p: Props) => {
    useState(() => {
      seen.pickers += 1;
      return null;
    });
    seen.props.picker = p;
    return null;
  },
}));

const { AddScreen } = await import("./AddScreen");

const TODAY = "2026-12-10" as IsoDate;
const FORTY_TWO = formatMoney(4200, { centsMode: "always" });
let pulled = 0;

/** A row from the other device, as a pull lands it: the store's version moves. */
async function pull() {
  const store = seen.world?.store;
  if (!store) throw new Error("no store");
  const before = seen.world?.controller.getStateVersion();
  await live(() =>
    store.run({
      type: "transaction.upsert",
      id: `01939a00-0000-7000-8000-0000000d${String(++pulled).padStart(4, "0")}` as Id,
      body: upsertBody({ date: TODAY, lineId: ids.lines.courses, amount: 900 }),
    }),
  );
  expect(seen.world?.controller.getStateVersion()).not.toBe(before);
}

function props(name: string): Props {
  const p = seen.props[name];
  if (!p) throw new Error(`no ${name}`);
  return p;
}
const call = (name: string, fn: string, ...args: unknown[]) =>
  live(() => (props(name)[fn] as (...a: unknown[]) => void)(...args));

beforeEach(async () => {
  seen.world = await worldStore(TODAY);
  seen.props = {};
  seen.pickers = 0;
  seen.left = [];
});

describe("Add under a sync (Y11)", () => {
  it("keeps the typed amount on screen 1 and stays", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "2");
    expect(props("amount").text).toBe("42");

    await pull();

    expect(props("amount").text).toBe("42");
    expect(seen.props.what).toBeUndefined();
    expect(seen.left).toEqual([]);
    await root.unmount();
  });

  it("keeps screen 2 and its open line picker through a pull", async () => {
    const root = await mount(<AddScreen params={{}} />);
    await call("keypad", "onKey", "4");
    await call("keypad", "onKey", "2");
    await call("keypad", "onSave");
    expect(props("what").amount).toBe(FORTY_TWO);
    const all = props("what").onAllLines as (() => void) | null;
    expect(all).not.toBeNull();
    await live(() => all?.());
    await call("picker", "onQuery", "Cou");
    expect(seen.pickers).toBe(1);

    await pull();

    expect(seen.pickers).toBe(1);
    expect(props("picker").query).toBe("Cou");
    expect(props("what").amount).toBe(FORTY_TWO);
    expect(seen.left).toEqual([]);
    await root.unmount();
  });
});
