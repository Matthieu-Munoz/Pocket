// The dev doors' routes (local-first Global Constraints: refused in a
// release build, each with a test): in a release build each route redirects
// home, its page never loaded (pages.ts answers null before its `require`);
// in a dev build it shows its page. (Kept out of src/app: every file there
// is a route, tests included.)
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const params: { mode?: string } = {};
vi.mock("expo-router", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Redirect: ({ href }: { href: string }) => (
      <View testID={`redirect:${href}`} />
    ),
    useLocalSearchParams: () => params,
  };
});
// A dev build's pages stand in for the real ones (vitest can't run the
// `require` behind each guard); a release build asks the real module.
vi.mock("./pages", async (importOriginal) => {
  const real = await importOriginal<typeof import("./pages")>();
  const { View } = await import("@/test/native-host");
  const page = (id: string, load: () => unknown) => () =>
    __DEV__ ? () => <View testID={id} /> : load();
  return {
    cryptoSelfTestPage: page("selftest", real.cryptoSelfTestPage),
    devPairPage: page("pair", real.devPairPage),
    seedLocalPage: page("seed", real.seedLocalPage),
    storeBenchPage: page("bench", real.storeBenchPage),
    viewsBenchPage: page("views", real.viewsBenchPage),
  };
});

const routes = {
  selftest: (await import("@/app/dev/crypto-selftest")).default,
  pair: (await import("@/app/dev/pair")).default,
  seed: (await import("@/app/dev/seed-local")).default,
  bench: (await import("@/app/dev/store-bench")).default,
};

afterEach(() => {
  delete params.mode;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("pocket://dev/…", () => {
  it("is absent from a release build: each route redirects home", () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "");
    for (const Route of Object.values(routes)) {
      const tree = render(<Route />);
      expect(tree.nodes.map((n) => n.props.testID)).toEqual(["redirect:/"]);
    }
  });

  it("the store bench's route opens the views bench with mode=views, redirects home in a release build", () => {
    params.mode = "views";
    vi.stubGlobal("__DEV__", true);
    expect(render(<routes.bench />).nodes.map((n) => n.props.testID)).toEqual([
      "views",
    ]);
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "");
    expect(render(<routes.bench />).nodes.map((n) => n.props.testID)).toEqual([
      "redirect:/",
    ]);
  });

  it("shows each page in a dev build", () => {
    vi.stubGlobal("__DEV__", true);
    for (const [id, Route] of Object.entries(routes)) {
      const tree = render(<Route />);
      expect(tree.nodes.map((n) => n.props.testID)).toEqual([id]);
    }
  });
});
