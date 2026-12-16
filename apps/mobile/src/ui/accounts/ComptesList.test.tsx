import type { LocalState } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Live, live, mount } from "@/test/live-render";
import { ComptesList, type ListPocketProps } from "./ComptesList";
import type { ComptesSectionsProps } from "./ComptesSections";
import type { ComptesRequest } from "./useComptesRequest";

let state = stateFromWorld(W);
const host = vi.hoisted(() => ({
  pick: null as null | ((request: ComptesRequest) => void),
  close: null as null | (() => void),
  view: null as null | ComptesSectionsProps,
  menu: [] as { label: string; onPress: () => void }[],
  buttons: new Map<string, () => void>(),
  more: vi.fn(),
  create: vi.fn(),
  openArchive: vi.fn(),
  confirm: vi.fn(),
  sheet: vi.fn(),
  saved: vi.fn(),
  retry: vi.fn(),
  loading: vi.fn(),
  ready: true,
  failed: false,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-gesture-handler", () =>
  import("@/test/native-host").then((m) => ({
    GestureHandlerRootView: m.View,
  })),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0 }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => W.today }));
vi.mock("@/data/local-store", () => ({
  useBundle: (read: (s: LocalState) => unknown) =>
    host.ready ? read(state) : null,
}));
vi.mock("../plan/pocket-store", () => ({
  usePocketData: () => ({ data: null, failed: host.failed }),
  retryOpen: host.retry,
}));
vi.mock("../bars/Headers", () => ({
  TitleHeader: ({ actions }: { actions: ReactNode }) => actions,
}));
vi.mock("../plan/copy", () => ({
  PLAN_COPY: { storeFailed: "Failed", retry: "Retry" },
}));
vi.mock("../plan/PlanDialogs", () => ({
  ConfirmDialog: (p: unknown) => {
    host.confirm(p);
    return null;
  },
}));
vi.mock("../plan/FormError", () => ({ FormError: () => null }));
vi.mock("../plan/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: ({
    open,
    groups,
  }: {
    open: boolean;
    groups: (typeof host.menu)[];
  }) => {
    if (open) host.menu = groups.flat();
    return null;
  },
}));
vi.mock("../pocket/EmptyState", () => ({
  EmptyState: ({ action }: { action: ReactNode }) => action,
}));
vi.mock("../system/Button", () => ({
  Button: ({ label, onPress }: { label: string; onPress: () => void }) => {
    host.buttons.set(label, onPress);
    return null;
  },
}));
vi.mock("../system/Screen", () => ({
  Screen: ({
    children,
    header,
  }: {
    children: ReactNode;
    header: ReactNode;
  }) => (
    <>
      {header}
      {children}
    </>
  ),
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("./ComptesSections", () => ({
  ComptesSections: (props: ComptesSectionsProps) => {
    host.view = props;
    return null;
  },
}));
vi.mock("./AccountSheet", () => ({
  AccountSheet: (p: unknown) => {
    host.sheet(p);
    return null;
  },
}));
vi.mock("./account-sheet-save", () => ({
  useAccountSave: () => ({
    error: null,
    isBusy: () => false,
    submit: host.saved,
  }),
}));
vi.mock("./useComptesRequest", () => ({
  useComptesRequest: (_: unknown, fn: typeof host.pick) => {
    host.pick = fn;
  },
  useLoanBack: (open: boolean, fn: () => void) => {
    host.close = open ? fn : null;
  },
}));
vi.mock("./routes", () => ({
  openArchived: host.openArchive,
  openEditAccount: vi.fn(),
  openNewAccount: host.create,
  openNewPot: host.more,
}));
vi.mock("./RepaymentBar", () => ({ RepaymentBar: () => null }));
vi.mock("./AccountDayReader", () => ({
  useReadingDismissal: () => ({
    readerRef: { current: null },
    onStartShouldSetResponderCapture: () => false,
  }),
}));
let root: Live;
let pocket: ListPocketProps;
beforeEach(() => {
  state = stateFromWorld(W);
  vi.clearAllMocks();
  host.view = null;
  host.buttons.clear();
  host.ready = true;
  host.failed = false;
});
afterEach(async () => root?.unmount());
async function render() {
  root = await mount(
    <ComptesList
      renderPot={() => null}
      renderPocket={(p) => {
        pocket = p;
        return null;
      }}
      loading={<Loading />}
    />,
  );
}
function Loading() {
  host.loading();
  return null;
}
it("promotes a pending id, then opens and closes one loan at a time", async () => {
  await render();
  const slip = pocket.view.slips.all.find((s) => s.key === "transfer");
  if (slip?.action.kind !== "transfer" || !("id" in slip.action))
    throw Error("missing fixture");
  const id = slip.action.id;
  await live(() => host.pick?.({ kind: "pending", id }));
  expect(pocket.view.slips.focusId).toBe(slip.id);
  await live(() => host.pick?.({ kind: "loan", id: X.accounts.pretAuto }));
  expect(host.view?.openLoan).toBe(X.accounts.pretAuto);
  expect(host.view?.focusLoan).toBe(X.accounts.pretAuto);
  await live(() => host.view?.onToggleLoan(X.accounts.pretEtudiant));
  expect(host.view?.openLoan).toBe(X.accounts.pretEtudiant);
  expect(host.view?.focusLoan).toBeNull();
  await live(() => host.close?.());
  expect(host.view?.openLoan).toBeNull();
});
it("offers the three creations and still reaches each everyday account type", async () => {
  await render();
  expect(host.buttons.has("Comptes archivés")).toBe(false);
  await live(() => host.buttons.get("Ajouter")?.());
  expect(host.menu.map((m) => m.label)).toEqual([
    "Un compte",
    "Une poche",
    "Un prêt",
  ]);
  await live(() => host.menu[0]?.onPress());
  expect(host.menu).toHaveLength(4);
  await live(() => host.menu[1]?.onPress());
  expect(host.create).toHaveBeenCalledWith("savings");
});
it("asks before removing a loan, and uses the same sheets from the list", async () => {
  await render();
  await live(() => host.view?.onDeleteLoan(X.accounts.pretAuto));
  expect(host.confirm).toHaveBeenCalledWith(
    expect.objectContaining({
      title: expect.stringContaining("reste dans ton plan"),
    }),
  );
  expect(host.saved).not.toHaveBeenCalled();
  await live(() => host.confirm.mock.calls.at(-1)?.[0].onConfirm());
  expect(host.saved).toHaveBeenCalledOnce();
  const request = { kind: "correct" as const, id: X.accounts.pretAuto };
  await live(() => host.view?.onSheet(request));
  expect(host.sheet).toHaveBeenCalledWith(expect.objectContaining({ request }));
});
it("keeps loading still and exposes retry after a failed open", async () => {
  host.ready = false;
  await render();
  expect(host.loading).toHaveBeenCalled();
  await root.unmount();
  host.failed = true;
  await render();
  await live(() => host.buttons.get("Retry")?.());
  expect(host.retry).toHaveBeenCalledOnce();
});

it("releases Back when sync removes the expanded loan", async () => {
  await render();
  await live(() => host.view?.onToggleLoan(X.accounts.pretAuto));
  expect(host.close).not.toBeNull();
  state = stateFromWorld({
    ...W,
    accounts: W.accounts.filter((a) => a.id !== X.accounts.pretAuto),
  });
  await root.rerender(
    <ComptesList
      renderPot={() => null}
      renderPocket={() => null}
      loading={null}
    />,
  );
  expect(host.close).toBeNull();
  expect(host.view?.openLoan).toBeNull();
});
