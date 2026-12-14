// The store bench is a development door (local-first Global Constraints): a
// release build without the emulator flag has no such screen. (Kept out of
// src/app: every file there is a route, tests included.)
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
vi.mock("@/ui/sync/StoreBench", async () => {
  const { View } = await import("@/test/native-host");
  return { StoreBench: () => <View testID="bench" /> };
});

const { default: StoreBenchRoute } = await import("@/app/dev/store-bench");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("pocket://dev/store-bench", () => {
  it("is absent from a release build: it redirects home", () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "");
    const tree = render(<StoreBenchRoute />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["redirect:/"]);
  });

  it("runs in a dev build", () => {
    vi.stubGlobal("__DEV__", true);
    const tree = render(<StoreBenchRoute />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["bench"]);
  });
});
