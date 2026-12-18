// Pull to refresh on the local store (local-first, Task RMT1): the pull
// syncs through the relay (`refreshLocal`: send the outbox, pull), not the
// old cache's bootstrap; a relay out of reach is the snackbar _Le serveur ne
// répond pas. Réessaie dans un moment._ and the screen keeps its figures.
import { ERROR_MESSAGES } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, View } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
const pulled = vi.hoisted(() => ({
  onRefresh: null as null | (() => void),
  host: null as null | { matchContents?: unknown; modifiers?: unknown },
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View: Box } = await import("@/test/native-host");
  return {
    PullToRefreshBox: (p: { onRefresh: () => void; children: unknown }) => {
      pulled.onRefresh = p.onRefresh;
      return <Box testID="pull">{p.children as never}</Box>;
    },
    RNHostView: (p: { children: unknown; matchContents?: unknown }) => {
      pulled.host = p;
      return p.children;
    },
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => ({ $type: "fillMaxSize" }),
}));
vi.mock("./PocketHost", () => ({
  PocketHost: ({ children }: { children: unknown }) => children,
}));
vi.mock("../theme", () => ({
  useTheme: () => ({ colors: { primary: "p", surfaceContainerHigh: "s" } }),
}));
const shown = vi.hoisted(() => vi.fn());
vi.mock("./snackbar", () => ({ useSnackbar: () => ({ show: shown }) }));
const refreshLocal = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/data/local-store", () => ({ refreshLocal }));
vi.mock("@/data/sync", () => {
  throw new Error("pull to refresh reads the old cache");
});

const { Refreshable } = await import("./Refreshable");

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  refreshLocal.mockClear();
  shown.mockClear();
});

describe("Refreshable", () => {
  it("pulling syncs the local store through the relay", async () => {
    render(
      <Refreshable>
        <View nestedScrollEnabled />
      </Refreshable>,
    );
    pulled.onRefresh?.();
    await tick();
    expect(refreshLocal).toHaveBeenCalledTimes(1);
    expect(shown).not.toHaveBeenCalled();
  });

  it("a relay out of reach: the snackbar, the figures stay", async () => {
    refreshLocal.mockRejectedValueOnce(new Error("network"));
    render(
      <Refreshable>
        <View nestedScrollEnabled />
      </Refreshable>,
    );
    pulled.onRefresh?.();
    await tick();
    expect(shown).toHaveBeenCalledWith({ message: ERROR_MESSAGES.network });
  });

  it("hosts the list filling the box, not measured by it (AS-18)", () => {
    render(
      <Refreshable>
        <View nestedScrollEnabled />
      </Refreshable>,
    );
    expect(pulled.host?.matchContents).toBe(false);
    expect(pulled.host?.modifiers).toEqual([{ $type: "fillMaxSize" }]);
  });
});
