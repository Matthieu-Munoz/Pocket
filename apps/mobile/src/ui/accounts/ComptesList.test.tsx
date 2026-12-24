import {
  type CommandInput,
  comptesPage,
  COMPTES_COPY as copy,
  type Id,
  type LocalState,
  NBSP,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { TestStore } from "@pocket/shared/views/testing";
import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Live, live, mount } from "@/test/live-render";
import { flatten } from "@/test/native-host";
import { ComptesList, type ListPocketProps } from "./ComptesList";
import type { ComptesSectionsProps } from "./ComptesSections";
import type { SubjectMenu } from "./hold-menu";
import type { ComptesRequest } from "./useComptesRequest";

let state = stateFromWorld(W);
let ledger: TestStore;
const host = vi.hoisted(() => ({
  pick: null as null | ((request: ComptesRequest) => void),
  close: null as null | (() => void),
  view: null as null | ComptesSectionsProps,
  items: null as null | SubjectMenu,
  refreshable: vi.fn(),
  menu: [] as { label: string; onPress: () => void }[],
  buttons: new Map<string, () => void>(),
  menus: new Map<string, { expanded: boolean } | undefined>(),
  flush: new Map<string, string | undefined>(),
  more: vi.fn(),
  create: vi.fn(),
  openArchive: vi.fn(),
  confirm: vi.fn(),
  sheet: vi.fn(),
  saved: vi.fn(),
  show: vi.fn(),
  retry: vi.fn(),
  content: vi.fn(),
  loading: vi.fn(),
  ready: true,
  reduced: true,
  failed: false,
}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => host.reduced,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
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
  useLocalStore: () => ({
    get state() {
      return state;
    },
    run: host.saved,
  }),
  useBundle: (read: (s: LocalState) => unknown) =>
    host.ready ? read(state) : null,
}));
vi.mock("../system/StoreGate", async () => {
  const { Button } = await import("../system/Button");
  return {
    StoreFailed: () => (
      <Button variant="text" label="Retry" onPress={host.retry} />
    ),
  };
});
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
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: unknown) => {
    host.confirm(p);
    return null;
  },
}));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../system/OverflowMenu", () => ({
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
  Button: ({
    label,
    onPress,
    menu,
    flush,
  }: {
    label: string;
    onPress: () => void;
    menu?: { expanded: boolean };
    flush?: string;
  }) => {
    host.buttons.set(label, onPress);
    host.flush.set(label, flush);
    host.menus.set(label, menu);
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
  ScreenScrollView: ({
    children,
    contentContainerStyle,
  }: {
    children: ReactNode;
    contentContainerStyle: unknown;
    nestedScrollEnabled?: boolean;
  }) => {
    host.content(contentContainerStyle);
    return children;
  },
}));
vi.mock("./ComptesSections", async () => {
  const { useSubjectItems } = await import("./hold-menu");
  return {
    ComptesSections: (props: ComptesSectionsProps) => {
      host.view = props;
      host.items = useSubjectItems();
      return null;
    },
  };
});
vi.mock("expo-clipboard", () => ({ setStringAsync: vi.fn() }));
vi.mock("../ahead/open-month", () => ({ openProjection: vi.fn() }));
vi.mock("../system/Refreshable", () => ({
  Refreshable: ({ children }: { children: ReactNode }) => {
    host.refreshable(children);
    return children;
  },
}));
vi.mock("./BalanceSheet", () => ({
  BalanceSheet: (p: unknown) => {
    host.sheet(p);
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: host.show }),
}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (error: Error) => error.message,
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
// Asked once for each row that arrives.
const arrived = vi.hoisted(() => vi.fn());
vi.mock("../plan/choreography", async (original) => {
  const real = await original<typeof import("../plan/choreography")>();
  return {
    ...real,
    arrivalDelay: (index: number) => {
      arrived(index);
      return real.arrivalDelay(index);
    },
  };
});
let root: Live;
let pocket: ListPocketProps;
beforeEach(() => {
  ledger = new TestStore(W);
  state = ledger.state;
  vi.clearAllMocks();
  host.saved.mockImplementation(
    async (cmd: CommandInput, options?: { beforeEmit?: () => void }) => {
      const outcome = ledger.run(cmd);
      if ("writes" in outcome && outcome.writes.length) {
        state = ledger.state;
        options?.beforeEmit?.();
      }
      return outcome;
    },
  );
  host.view = null;
  host.buttons.clear();
  host.ready = true;
  host.failed = false;
});
afterEach(async () => root?.unmount());
/** Presses an item of a row's own menu, as its ⋮ or its hold opens it. */
function choose(kind: "account" | "pot" | "loan", id: Id, label: string) {
  const item = host
    .items?.({ kind, id })
    .flat()
    .find((i) => i.label === label);
  if (!item) throw Error(`no ${label}`);
  item.onPress();
}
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
it("its rows arrive after the skeleton", async () => {
  host.ready = false;
  host.reduced = false;
  await render();
  expect(arrived).not.toHaveBeenCalled();
  host.ready = true;
  await root.rerender(
    <ComptesList
      renderPot={() => null}
      renderPocket={() => null}
      loading={<Loading />}
    />,
  );
  expect(arrived).toHaveBeenCalledWith(0);
  host.reduced = true;
});
it("keeps the single column as wide as the account detail on a large display", async () => {
  await render();
  expect(flatten(host.content.mock.calls.at(-1)?.[0])).toMatchObject({
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
  });
});

it("promotes a pending id, then opens and closes one loan at a time", async () => {
  await render();
  const slip = pocket.view.slips.all.find((s) => s.key === "transfer");
  if (slip?.action.kind !== "transfer" || !("id" in slip.action))
    throw Error("missing fixture");
  const id = slip.action.id;
  await live(() => host.pick?.({ kind: "pending", id }));
  expect(pocket.request?.id).toBe(slip.id);
  const once = pocket.request;
  await live(() => host.pick?.({ kind: "pending", id }));
  expect(pocket.request).not.toBe(once);
  await live(() => host.pick?.({ kind: "loan", id: X.accounts.pretAuto }));
  expect(host.view?.openLoan).toBe(X.accounts.pretAuto);
  expect(host.view?.focusLoan).toBe(X.accounts.pretAuto);
  await live(() => host.view?.onToggleLoan(X.accounts.pretEtudiant));
  expect(host.view?.openLoan).toBe(X.accounts.pretEtudiant);
  expect(host.view?.focusLoan).toBeNull();
  await live(() => host.close?.());
  expect(host.view?.openLoan).toBeNull();
});
it("keeps a pending review open until native dismissal and tells the stack which action succeeded", async () => {
  await render();
  const id = X.pendingTransfers.voyageBilletsDeTrain;
  const request = { kind: "pending" as const, id };
  const settled = vi.fn();
  await live(() => {
    void Promise.resolve(pocket.onSheet(request)).then(settled);
  });
  expect(settled).not.toHaveBeenCalled();
  const first = host.sheet.mock.calls.at(-1)?.[0];
  await live(() => first.onPendingSaved(id, "ignore"));
  expect(settled).not.toHaveBeenCalled();
  await live(() => first.onClose());
  expect(settled).toHaveBeenCalledWith("ignore");
  await live(() => {
    void Promise.resolve(pocket.onSheet(request)).then(settled);
  });
  await live(() => host.sheet.mock.calls.at(-1)?.[0].onClose());
  expect(settled).toHaveBeenLastCalledWith(false);
});

it("lines _Comptes archivés_ up with the headings: a flush text button", async () => {
  ledger = new TestStore({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === X.accounts.livretA
        ? { ...a, archivedAt: "2026-12-10T00:00:00.000Z" }
        : a,
    ),
  });
  state = ledger.state;
  await render();
  expect(host.buttons.has("Comptes archivés")).toBe(true);
  expect(host.flush.get("Comptes archivés")).toBe("start");
});

