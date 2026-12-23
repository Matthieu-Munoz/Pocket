import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { render } from "@/test/native-host";
import { ArchivedScreen } from "./ArchivedScreen";

const local = vi.hoisted(() => ({
  data: null as unknown,
  accountsUnarchive: vi.fn(),
  potsUnarchive: vi.fn(),
  back: vi.fn(),
  replace: vi.fn(),
  canGoBack: vi.fn(),
  show: vi.fn(),
  haptic: vi.fn(),
  push: vi.fn(),
  /** Each row's own press, in order. */
  rows: [] as ((() => void) | undefined)[],
  store: null as TestStore | null,
}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: local.haptic }));
vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("expo-router", () => ({ router: local }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../plan/pocket-store", () => ({
  usePocketData: () => ({ data: local.data }),
  localApi: local,
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => local }));
vi.mock("../system/Button", async () => ({
  Button: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return { Screen: View, ScreenScrollView: View };
});
// The real section empty state, without the screen variant's drawing.
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
// The archive owns the actions. The shared rows own their layout.
type Row = { action?: ReactNode; onPress?: () => void };
vi.mock("./parts", () => ({
  AccountRowItem: ({ action, onPress }: Row) => {
    local.rows.push(onPress);
    return action ?? null;
  },
}));
vi.mock("./ArchivedPots", () => ({
  ArchivedPotRow: ({ action, onPress }: Row) => {
    local.rows.push(onPress);
    return action;
  },
}));
vi.mock("@/data/local-store", () => ({ useLocalStore: () => local.store }));

beforeEach(() => {
  vi.clearAllMocks();
  local.rows = [];
  local.store = null;
});
function archive(archived: boolean) {
  const data = bootstrapFixture();
  const stamp = "2026-12-10T00:00:00.000Z";
  local.data = {
    ...data,
    accounts: data.accounts.map((a) => ({
      ...a,
      archivedAt: archived && a.id === ids.accounts.livretA ? stamp : null,
    })),
    pots: data.pots.map((p) => ({
      ...p,
      archivedAt: p.id === ids.pots.voyage ? stamp : null,
    })),
  };
  const tree = render(<ArchivedScreen />);
  const actions = tree.nodes.filter((n) => n.type === "Pressable");
  return {
    labels: actions.map((n) => n.props.accessibilityLabel),
    restore: actions.at(-1)?.props.onPress as () => void,
    back: tree.nodes.find((n) => n.props.onBack)?.props.onBack as () => void,
  };
}
it("keeps an active parent read-only and restores just the selected pot", () => {
  const view = archive(false);
  expect(view.labels).toEqual(["Désarchiver Voyage"]);
  view.restore();
  expect(local.accountsUnarchive).not.toHaveBeenCalled();
  expect(local.potsUnarchive).toHaveBeenCalledWith({
    params: { id: ids.pots.voyage },
  });
});
it("restores the parent before the archived pot", async () => {
  const view = archive(true);
  expect(view.labels).toEqual(["Désarchiver Livret A", "Désarchiver Voyage"]);
  const wait = Promise.withResolvers<void>();
  local.accountsUnarchive.mockReturnValueOnce(wait.promise);
  view.restore();
  expect(local.accountsUnarchive).toHaveBeenCalledWith({
    params: { id: ids.accounts.livretA },
  });
  expect(local.potsUnarchive).not.toHaveBeenCalled();
  wait.resolve();
  await wait.promise;
  expect(local.potsUnarchive).toHaveBeenCalledWith({
    params: { id: ids.pots.voyage },
  });
});
it("says a refusal with its reason; a restore plays nothing", async () => {
  const view = archive(false);
  view.restore();
  await vi.waitFor(() => expect(local.potsUnarchive).toHaveBeenCalledTimes(1));
  await Promise.resolve();
  expect(local.haptic).not.toHaveBeenCalled();
  local.potsUnarchive.mockRejectedValueOnce(new Error("non"));
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  view.restore();
  await vi.waitFor(() => expect(local.haptic.mock.calls).toEqual([["reject"]]));
  expect(local.show).toHaveBeenCalledExactlyOnceWith({ message: "Erreur" });
});
it("goes back to its source or replaces a direct visit with Comptes", () => {
  const view = archive(false);
  local.canGoBack.mockReturnValueOnce(true);
  view.back();
  expect(local.back).toHaveBeenCalledOnce();
  local.canGoBack.mockReturnValueOnce(false);
  view.back();
  expect(local.replace).toHaveBeenCalledWith("/accounts");
});
it("says there is nothing archived once the last item is back (AM9)", () => {
  const data = bootstrapFixture();
  local.data = {
    ...data,
    accounts: data.accounts.map((a) => ({ ...a, archivedAt: null })),
    pots: data.pots.map((p) => ({ ...p, archivedAt: null })),
  };
  const tree = render(<ArchivedScreen />);
  expect(tree.text("Aucun compte archivé.")).toBeTruthy();
  local.data = null;
  const loading = render(<ArchivedScreen />);
  expect(loading.nodes.some((n) => n.text === "Aucun compte archivé.")).toBe(
    false,
  );
});

it("says what came back, and archives it again, the pot first (AC-81)", async () => {
  const store = new TestStore(W);
  local.store = store;
  const { livretA } = ids.accounts;
  const { voyage } = ids.pots;
  store.ok({ type: "pot.archive", id: voyage });
  store.ok({ type: "account.archive", id: livretA });
  local.accountsUnarchive.mockImplementation(async () =>
    store.ok({ type: "account.unarchive", id: livretA }),
  );
  local.potsUnarchive.mockImplementation(async () =>
    store.ok({ type: "pot.unarchive", id: voyage }),
  );
  const run = vi.spyOn(store, "run");
  archive(true).restore();
  await vi.waitFor(() => expect(local.show).toHaveBeenCalledOnce());
  const { message, action } = local.show.mock.calls[0]?.[0] ?? {};
  expect(message).toBe("Compte désarchivé");
  await action.onPress();
  expect(run.mock.calls.slice(-2).map(([c]) => c.type)).toEqual([
    "pot.archive",
    "account.archive",
  ]);
  expect(store.get("account", livretA)?.archivedAt).not.toBeNull();
});

it("opens an archived account's operations, and an archived pot's (AC-83)", () => {
  archive(true);
  const [account, pot] = local.rows.filter(Boolean);
  account?.();
  expect(local.push).toHaveBeenLastCalledWith({
    pathname: "/activity/history",
    params: { account: ids.accounts.livretA },
  });
  pot?.();
  expect(local.push).toHaveBeenLastCalledWith({
    pathname: "/activity/history",
    params: { pot: ids.pots.voyage },
  });
  // An active account listed for its pot has its own page already.
  local.rows = [];
  archive(false);
  expect(local.rows[0]).toBeUndefined();
});
