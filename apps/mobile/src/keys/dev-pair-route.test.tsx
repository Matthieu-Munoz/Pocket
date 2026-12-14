// The dev pairing door's page (`pocket://dev/pair`, dev builds only: the
// route is tested in dev/routes.test.tsx): it reads the code from
// `?payload=` (pairing.md) or `?code=`.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const CODE = vi.hoisted(
  () =>
    "pocket:pair:v1:0190a000-0000-7000-8000-000000000001:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc:CQkJCQkJCQkJCQkJCQkJCQ",
);
const params = vi.hoisted(() => ({
  current: {} as { payload?: string; code?: string },
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => params.current,
}));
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
vi.mock("./services", () => ({ approveCode: approve }));

// The server renderer runs no effect: the page's runs as it renders.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (effect: () => void) => effect(),
}));

const { DevPairScreen } = await import("./screens/DevPairScreen");

afterEach(() => {
  vi.unstubAllGlobals();
  approve.mockClear();
});

describe("pocket://dev/pair's page", () => {
  it("approves the code given as ?payload=", () => {
    vi.stubGlobal("__DEV__", true);
    params.current = { payload: CODE };
    render(<DevPairScreen />);
    expect(approve).toHaveBeenCalledWith(CODE);
  });

  it("approves the code given as ?code=", () => {
    vi.stubGlobal("__DEV__", true);
    params.current = { code: CODE };
    render(<DevPairScreen />);
    expect(approve).toHaveBeenCalledWith(CODE);
  });
});
