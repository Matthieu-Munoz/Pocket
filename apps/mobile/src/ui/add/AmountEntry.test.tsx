import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import type { AmountEdit } from "../objects/MovingSuffix";
import { themeFor, unseenText } from "../theme-map";
import { AmountEntry } from "./AmountEntry";
import { type KeypadKey, pressKey } from "./keypad-input";

vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("react-native-reanimated", async () => ({
  default: { View: (await import("@/test/native-host")).View },
  Easing: { bezier: () => () => 0 },
  ReduceMotion: { Never: "never" },
  useAnimatedStyle: (read: () => unknown) => read(),
  useSharedValue: (value: number) => ({ value }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("react-native-worklets", () => ({}));
vi.mock("expo-clipboard", () => ({}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const UNSEEN = unseenText(themeFor("light"));

function paint(text: string, edit: AmountEdit | null, reduced = false) {
  const tree = render(
    <AmountEntry
      text={text}
      edit={edit}
      reduced={reduced}
      prefill={null}
      error={null}
      helper={null}
      onPaste={() => {}}
      onSettled={() => {}}
    />,
  );
  const layer = tree.nodes.find(
    (n) => n.props.importantForAccessibility === "no-hide-descendants",
  );
  const glyphs = tree.nodes
    .filter(
      (n) =>
        layer && n.id > layer.id && n.style.color && n.style.color !== UNSEEN,
    )
    .map((n) => n.text)
    .join("");
  return {
    tree,
    layer,
    glyphs,
    labels: tree.nodes.flatMap((n) =>
      n.props.accessibilityLabel ? [n.props.accessibilityLabel] : [],
    ),
  };
}

it("uses the current amount label once while only the appended suffix rises", () => {
  const edit = { from: "12", to: "1200" };
  const result = paint("1200", edit);
  expect(result.glyphs).toBe("00");
  expect(result.layer?.style.transform).toEqual([{ translateY: 8 }]);
  expect(result.labels).toEqual(paint("1200", null).labels);
  expect(result.labels).toHaveLength(1);
  expect(paint("1200", edit, true).layer?.style.transform).toEqual([
    { translateY: 0 },
  ]);
});
it("retires the full grouped figure on clear without losing the first digit", () => {
  expect(paint("", { from: "12345", to: "" }).glyphs).toBe("12345");
  expect(paint("123", { from: "1234", to: "123" }).glyphs).toBe("4");
});
it("keeps loaded amounts and obsolete edits still", () => {
  expect(paint("42", null).layer).toBeUndefined();
  expect(paint("42", { from: "5", to: "55" }).layer).toBeUndefined();
});

it("typed fast then erased, each key paints the exact amount at once, before any settles", () => {
  /** The figure's own digits: what doesn't move. */
  const still = (text: string, edit: AmountEdit | null) => {
    const { layer, tree } = paint(text, edit);
    return tree.nodes
      .filter(
        (n) =>
          (!layer || n.id < layer.id) &&
          n.type === "Text" &&
          n.style.color &&
          n.style.color !== UNSEEN,
      )
      .map((n) => n.text)
      .join("")
      .replace(/[\s€]/g, "");
  };
  const keys: KeypadKey[] = ["4", "00", "5", ",", "2", "7"];
  const back: KeypadKey[] = Array.from({ length: 7 }, () => "back");
  let text = "";
  for (const key of [...keys, ...back]) {
    const to = pressKey(text, key).text;
    const edit = { from: text, to };
    const moving = paint(to, edit).glyphs.replace(/\s/g, "");
    expect(still(to, edit) + (to.length > text.length ? moving : "")).toBe(
      to || "0",
    );
    text = to;
  }
  expect(text).toBe("");
});
