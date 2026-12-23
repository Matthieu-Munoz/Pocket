// _Synchroniser mes appareils_ lines up with Réglages' other switch rows
// (the lock switch, the reminders): the kit's Switch pads its own row, so the
// row around it adds no inset of its own; the note under it starts where the
// switch's label does.
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return m.reactNative;
});
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/ui/system/Switch", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    Switch: ({ label }: { label: string }) => <Text>{label}</Text>,
  };
});
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
const notes = vi.hoisted(() => [] as { open: boolean; gap?: number }[]);
vi.mock("@/ui/system/Reveal", () => ({
  Reveal: (p: { open: boolean; gap?: number; children: ReactNode }) => {
    notes.push({ open: p.open, gap: p.gap });
    return p.open ? p.children : null;
  },
}));
vi.mock("./dialogs", () => ({ TurnOnSheet: () => null }));

const { SyncSwitchRow } = await import("./SyncSwitchRow");

const inset = (style: Record<string, unknown>) =>
  style.paddingHorizontal ??
  style.padding ??
  style.paddingLeft ??
  style.paddingStart ??
  0;

describe("the sync switch row in Réglages", () => {
  for (const on of [true, false]) {
    it(`adds no inset around the switch (sync ${on ? "on" : "off"})`, () => {
      const tree = render(<SyncSwitchRow on={on} meta="à jour" />);
      const row = tree.parentOf(tree.text("Synchroniser mes appareils"));
      expect(inset(row.style)).toBe(0);
      expect(row.style.marginHorizontal ?? 0).toBe(0);
    });
  }

  it("its note starts where the switch's label does", () => {
    const tree = render(
      <SyncSwitchRow on meta="à jour" note="2 éléments illisibles" />,
    );
    expect(inset(tree.text("2 éléments illisibles").style)).toBe(space[4]);
  });

  it("its note opens and leaves in place, with the row's gap", () => {
    render(<SyncSwitchRow on meta="à jour" note={null} />);
    expect(notes.at(-1)).toEqual({ open: false, gap: space[1] });
    render(<SyncSwitchRow on meta="à jour" note="2 éléments illisibles" />);
    expect(notes.at(-1)).toEqual({ open: true, gap: space[1] });
  });

  it("keeps its note off the divider below (AM8)", () => {
    const tree = render(
      <SyncSwitchRow on meta="à jour" note="2 éléments illisibles" />,
    );
    expect(tree.text("2 éléments illisibles").style.paddingBottom).toBe(
      space[3],
    );
  });
});
