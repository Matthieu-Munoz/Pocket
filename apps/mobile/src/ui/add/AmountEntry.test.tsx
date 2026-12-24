import type { ComponentProps } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import type { AmountEdit } from "../objects/MovingSuffix";
import { themeFor, unseenText } from "../theme-map";
import { AmountEntry } from "./AmountEntry";
import { CATCHER, type KeypadKey, pressKey } from "./keypad-input";

/** The unseen field's props at its last render, what was felt, the clipboard. */
const field = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
const felt = vi.hoisted(() => vi.fn());
const clipboard = vi.hoisted(() => ({ text: "" }));
vi.mock("react-native", async () => ({
  ...(await import("@/test/native-host")).reactNative,
  TextInput: (props: Record<string, unknown>) => {
    field.props = props;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic: felt }));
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
vi.mock("expo-clipboard", () => ({
  getStringAsync: async () => clipboard.text,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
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
      onKey={() => {}}
      onEnter={() => {}}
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

/** The figure on screen, with what it is given on a paste, a key and Enter. */
function entry(over: Partial<ComponentProps<typeof AmountEntry>> = {}) {
  const heard = { paste: vi.fn(), key: vi.fn(), enter: vi.fn() };
  const element = (
    <AmountEntry
      text=""
      edit={null}
      reduced={false}
      prefill={null}
      error={null}
      helper={null}
      onPaste={heard.paste}
      onKey={heard.key}
      onEnter={heard.enter}
      onSettled={() => {}}
      {...over}
    />
  );
  return { element, heard };
}

it("a pasted sum shows as it stands, its total in the message's line", () => {
  const texts = (over: Partial<ComponentProps<typeof AmountEntry>>) =>
    render(entry(over).element).nodes.map((n) => n.text);
  expect(texts({ text: "12+3,50" })).toContain("15,50\u00a0€");
  expect(texts({ text: "12+" })).not.toContain("12\u00a0€");
  // One line, never two: what is wrong wins.
  const wrong = texts({ text: "12+3,50", error: "Indique un montant" });
  expect(wrong).toContain("Indique un montant");
  expect(wrong).not.toContain("15,50\u00a0€");
});

it("a real keyboard types in the figure, and the system's menu pastes in it (AN-33, LG-10)", async () => {
  vi.useFakeTimers();
  const { element, heard } = entry();
  const root = await mount(element);
  const change = async (text: string) => {
    // Slower than two keys in a burst.
    vi.advanceTimersByTime(1000);
    await live(() => (field.props.onChangeText as (t: string) => void)(text));
  };
  try {
    expect(field.props).toMatchObject({
      autoFocus: true,
      showSoftInputOnFocus: false,
      value: CATCHER,
    });
    // The menu needs the caret: it is there, unseen.
    expect(field.props.caretHidden).toBeUndefined();
    expect(field.props.contextMenuHidden).toBeUndefined();
    // Its caret is placed once: held, the menu's selection would be undone.
    expect(field.props.selection).toEqual({ start: 1, end: 1 });
    await live(() => (field.props.onFocus as () => void)());
    expect(field.props.selection).toBeUndefined();
    await change(`${CATCHER}4`);
    await change(`${CATCHER}.`);
    await change("");
    expect(heard.key.mock.calls).toEqual([["4"], [","], ["back"]]);
    await change(`${CATCHER}a`);
    expect(heard.key).toHaveBeenCalledTimes(3);
    expect(felt.mock.calls).toEqual([["reject"]]);
    await change(`${CATCHER}12+3,50`);
    expect(heard.paste.mock.calls).toEqual([["12+3,50"]]);
    await live(() => (field.props.onSubmitEditing as () => void)());
    expect(heard.enter).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
    await root.unmount();
  }
});

it("TalkBack pastes by the figure's own action", async () => {
  const { element, heard } = entry();
  const figure = render(element).nodes.find((n) => n.props.accessibilityLabel);
  expect(figure?.props.accessibilityActions).toEqual([
    { name: "paste", label: "Coller" },
  ]);
  clipboard.text = "42,50";
  const act = figure?.props.onAccessibilityAction as (e: object) => unknown;
  await act({ nativeEvent: { actionName: "paste" } });
  expect(heard.paste.mock.calls).toEqual([["42,50"]]);
});
