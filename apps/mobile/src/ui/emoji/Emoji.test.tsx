// The emoji as the person sees it (quick add § Emoji): the Fluent 3D image
// bundled under its `emojiFile`, sized by the caller, decorative; an emoji
// the pack has no image for (a row from before, a set that grew) falls back
// to the system font, so it still shows.
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-image", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Image: (props: Record<string, unknown>) => (
      <View testID="image" {...props} />
    ),
  };
});
vi.mock("./fluent", () => ({ FLUENT: { "1f6d2": 11, "1f17f": 12 } }));

const { Emoji } = await import("./Emoji");

describe("Emoji", () => {
  it("draws the Fluent image at the size given, hidden from TalkBack", () => {
    const tree = render(<Emoji emoji="🛒" size={24} />);
    const image = tree.nodes.find((n) => n.props.testID === "image");
    expect(image?.props.source).toBe(11);
    expect(image?.style).toMatchObject({ width: 24, height: 24 });
    expect(image?.props.accessible).toBe(false);
    expect(tree.nodes.some((n) => n.type === "Text")).toBe(false);
  });

  it("finds the image of an emoji stored with its variation selector", () => {
    const tree = render(<Emoji emoji="🅿️" size={18} />);
    const image = tree.nodes.find((n) => n.props.testID === "image");
    expect(image?.props.source).toBe(12);
    expect(image?.style).toMatchObject({ width: 18, height: 18 });
  });

  it("an emoji with no image renders as text, in the same box, not scaled with the font", () => {
    const tree = render(<Emoji emoji="🦄" size={24} />);
    expect(tree.nodes.some((n) => n.props.testID === "image")).toBe(false);
    const text = tree.text("🦄");
    expect(text.props.allowFontScaling).toBe(false);
    expect(text.props.accessible).toBe(false);
    expect(text.style).toMatchObject({ width: 24, lineHeight: 24 });
    expect(text.style.fontSize).toBeLessThanOrEqual(24);
  });
});
