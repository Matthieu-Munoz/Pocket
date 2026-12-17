// A form sheet's primary button under a double tap (ledger R2): two
// taps landing before the caller's `saving` state renders saved twice (the
// store now also refuses a move's id sent twice). The sheet's button acts once; once the screen
// rendered again a tap refused by validation may come again.
import { createElement, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const seen = vi.hoisted(() => ({ button: {} as Record<string, unknown> }));
vi.mock("../system/SheetHeader", () => ({
  SheetHeader: () => null,
  SHEET_END: 4,
  SHEET_SCRIM: 0.47,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@expo/ui/jetpack-compose", () => ({
  ModalBottomSheet: () => null,
  RNHostView: () => null,
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("../add/sheets", () => ({ DiscardDialog: () => null }));
vi.mock("../system/PocketHost", () => ({ PocketHost: () => null }));
vi.mock("../system/Screen", () => ({
  useSheetKeyboard: () => ({ keyboard: 0, ref: { current: null } }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Button", () => ({
  Button: (p: Record<string, unknown>) => {
    seen.button = p;
    return null;
  },
}));

const { SheetButton } = await import("./FormSheet");

/** A move sheet: its save sets `saving`, which only the next render shows. */
function MoveSheet({
  moves,
  valid,
}: {
  moves: { count: number };
  valid: boolean;
}) {
  const [saving, setSaving] = useState(false);
  return createElement(SheetButton, {
    label: "Déplacer",
    loading: saving,
    onPress: () => {
      if (!valid) return;
      moves.count++;
      setSaving(true);
    },
  });
}

const tap = () => (seen.button.onPress as () => void)();

describe("a form sheet's button under a double tap (R2)", () => {
  it("two taps before the next render: the move runs once", async () => {
    const moves = { count: 0 };
    const root = await mount(createElement(MoveSheet, { moves, valid: true }));
    await live(() => {
      tap();
      tap();
    });
    expect(moves.count).toBe(1);
    // Rendered with `saving`: a third tap is refused too.
    await live(() => tap());
    expect(moves.count).toBe(1);
    await root.unmount();
  });

  it("a tap refused by validation: the next one, after a render, may act", async () => {
    const moves = { count: 0 };
    const root = await mount(createElement(MoveSheet, { moves, valid: false }));
    await live(() => tap());
    await root.rerender(createElement(MoveSheet, { moves, valid: true }));
    await live(() => tap());
    expect(moves.count).toBe(1);
    await root.unmount();
  });
});
