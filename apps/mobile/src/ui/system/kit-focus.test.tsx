// Pocket's keyboard focus ring on the kit's plain controls and the bars
// (10-accessibility § Keyboard (Android); MK-P8 gave it to the buttons, the
// chips and the fields, owner round 4 to the rest): a switch, a checkbox, a
// radio, an icon button, the dock's tabs, the accessory and the month list
// kept only their ripple's tint. Each keeps its own ripple.
import { readFileSync } from "node:fs";
import path from "node:path";
import { size } from "@pocket/tokens";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const drawn = vi.hoisted(() => ({ views: [] as Record<string, unknown>[] }));
const pressables = vi.hoisted(() => ({
  all: [] as Record<string, unknown>[],
}));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    View: (props: Props) => {
      drawn.views.push(props);
      return m.View(props);
    },
    Pressable: (props: Props) => {
      pressables.all.push(props);
      return m.Pressable(props);
    },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: {
      View,
      Text,
      createAnimatedComponent: () => () => null,
    },
    ReduceMotion: { Never: "never" },
    interpolateColor: () => "transparent",
    useAnimatedProps: () => ({}),
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("@/data/local-store", () => ({ useBundle: () => [] }));
vi.mock("@pocket/shared", async (original) => ({
  ...(await original<typeof import("@pocket/shared")>()),
  comptesBadge: () => ({ label: null, spoken: null }),
}));
vi.mock("./haptics", () => ({ haptic: () => {} }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../bars/Glyph", () => ({ Glyph: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Checkbox } = await import("./Checkbox");
const { IconButton } = await import("./IconButton");
const { RadioGroup } = await import("./RadioGroup");
const { Switch } = await import("./Switch");
const { BackToNowAccessory } = await import("../bars/BackToNowAccessory");
const { Dock } = await import("../bars/Dock");
const { colors } = await import("@pocket/tokens");
const { flatten } = await import("@/test/native-host");

const nothing = () => {};
const radio = (variant?: "card") => (
  <RadioGroup
    legend="Quand ?"
    variant={variant}
    value="fixed"
    onChange={nothing}
    options={[{ value: "fixed", label: "À date fixe" }]}
  />
);

const CONTROLS: [string, ReactElement, string][] = [
  [
    "a switch",
    <Switch key="s" label="Abonnement" checked onChange={nothing} />,
    colors.light.primary,
  ],
  [
    "a checkbox",
    <Checkbox key="c" label="Loyer" checked onChange={nothing} />,
    colors.light.primary,
  ],
  ["a radio option", radio(), colors.light.primary],
  // Chosen, the card's fill is the selected one: the ring takes its content.
  ["a chosen radio card", radio("card"), colors.light.onSecondaryContainer],
  [
    "an icon button",
    <IconButton key="i" icon="close" label="Fermer" onPress={nothing} />,
    colors.light.primary,
  ],
  [
    "the back-to-now accessory",
    <BackToNowAccessory
      key="b"
      label="Revenir à décembre"
      bottom={0}
      onPress={nothing}
    />,
    colors.light.onPrimaryContainer,
  ],
  [
    "a dock tab",
    <Dock key="d" selected="index" onPress={() => true} />,
    colors.light.primary,
  ],
];

const ring = () =>
  drawn.views
    .map((v) => flatten(v.style))
    .find(
      (s) =>
        s.position === "absolute" && s.borderWidth === size.fieldBorderFocus,
    );

describe("the focus ring", () => {
  beforeEach(() => {
    drawn.views = [];
    pressables.all = [];
  });

  it.each(CONTROLS)(
    "%s: drawn inside its edge while a keyboard has it",
    async (_name, control, color) => {
      const root = await mount(control);
      expect(ring()).toBeUndefined();
      // Its own ripple stays, the pressed state and no grey rectangle.
      const target = pressables.all.at(-1);
      expect(target?.android_ripple).toMatchObject({
        color: expect.not.stringMatching(/^transparent$/),
      });
      drawn.views = [];
      await live(target?.onFocus as () => void);
      expect(ring()).toMatchObject({ top: 0, left: 0, borderColor: color });
      drawn.views = [];
      await live(pressables.all.at(-1)?.onBlur as () => void);
      expect(ring()).toBeUndefined();
      await root.unmount();
    },
  );

  // Too much to mount here: each draws its rows with `RingPressable`, whose
  // ring the controls above prove, and none with a bare pressable.
  it.each([
    "bars/MonthListSheet",
    "subscriptions/SubscriptionRowItem",
    "accounts/ComptesPocket",
    "accounts/ComptesSections",
    "accounts/ComptesSavings",
    "accounts/DatedRows",
    "accounts/AccountDayReader",
    "accounts/AccountSheet",
    "accounts/parts",
    "activity/TransactionRow",
    "account/GoogleButton",
    "add/EmojiSheet",
    "../notifications/RemindersSection",
  ])("%s: its rows are ringed", (file) => {
    const text = readFileSync(
      path.join(import.meta.dirname, "..", `${file}.tsx`),
      "utf8",
    );
    expect(text).toContain("<RingPressable");
    expect(text).not.toMatch(/<Pressable\b/);
  });
});
