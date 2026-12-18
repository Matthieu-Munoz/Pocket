// A text field's input is the field's touch target (Accessibility Scanner,
// the 7c walk): a single-line input measured 45dp tall inside its 56dp box.
// It is 48dp at least (`size.touchTarget`); a multi-line note grows anyway.
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    TextInput: (props: Record<string, unknown>) => {
      const { ref: _, ...rest } = props;
      return <m.View {...rest} accessibilityRole="textinput" />;
    },
  })),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("./Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { TextField } = await import("./TextField");

const inputStyle = (multiline: boolean) => {
  const tree = render(
    <TextField
      label="Nom"
      value=""
      onChangeText={() => {}}
      {...{ multiline }}
    />,
  );
  const input = tree.nodes.find(
    (n) => n.props.accessibilityRole === "textinput",
  );
  if (!input) throw new Error("no input");
  return input.style;
};

describe("A text field's input", () => {
  it("is a 48dp touch target at least", () => {
    expect(inputStyle(false).minHeight).toBe(size.touchTarget);
  });

  it("a note's input too", () => {
    expect(inputStyle(true).minHeight).toBe(size.touchTarget);
  });

  it("sets a value at 500 and its placeholder at 400 (FX-06)", () => {
    const family = (value: string, hideLabel = false) =>
      render(
        <TextField
          label="Nom"
          value={value}
          hideLabel={hideLabel}
          onChangeText={() => {}}
        />,
      ).nodes.find((n) => n.props.accessibilityRole === "textinput")?.style
        .fontFamily;
    expect(family("Resto")).toBe("PocketText-Medium");
    expect(family("")).toBe("PocketText-Regular");
    // A search is not a form's value.
    expect(family("Resto", true)).toBe("PocketText-Regular");
  });
});
