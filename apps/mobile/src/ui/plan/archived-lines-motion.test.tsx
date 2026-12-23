// _Lignes archivées_ in motion (`plan.insert.restore-an-archived-line`): what
// the person restores fades, then closes, and the empty state opens in its
// place; what a sync takes only fades.
import type { Group, Id, Line } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  layOut,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { archivedLineItems } from "./archived-lines";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("./pocket-store", () => ({ localApi: {}, usePocketData: () => ({}) }));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/Screen", () => ({}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({}) }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/ConfirmDialog", () => ({}));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: () => null }));
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { Pressable };
});
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../pocket/EmptyState", async () => {
  const { Text } = await import("react-native");
  return { EmptyState: (p: { title: string }) => <Text>{p.title}</Text> };
});

const { ArchivedLinesList } = await import("./ArchivedLinesScreen");

const at = "2026-11-20T10:00:00.000Z";
const lines = [
  { id: "l1", name: "Cinéma", groupId: "g1", archivedAt: at },
  { id: "l2", name: "Piscine", groupId: "g1", archivedAt: at },
] as unknown as Line[];
const group = { id: "g1", name: "Sorties", archivedAt: at } as unknown as Group;

const list = (
  ids: string[],
  busy: string | null = null,
  archivedGroups: Group[] = [],
) => (
  <ArchivedLinesList
    items={archivedLineItems(
      lines.filter((l) => ids.includes(l.id)),
      [],
    )}
    archivedGroups={archivedGroups}
    busy={busy as Id | null}
    onUnarchive={() => {}}
  />
);
/** Every row and section drawn is laid out this tall. */
const layOutAll = (height: number) =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        props.onLayout({ nativeEvent: { layout: { height } } });
  });
const later = () => live(() => vi.advanceTimersByTime(1000));
const exits = () => moves.filter((m) => m.how === "timing").map((m) => m.to);

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("ArchivedLinesList in motion", () => {
  it("is still as it opens", async () => {
    const root = await mount(list(["l1", "l2"], null, [group]));
    expect(moves).toEqual([]);
    await root.unmount();
  });

  it("the last line restored leaves with its words, the empty state opens", async () => {
    const root = await mount(list(["l1"]));
    await layOut(72);
    await root.rerender(list(["l1"], "l1"));
    played();
    await root.rerender(list([], "l1"));
    expect(exits()).toEqual([0, 0]);
    expect(shownTexts()).toContain("Aucune ligne archivée.");
    const frame = drawn.findLast(
      (d) =>
        d.type === "Animated.View" &&
        d.props.importantForAccessibility === "no-hide-descendants",
    );
    expect(frame?.props.pointerEvents).toBe("none");
    await root.rerender(list([]));
    await later();
    await root.unmount();
  });

  it("the last archived group takes its heading with it", async () => {
    const root = await mount(list(["l1"], null, [group]));
    await layOutAll(120);
    played();
    await root.rerender(list(["l1"], "g1", []));
    expect(exits()).toEqual([0, 0]);
    await later();
    await root.unmount();
  });

  it("a line a sync takes away only fades", async () => {
    const root = await mount(list(["l1", "l2"]));
    await layOut(72);
    played();
    await root.rerender(list(["l1"]));
    expect(exits()).toEqual([]);
    expect(played()).toEqual([["spring", 0]]);
    await later();
    await root.unmount();
  });
});
