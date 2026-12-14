// The crypto self-test's page (`pocket://dev/crypto-selftest`, dev builds
// only: the route is tested in dev/routes.test.tsx).
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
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
const run = vi.hoisted(() => vi.fn(() => new Promise(() => {})));
vi.mock("./provider", () => ({ cryptoProvider: () => ({}), textDecoder: "" }));
vi.mock("@pocket/shared", () => ({ NBSP: " " }));
vi.mock("@pocket/shared/crypto/selftest", () => ({ runCryptoSelfTest: run }));

const { SelfTestScreen } = await import("./SelfTestScreen");

describe("the crypto self-test page", () => {
  it("shows the run while it goes", () => {
    const tree = render(<SelfTestScreen />);
    expect(tree.nodes.some((n) => n.props.testID === "screen")).toBe(true);
    expect(tree.text("…")).toBeTruthy();
  });
});