it("offers the three creations and still reaches each everyday account type", async () => {
  await render();
  expect(host.buttons.has("Comptes archivés")).toBe(false);
  // _+ Ajouter ▾_ (AM17): a menu button, open while its menu is.
  expect(host.menus.get("Ajouter")).toEqual({ expanded: false });
  await live(() => host.buttons.get("Ajouter")?.());
  expect(host.menus.get("Ajouter")).toEqual({ expanded: true });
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
it("keeps _Ajouter_ collapsed when the account kinds open from the pocket's empty state", async () => {
  await render();
  await live(() => pocket.onCreateAccount?.());
  expect(host.menu).toHaveLength(4);
  expect(host.menus.get("Ajouter")).toEqual({ expanded: false });
  // Opened from the bar, then on to the kinds: still the bar's menu.
  await live(() => host.buttons.get("Ajouter")?.());
  await live(() => host.menu[0]?.onPress());
  expect(host.menu).toHaveLength(4);
  expect(host.menus.get("Ajouter")).toEqual({ expanded: true });
});
it("asks before removing a loan, and uses the same sheets from the list", async () => {
  await render();
  await live(() => choose("loan", X.accounts.pretAuto, "Supprimer"));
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
it("doesn’t undo a loan archive over a newer edit", async () => {
  await render();
  const id = X.accounts.pretAuto;
  await live(() => choose("loan", id, "Supprimer"));
  await live(() => host.confirm.mock.calls.at(-1)?.[0].onConfirm());
  ledger.put("account", ledger.get("account", id));
  state = ledger.state;
  await live(() => host.show.mock.calls[0]?.[0].action.onPress());
  expect(host.saved).toHaveBeenCalledOnce();
  expect(host.show).toHaveBeenLastCalledWith({ message: copy.changedRecord });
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

function barFocus(id: string) {
  const view = host.view;
  const row = view?.view.debts?.rows.find((d) => d.id === id);
  if (!view || !row) throw Error("missing bar");
  const open = view.openLoan === id;
  const bar = view.renderBar({
    row,
    open,
    focus: open && view.focusLoan === id,
    onToggle: () => view.onToggleLoan(row.id),
    children: null,
  });
  if (!isValidElement<{ focus: boolean }>(bar))
    throw Error("missing repayment bar");
  return bar.props.focus;
}

it("keeps the Back subscription below a pinned reader across sync and returns focus only to the closed bar", async () => {
  await render();
  const id = X.accounts.pretAuto;
  const other = X.accounts.pretEtudiant;
  await live(() => host.view?.onToggleLoan(id));
  const close = host.close;
  expect(close).not.toBeNull();
  expect(barFocus(id)).toBe(false);
  state = stateFromWorld(W);
  await root.rerender(
    <ComptesList
      renderPot={() => null}
      renderPocket={() => null}
      loading={null}
    />,
  );
  expect(host.close).toBe(close);
  await live(() => host.close?.());
  expect(host.view?.openLoan).toBeNull();
  expect(barFocus(id)).toBe(true);
  expect(barFocus(other)).toBe(false);
  await live(() => host.view?.onToggleLoan(other));
  expect(barFocus(id)).toBe(false);
  expect(barFocus(other)).toBe(false);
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

it("pulls to sync, the scroll view right inside (AC-23)", async () => {
  await render();
  const inside = host.refreshable.mock.calls.at(-1)?.[0];
  expect(
    isValidElement<{ nestedScrollEnabled: boolean }>(inside) &&
      inside.props.nestedScrollEnabled,
  ).toBe(true);
});

it("moves a loan one place without a word, and never past the end (AC-19)", async () => {
  await render();
  const loans = () =>
    comptesPage(state, W.today).view.debts?.rows.map((d) => d.id);
  const [first, second] = loans() ?? [];
  if (!first || !second) throw Error("two loans");
  expect(
    host
      .items?.({ kind: "loan", id: first })
      .flat()
      .map((i) => i.label),
  ).not.toContain("Monter");
  await live(() => choose("loan", first, "Descendre"));
  expect(loans()?.slice(0, 2)).toEqual([second, first]);
  expect(host.show).not.toHaveBeenCalled();
  await live(() => choose("loan", first, "Monter"));
  expect(loans()?.slice(0, 2)).toEqual([first, second]);
});

it("deletes an empty pot at once from its row, and says why a full one stays (AC-78)", async () => {
  const id = ledger.ctx.newId();
  ledger.ok({
    type: "pot.create",
    body: {
      id,
      accountId: X.accounts.livretA,
      name: "Vélo",
      icon: "savings",
      startingBalance: 0,
    },
  });
  state = ledger.state;
  await render();
  // Off in its menu, with why under it.
  const full = host
    .items?.({ kind: "pot", id: X.pots.voyage })
    .flat()
    .find((i) => i.label === "Supprimer");
  expect(full).toMatchObject({
    danger: true,
    blocked: "Vide la poche d’abord.",
  });
  await live(() => choose("pot", id, "Supprimer"));
  expect(host.confirm).not.toHaveBeenCalled();
  expect(state.get("pot", id)).toBeFalsy();
  const { message, action } = host.show.mock.calls.at(-1)?.[0] ?? {};
  expect(message).toBe("Poche supprimée");
  await live(() => action.onPress());
  expect(state.get("pot", id)).toMatchObject({ name: "Vélo" });
});

it("keeps the payment tried on a loan's line, with its undo (AC-29)", async () => {
  await render();
  const line = () => state.get("line", X.lines.pretAuto)?.amount;
  const before = line();
  await live(() =>
    host.view?.onKeepPayment(X.accounts.pretAuto, X.lines.pretAuto, 26600),
  );
  expect(line()).toBe(26600);
  const { message, action } = host.show.mock.calls.at(-1)?.[0] ?? {};
  expect(message).toBe(`266${NBSP}€ par mois`);
  await live(() => action.onPress());
  expect(line()).toBe(before);
  // Only an amount the panel offers: an old press changes nothing.
  await live(() =>
    host.view?.onKeepPayment(X.accounts.pretAuto, X.lines.pretAuto, 12300),
  );
  expect(line()).toBe(before);
});
