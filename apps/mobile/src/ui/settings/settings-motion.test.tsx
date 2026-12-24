// _Réglages_ in motion: a row or a note the person brings opens and leaves
// within 150 ms, a sync's only fades, an icon and its progress cross-fade,
// and what waits for the first sync keeps its room (`settings.permission.*`,
// `settings.download.*`, `settings.select.*`).
import { size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  moves,
  phone,
  played,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { flatten } from "@/test/native-host";

const seen = vi.hoisted(() => ({ label: "", style: undefined as unknown }));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("@expo/ui/jetpack-compose", () => ({ LoadingIndicator: () => null }));
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({ size: () => null }));
vi.mock("../system/PocketHost", () => ({ PocketHost: () => null }));
vi.mock("../system/Icon", async () => {
  const { Text } = await import("react-native");
  return { Icon: (p: { name: string }) => <Text>{p.name}</Text> };
});
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Pressable: (p: { accessibilityLabel?: string; style?: unknown }) => {
      seen.label = p.accessibilityLabel ?? "";
      seen.style = p.style;
      return <Pressable {...p} />;
    },
  };
});
vi.mock("../system/RadioGroup", () => ({ RadioGroup: () => null }));
vi.mock("../system/SelectField", async () => {
  const { Text } = await import("react-native");
  return { SelectField: (p: { value: string }) => <Text>{p.value}</Text> };
});
vi.mock("../system/FormSheet", () => ({}));
vi.mock("../pocket/ResultStrip", () => ({}));
vi.mock("@/ui/system/ConfirmDialog", () => ({}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SettingsBlock, SettingsRow } = await import("./SettingsBlock");
const { StartDayFields } = await import("./StartDaySheet");

const Dialog = (_: { onClose: () => void }) => <Text>dialog</Text>;
const layOutAll = (height: number) =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        props.onLayout({ nativeEvent: { layout: { height } } });
  });
const exits = () => moves.filter((m) => m.how === "timing").map((m) => m.to);
const dividers = () =>
  drawn.filter((d) => d.props.testID === "settings-divider").length;

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("SettingsBlock", () => {
  const block = (names: string[], own?: boolean, dialog?: ReactNode) => (
    <SettingsBlock own={own}>
      {names.map((name) => (
        <Text key={name}>{name}</Text>
      ))}
      {dialog}
    </SettingsBlock>
  );

  it("is still as it opens", async () => {
    const root = await mount(block(["a", "b"]));
    expect(moves).toEqual([]);
    expect(dividers()).toBe(1);
    await root.unmount();
  });

  it("a row the person takes away fades, then closes; a sync's only fades", async () => {
    const root = await mount(block(["a", "b", "c"]));
    await layOutAll(56);
    await root.rerender(block(["b", "c"], true));
    expect(exits()).toEqual([0, 0]);
    played();
    await root.rerender(block(["b"]));
    expect(exits()).toEqual([]);
    expect(played()).toEqual([["spring", 0]]);
    await root.unmount();
  });

  it("a dialog among the rows is no row: no divider, gone at once", async () => {
    const root = await mount(
      block(["a"], undefined, <Dialog onClose={() => {}} />),
    );
    expect(shownTexts()).toContain("dialog");
    expect(dividers()).toBe(0);
    reset();
    await root.rerender(block(["a"]));
    expect(moves).toEqual([]);
    expect(shownTexts()).not.toContain("dialog");
    await root.unmount();
  });
});

describe("SettingsRow", () => {
  const row = (props: Partial<Parameters<typeof SettingsRow>[0]> = {}) => (
    <SettingsRow label="Exporter en CSV" icon="download" {...props} />
  );

  it("its icon and the progress cross-fade", async () => {
    const root = await mount(row());
    expect(moves).toEqual([]);
    await root.rerender(row({ busy: true }));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });

  it("its note opens under it, the row's own height with it, and leaves in 150 ms", async () => {
    const root = await mount(row({ busy: true }));
    await root.rerender(row({ busy: true, note: "Préparation" }));
    await layOutAll(16);
    // The line, and the room from a one-line row to a two-line one.
    expect(played().filter(([how]) => how === "spring")).toEqual([
      ["spring", 16],
      ["spring", 1],
      ["spring", 16],
      ["spring", 1],
    ]);
    drawn.length = 0;
    await root.rerender(row({ note: null }));
    expect(exits()).toEqual([0, 0, 0, 0]);
    expect(shownTexts()).toContain("Préparation");
    await root.unmount();
  });

  it("another icon cross-fades; the same one, redrawn, is still", async () => {
    const root = await mount(row({ icon: "upload_file" }));
    await root.rerender(row({ icon: "upload_file" }));
    expect(moves).toEqual([]);
    await root.rerender(row({ icon: "check_circle" }));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });

  it("TalkBack hears the new value alone, from the first frame", async () => {
    const root = await mount(row({ value: "Vu hier" }));
    expect(moves).toEqual([]);
    seen.label = "";
    await root.rerender(row({ value: "Vu aujourd’hui" }));
    expect(seen.label).toBe("Exporter en CSV, Vu aujourd’hui");
    await root.unmount();
  });

  it("a value that changes cross-fades in place", async () => {
    const root = await mount(row({ value: "Le 5" }));
    await root.rerender(row({ value: "Le 1er" }));
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });

  it("what waits for its value has its room already", async () => {
    const height = () => flatten(seen.style as never).minHeight;
    const root = await mount(row({ waiting: true }));
    expect(shownTexts()).toContain("\u00a0");
    expect(height()).toBe(size.listTwoLine);
    reset();
    await root.rerender(row({ value: "Le 5" }));
    expect(height()).toBe(size.listTwoLine);
    // The value fades in where it was awaited: no height plays.
    expect(played()).toEqual([
      ["spring", 0],
      ["spring", 1],
    ]);
    await root.unmount();
  });
});

describe("_Un autre jour_", () => {
  const fields = (choice: "5" | "other") => (
    <StartDayFields form={{ choice, other: 27 }} onChange={() => {}} />
  );
  it("opens its day with the sheet's gap, and closes it", async () => {
    const root = await mount(fields("5"));
    await root.rerender(fields("other"));
    const frame = drawn.findLast((d) => d.type === "Animated.View");
    expect(flatten(frame?.props.style as never)).toMatchObject({
      height: 0,
      marginBottom: -16,
    });
    await layOutAll(80);
    played();
    await root.rerender(fields("5"));
    expect(exits()).toEqual([0, 0]);
    await root.unmount();
  });
});
