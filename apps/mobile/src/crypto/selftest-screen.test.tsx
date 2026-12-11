// The crypto self-test is a development door (local-first Global
// Constraints): a release build (`__DEV__` false) has no such screen.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Redirect: ({ href }: { href: string }) => (
      <View testID={`redirect:${href}`} />
    ),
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
const run = vi.hoisted(() => vi.fn());
vi.mock("@/crypto/provider", () => ({ cryptoProvider: () => ({}) }));
vi.mock("@pocket/shared", () => ({ runCryptoSelfTest: run }));

const { default: CryptoSelfTest } = await import("@/app/dev/crypto-selftest");

afterEach(() => vi.unstubAllGlobals());

describe("pocket://dev/crypto-selftest", () => {
  it("is absent from a release build: it redirects home and runs nothing", () => {
    vi.stubGlobal("__DEV__", false);
    const tree = render(<CryptoSelfTest />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["redirect:/"]);
    expect(run).not.toHaveBeenCalled();
  });

  it("shows the run in a dev build", () => {
    vi.stubGlobal("__DEV__", true);
    const tree = render(<CryptoSelfTest />);
    expect(tree.nodes.some((n) => n.props.testID === "screen")).toBe(true);
    expect(tree.text("…")).toBeTruthy();
  });
});
