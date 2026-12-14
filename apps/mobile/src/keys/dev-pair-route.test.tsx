// pocket://dev/pair is a development door (local-first Global Constraints):
// a release build (`__DEV__` false) has no such screen and hands no key over.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const CODE = vi.hoisted(
  () =>
    "pocket:pair:v1:0190a000-0000-7000-8000-000000000001:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc:CQkJCQkJCQkJCQkJCQkJCQ",
);

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Redirect: ({ href }: { href: string }) => (
      <View testID={`redirect:${href}`} />
    ),
    useLocalSearchParams: () => ({ code: CODE }),
  };
});
vi.mock("@/ui/system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: ({ children }: { children: unknown }) => (
      <View testID="screen">{children as never}</View>
    ),
  };
});
vi.mock("@/ui/theme", () => ({
  useTheme: () => ({ colors: { onSurface: "onSurface" } }),
}));
vi.mock("@/ui/fonts", () => ({ textStyle: () => ({}) }));
const approve = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/keys/services", () => ({ approveCode: approve }));

const { default: DevPair } = await import("@/app/dev/pair");

afterEach(() => vi.unstubAllGlobals());

describe("pocket://dev/pair", () => {
  it("is absent from a release build: it redirects home and approves nothing", () => {
    vi.stubGlobal("__DEV__", false);
    const tree = render(<DevPair />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["redirect:/"]);
    expect(approve).not.toHaveBeenCalled();
  });

  it("shows the approval in a dev build", () => {
    vi.stubGlobal("__DEV__", true);
    const tree = render(<DevPair />);
    expect(tree.nodes.some((n) => n.props.testID === "screen")).toBe(true);
  });
});
