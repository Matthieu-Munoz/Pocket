import {
  ACCOUNT_IN_USE,
  ACCOUNTS_COPY,
  type AccountCorrectResponse,
  type CommandInput,
  type ComptesPot,
  comptesPage,
  COMPTES_COPY as copy,
  type LocalState,
  type MonthKey,
  newId,
  runCommand,
  spokenMoney,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  FIXTURE_DEVICE_ID,
  recordsFromWorld,
  stateFromRecords,
  stateFromWorld,
} from "@pocket/shared/fixtures/state-from-world";
import { TestStore } from "@pocket/shared/views/testing";
import { motion, size } from "@pocket/tokens";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AccountRoute from "@/app/accounts/[id]/index";
import { type Live, live, mount } from "@/test/live-render";
import { device, flatten } from "@/test/native-host";
import { newDraft } from "../add/draft";
import { drawn, last, motionOff, reactNative } from "../objects/testing";
import { noteOwnChange } from "../own-change";
import { sharedMonth } from "../shared-month";
import type { AccountSheetRequest } from "./BalanceSheet";
import { ComptesDetail } from "./ComptesDetail";
import { HOLD_REPEAT_MS } from "./PotEditor";

// Use the shared ledger and local commands, replacing the native controls only.
type Control = {
  onPress: () => void;
  variant?: string;
  disabled?: boolean;
  onRetry: () => void;
  onConfirm: () => void;
  onBack: () => void;
  label?: string;
  accessibilityLabel?: string;
  titleContent?: ReactNode;
  actions?: ReactNode;
  testID?: string;
  message?: string;
  children?: ReactNode;
  request?: AccountSheetRequest;
  onLongPress: () => void;
  onKept: () => void;
  onClose: () => void;
  onCorrected: (result: AccountCorrectResponse) => void;
  checked?: boolean;
  title?: string;
  confirm?: string;
  accessibilityHint?: string;
};
const ui = vi.hoisted(() => {
  const controls = new Map<string, Control>();
  const record = (key?: string) => (props: Control) => {
    controls.set(
      key ?? props.testID ?? props.label ?? props.accessibilityLabel ?? "",
      props,
    );
    return props.children;
  };
  return {
    controls,
    record,
    /** Each `FormError` drawn, by its message: null while it says nothing. */
    errors: [] as (string | null)[],
    run: vi.fn(),
    show: vi.fn(),
    haptic: vi.fn(),
    push: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    replace: vi.fn(),
    focused: true,
    onBack: null as (() => boolean) | null,
    say: vi.fn(),
    copy: vi.fn(async (_: string) => true),
    roll: vi.fn(),
    state: null as LocalState | null,
    pot: null as ComptesPot | null,
  };
});
/** How a write of the person's runs: its rows move (own-change). */
const OWN = { beforeEmit: noteOwnChange };
vi.mock("../activity/OperationMenu", () => ({
  OperationMenu: (props: Control) => {
    ui.controls.set("operation-menu", props);
    return null;
  },
}));
vi.mock("../activity/SwipeRow", () => ({
  ROW_MENU: {},
  SwipeAction: ({
    children,
  }: {
    children: (remove: () => void) => ReactNode;
  }) => children(() => {}),
}));
vi.mock("../activity/useDelete", () => ({ useDelete: () => vi.fn() }));
vi.mock("expo-clipboard", () => ({ setStringAsync: ui.copy }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../objects/Odometer", async (importOriginal) => {
  const real = await importOriginal<typeof import("../objects/Odometer")>();
  return {
    ...real,
    Odometer: (props: Parameters<typeof real.Odometer>[0]) => {
      ui.roll(props);
      return <real.Odometer {...props} />;
    },
  };
});
vi.mock("react-native", async () => ({
  ...(await import("@/test/native-host")).reactNative,
  View: (p: Control) =>
    p.accessibilityLabel === ACCOUNTS_COPY.potsOverSpoken(2000) ? (
      ui.record()(p)
    ) : (
      <reactNative.View {...p} />
    ),
  AccessibilityInfo: { announceForAccessibility: ui.say },
  BackHandler: {
    addEventListener: (_: string, handle: () => boolean) => {
      ui.onBack = handle;
      return {
        remove: () => {
          ui.onBack = null;
        },
      };
    },
  },
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: {
      push: ui.push,
      navigate: ui.navigate,
      back: ui.back,
      replace: ui.replace,
      canGoBack: () => true,
    },
    useLocalSearchParams: () => ({ id: X.accounts.compteCourant }),
    useIsFocused: () => ui.focused,
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
vi.mock("react-native-gesture-handler", () => ({
  GestureHandlerRootView: ui.record("root"),
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("@/data/local-store", () => ({
  useLocalPhase: () => ({ phase: "ready" }),
  useLocalStore: () => ({
    get state() {
      return ui.state;
    },
    run: ui.run,
  }),
  useBundle: (fn: (s: LocalState) => unknown) => fn(required(ui.state)),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => W.today }));
vi.mock("../plan/pocket-store", () => ({
  retryOpen: vi.fn(),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Screen", () => ({
  Screen: (props: Control) => {
    ui.controls.set("screen", props);
    return (
      <>
        {props.titleContent}
        {props.actions}
        {props.children}
      </>
    );
  },
  ScreenScrollView: ui.record("scroll"),
}));
vi.mock("../system/PressBase", () => ({ PressBase: ui.record() }));
vi.mock("../system/Button", () => ({ Button: ui.record() }));
vi.mock("../system/RingPressable", () => ({ RingPressable: ui.record() }));
vi.mock("../system/IconButton", () => ({ IconButton: ui.record() }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: ui.show }),
}));
vi.mock("../system/haptics", () => ({ haptic: ui.haptic }));
vi.mock("../system/FormError", () => ({
  FormError: (p: Control) => {
    ui.errors.push(p.message ?? null);
    return p.message ? ui.record("error")(p) : null;
  },
}));
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: ui.record("confirm"),
}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (error: Error) => error.message,
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: ui.record("empty") }));
vi.mock("./BalanceSheet", () => ({ BalanceSheet: ui.record("sheet") }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: ({ groups }: { groups: Control[][] }) => {
    for (const item of groups.flat()) ui.record()(item);
    return null;
  },
}));
vi.mock("@/data/close", () => ({ QUEUED_AT_CLOSE: "queued" }));

const { compteCourant: main, livretA: bank } = X.accounts;
const voyage = X.pots.voyage;
const line = X.lines.voyage;
const ctx = {
  today: W.today,
  now: "2026-12-10T12:00:00.000Z",
  deviceId: FIXTURE_DEVICE_ID,
  newId,
};
function required<T>(value: T | null | undefined): T {
  if (value == null) throw Error("Missing fixture value");
  return value;
}
function write(cmd: CommandInput) {
  return runCommand(required(ui.state), cmd, ctx);
}
let view: Live | undefined;
let ledger: TestStore;
beforeEach(() => {
  vi.clearAllMocks();
  drawn.length = 0;
  motionOff.current = false;
  device.fontScale = 1;
  ui.controls.clear();
  ui.pot = null;
  ui.focused = true;
  sharedMonth.set(null);
  ledger = new TestStore(W);
  ui.state = ledger.state;
  ui.run.mockImplementation(
    async (cmd: CommandInput, options?: { beforeEmit?: () => void }) => {
      const outcome = write(cmd);
      if ("writes" in outcome && outcome.writes.length) {
        ledger.apply(outcome.writes);
        ui.state = ledger.state;
        options?.beforeEmit?.();
      }
      return outcome;
    },
  );
});
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.useRealTimers();
});
function control(key: string) {
  const found = ui.controls.get(key);
  if (!found) throw Error(`Missing ${key}: ${[...ui.controls.keys()]}`);
  return found;
}
function press(key: string) {
  const item = control(key);
  if (!item.disabled) item.onPress();
}
function potPage() {
  return (
    <ComptesDetail
      kind="pot"
      id={voyage}
      renderPot={(pot) => {
        ui.pot = pot;
        return null;
      }}
    />
  );
}

it("links past and planned rows, keeps the full history and starts both account sheets", async () => {
  view = await mount(<AccountRoute />);
  expect(control("Corriger le solde").variant).toBe("tonal");
  expect(control("Virement").variant).toBe("text");
  await live(() => press("Plus d’actions"));
  expect(ui.controls.has("Visible à l’accueil")).toBe(false);
  const bill = [...ui.controls.keys()].find((k) => k.includes("Électricité"));
  // Plan or Activité was left on another month: the bill opens on its own.
  sharedMonth.set("2027-02" as MonthKey);
  await live(() => press(required(bill)));
  expect(sharedMonth.get()).toBe("2026-12");
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/plan/line/[id]",
    params: { id: X.lines.electricite },
  });
  const expense = [...ui.controls.keys()].find((k) => k.includes("Prêt auto"));
  expect(expense).toBeDefined();
  await live(() => press(required(expense)));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/transaction/[id]",
    params: { id: expect.any(String) },
  });
  await live(() => press("Voir tout"));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/activity/history",
    params: { account: main },
  });
  await live(() => press("Corriger le solde"));
  expect(control("sheet").request).toEqual({ kind: "correct", id: main });
  await live(() => press("Virement"));
  expect(control("sheet").request).toMatchObject({
    kind: "transfer",
    draft: { accountId: main, potId: null },
  });
});

it("toggles Home on a savings account, with undo, and opens its own pot", async () => {
  view = await mount(<ComptesDetail kind="account" id={bank} />);
  const pot = [...ui.controls.keys()].find((k) => k.startsWith("Poche Voyage"));
  await live(() => press(required(pot)));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/pots/[id]",
    params: { id: voyage },
  });
  await live(() => press("Plus d’actions"));
  const item = control("Visible à l’accueil");
  expect(typeof item.checked).toBe("boolean");
  await live(() => {
    item.onPress();
    item.onPress();
  });
  expect(ui.run).toHaveBeenCalledOnce();
  expect(ui.run.mock.calls[0]?.[0]).toEqual({
    type: "account.star",
    id: bank,
    body: { starred: !item.checked },
  });
  await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
  expect(ui.run).toHaveBeenLastCalledWith(
    {
      type: "account.star",
      id: bank,
      body: { starred: item.checked },
      ifUnchanged: [
        { kind: "account", id: bank, revision: expect.any(String) },
      ],
    },
    OWN,
  );
  expect(ui.haptic).not.toHaveBeenCalledWith("confirm");
});

it.each(["visibility", "archive pot", "archive account"])(
  "keeps a later edit when undoing %s",
  async (action) => {
    const pot = action === "archive pot";
    view = await mount(
      pot ? potPage() : <ComptesDetail kind="account" id={bank} />,
    );
    await live(() => press("Plus d’actions"));
    if (action === "visibility") await live(() => press("Visible à l’accueil"));
    else {
      await live(() => press("Archiver"));
      await live(() => control("confirm").onConfirm());
    }
    if (pot) ledger.put("pot", ledger.get("pot", voyage));
    else ledger.put("account", ledger.get("account", bank));
    ui.state = ledger.state;
    await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
    expect(ui.run).toHaveBeenCalledOnce();
    expect(ui.show).toHaveBeenLastCalledWith({ message: copy.changedRecord });
  },
);

it("tries the goal locally, retargets rapid taps, and cancels before Back", async () => {
  vi.useFakeTimers();
  view = await mount(potPage());
  const original = required(ui.pot);
  await live(() => press(required(original.editor?.aim).label));
  expect(ui.pot?.editor?.amount).toBe(23000);
  expect(ui.pot?.laterLevel).toBe(1);
  expect(ui.pot?.level).toBe(original.level);
  expect(ui.pot?.pay).toBeNull();
  await live(() => press("Annuler"));
  expect(ui.pot?.laterLevel).toBe(original.laterLevel);
  await live(() => {
    press("pot-increase");
    press("pot-increase");
  });
  expect(ui.pot?.editor?.amount).toBe(22000);
  expect(ui.say).not.toHaveBeenCalled();
  vi.advanceTimersByTime(600);
  expect(ui.say).toHaveBeenCalledOnce();
  expect(ui.say.mock.calls[0]?.[0]).toContain(required(ui.pot?.result).spoken);
  await live(() => {
    expect(ui.onBack?.()).toBe(true);
  });
  expect(ui.pot?.editor?.change).toBeNull();
  expect(ui.run).not.toHaveBeenCalled();
  expect(ui.back).not.toHaveBeenCalled();
  await live(() => control("screen").onBack());
  expect(ui.back).toHaveBeenCalledOnce();
});

it("retains a failed trial, locks the saving step, then retries once offline with one confirmation and undo", async () => {
  ui.errors.length = 0;
  view = await mount(potPage());
  expect(ui.errors.slice(0, 2)).toEqual([null, null]);
  const wait = Promise.withResolvers<unknown>();
  ui.run.mockReturnValueOnce(wait.promise);
  await live(() => press("pot-decrease"));
  const change = required(ui.pot?.editor?.change);
  expect(change.save.body.amount).toBe(19000);
  expect(ui.run).not.toHaveBeenCalled();
  await live(() => {
    press(change.keep);
    press(change.keep);
  });
  expect(ui.run).toHaveBeenCalledOnce();
  expect(ui.run.mock.calls[0]?.[0]).toEqual(change.save);
  expect(control("pot-increase").disabled).toBe(true);
  await live(() => {
    expect(ui.onBack?.()).toBe(true);
  });
  expect(ui.back).not.toHaveBeenCalled();
  await live(() => {
    wait.reject(new Error("refus"));
  });
  expect(ui.pot?.editor?.amount).toBe(19000);
  expect(control("error").message).toBe("refus");
  // The page's and the pot's stay mounted, and only the pot's speaks.
  expect(ui.errors.slice(-2)).toEqual([null, "refus"]);
  expect(ui.haptic.mock.calls).toEqual([["reject"]]);
  commitAmount(change.save.body.amount);
  await live(() => {
    control("error").onRetry();
  });
  expect(ui.run).toHaveBeenCalledTimes(2);
  expect(ui.show.mock.calls[0]?.[0].message).toBe(change.saved);
  expect(ui.haptic.mock.calls).toEqual([["reject"], ["confirm"]]);
  await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
  expect(ui.run).toHaveBeenLastCalledWith(
    {
      ...change.undo,
      ifUnchanged: [{ kind: "line", id: line, revision: expect.any(String) }],
    },
    OWN,
  );
  expect(ui.haptic).toHaveBeenCalledTimes(2);
});

it("keeps a trial across sync, uses the latest amount for undo and never patches a replacement line", async () => {
  view = await mount(potPage());
  await live(() => press("pot-increase"));
  ui.state = stateFromWorld({
    ...W,
    lines: W.lines.map((l) => (l.id === line ? { ...l, amount: 18000 } : l)),
  });
  await view.rerender(potPage());
  const changed = required(ui.pot?.editor?.change);
  expect(changed.save.body.amount).toBe(21000);
  expect(changed.undo.body.amount).toBe(18000);
  ui.state = stateFromWorld({
    ...W,
    lines: W.lines.map((l) => (l.id === line ? { ...l, id: newId() } : l)),
  });
  await live(() => press(changed.keep));
  expect(ui.run).not.toHaveBeenCalled();
  await view.rerender(potPage());
  expect(ui.pot?.editor?.change).toBeNull();
  expect(ui.show).toHaveBeenCalledExactlyOnceWith({
    message: "Cette ligne n’existe plus",
  });
});

// Seen on the emulator, 23 December: the page emptied for nine frames, its
// arrow alone, before it went back.
it("an archived pot's page leaves as it was, and takes no more taps", async () => {
  view = await mount(potPage());
  await live(() => press("Plus d’actions"));
  await live(() => press("Archiver"));
  await live(() => control("confirm").onConfirm());
  expect(ui.back).toHaveBeenCalledOnce();
  ui.controls.clear();
  ui.pot = null;
  await view.rerender(potPage());
  expect(ui.pot).toMatchObject({ name: "Voyage" });
  expect(control("Payer avec cette poche").disabled).toBe(true);
  expect(control("Plus d’actions").disabled).toBe(true);
  expect(ui.controls.has("confirm")).toBe(false);
  expect(ui.back).toHaveBeenCalledOnce();
});

it("only exits a deleted pot while its page has focus, once", async () => {
  view = await mount(potPage());
  await live(() => press("pot-increase"));
  const keep = required(ui.pot?.editor?.change).keep;
  ui.focused = false;
  ui.state = stateFromWorld({
    ...W,
    pots: W.pots.filter((p) => p.id !== voyage),
  });
  await live(() => press(keep));
  expect(ui.run).not.toHaveBeenCalled();
  await view.rerender(potPage());
  expect(ui.back).not.toHaveBeenCalled();
  ui.focused = true;
  await view.rerender(potPage());
  await view.rerender(potPage());
  expect(ui.back).toHaveBeenCalledOnce();
  expect(ui.show).toHaveBeenCalledExactlyOnceWith({
    message: "Cette poche n’existe plus",
  });
});

it("opens a pot payment and prefilled transfer, edits the pot and offers archive undo", async () => {
  view = await mount(potPage());
  await live(() => press("Payer avec cette poche"));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/add",
    params: { pot: voyage },
  });
  await live(() => press("Plus d’actions"));
  // Comptes reads today: its editors open on the current month.
  sharedMonth.set("2027-02" as MonthKey);
  await live(() => press("Modifier la ligne"));
  expect(sharedMonth.get()).toBeNull();
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/plan/line/[id]",
    params: { id: line },
  });
  await live(() => press("Plus d’actions"));
  // The retired _Voir la projection_ reads as the loan menu does (AM6).
  await live(() => press("Les mois à venir"));
  expect(ui.navigate).toHaveBeenCalledWith({
    pathname: "/plan",
    params: { view: "ahead", projection: voyage },
  });
  await live(() => press("Plus d’actions"));
  await live(() => press("Modifier"));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/pots/[id]/edit",
    params: { id: voyage },
  });
  await live(() => press("Plus d’actions"));
  await live(() => press("Virement"));
  expect(control("sheet").request).toMatchObject({
    kind: "transfer",
    draft: { potId: voyage, accountId: bank },
  });
  await live(() => press("Plus d’actions"));
  await live(() => press("Archiver"));
  await live(() => {
    control("confirm").onConfirm();
    control("confirm").onConfirm();
  });
  expect(ui.run).toHaveBeenCalledOnce();
  expect(ui.run.mock.calls[0]?.[0]).toEqual({
    type: "pot.archive",
    id: voyage,
  });
  expect(ui.back).toHaveBeenCalledOnce();
  // A dialog's confirming action (AS41).
  expect(ui.haptic.mock.calls).toEqual([["confirm"]]);
  await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
  expect(ui.run).toHaveBeenLastCalledWith(
    {
      type: "pot.unarchive",
      id: voyage,
      ifUnchanged: [{ kind: "pot", id: voyage, revision: expect.any(String) }],
    },
    OWN,
  );
});

it("offers the prefilled savings form with no line and individual editors with several", async () => {
  ui.state = stateFromWorld({
    ...W,
    lines: W.lines.filter((l) => l.id !== line),
  });
  view = await mount(potPage());
  await live(() => press("Mettre de côté"));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/plan/line/[id]",
    params: { id: "new", kind: "savings", pot: voyage },
  });
  const other = required(W.lines.find((l) => l.id === X.lines.epargneGenerale));
  ui.state = stateFromWorld({
    ...W,
    lines: W.lines.map((l) => (l === other ? { ...l, potId: voyage } : l)),
  });
  await view.rerender(potPage());
  expect(ui.pot?.editor).toBeNull();
  const next = required(ui.pot?.lines.find((l) => l.lineId === other.id));
  await live(() => press(next.spoken));
  expect(ui.push).toHaveBeenLastCalledWith({
    pathname: "/plan/line/[id]",
    params: { id: other.id },
  });
});

it("leaves a vanished pot once without announcing a save if the trial became obsolete in flight", async () => {
  view = await mount(potPage());
  await live(() => press("pot-increase"));
  const change = required(ui.pot?.editor?.change);
  const wait = Promise.withResolvers<unknown>();
  ui.run.mockReturnValueOnce(wait.promise);
  const result = write(change.save);
  await live(() => press(change.keep));
  ui.state = stateFromWorld({
    ...W,
    pots: W.pots.filter((p) => p.id !== voyage),
  });
  await view.rerender(potPage());
  await live(() => control("screen").onBack());
  expect(ui.back).not.toHaveBeenCalled();
  await live(() => {
    wait.resolve(result);
  });
  expect(ui.back).toHaveBeenCalledOnce();
  expect(ui.haptic).not.toHaveBeenCalled();
  expect(ui.show).toHaveBeenCalledExactlyOnceWith({
    message: "Cette poche n’existe plus",
  });
});

it("drops a refused line's retry when the line disappears and keeps Plan reachable", async () => {
  view = await mount(potPage());
  await live(() => press("pot-decrease"));
  ui.run.mockRejectedValueOnce(new Error("refus"));
  await live(() => press(required(ui.pot?.editor?.change).keep));
  expect(control("error").message).toBe("refus");
  ui.controls.clear();
  ui.state = stateFromWorld({
    ...W,
    lines: W.lines.filter((l) => l.id !== line),
  });
  await view.rerender(potPage());
  expect(ui.controls.has("error")).toBe(false);
  expect(ui.controls.has("Mettre de côté")).toBe(true);
});

it("stops at ten euros, disables payment for an empty pot and cancels stale speech", async () => {
  vi.useFakeTimers();
  ui.state = stateFromWorld({
    ...W,
    transactions: [],
    pots: W.pots.map((p) =>
      p.id === voyage ? { ...p, startingBalance: 0 } : p,
    ),
    lines: W.lines.map((l) => (l.id === line ? { ...l, amount: 1300 } : l)),
  });
  view = await mount(potPage());
  expect(control("Payer avec cette poche").disabled).toBe(true);
  await live(() => press("pot-decrease"));
  expect(control("pot-decrease").disabled).toBe(true);
  expect(ui.pot?.editor?.amount).toBe(1000);
  await live(() => press("Annuler"));
  vi.advanceTimersByTime(600);
  expect(ui.say).not.toHaveBeenCalled();
  expect(ui.pot?.editor?.amount).toBe(1300);
});

it.each([2, 4])(
  "retains a savings choice with %i other starred current accounts",
  async (count) => {
    const current = required(W.accounts.find((account) => account.id === main));
    const savings = required(W.accounts.find((account) => account.id === bank));
    const extra = Array.from({ length: count }, (_, index) => ({
      ...current,
      id: newId(),
      sortOrder: index + 1,
      starred: true,
    }));
    ui.state = stateFromWorld({
      ...W,
      accounts: [
        current,
        ...extra,
        { ...savings, sortOrder: count + 1, starred: false },
      ],
    });
    view = await mount(<ComptesDetail kind="account" id={bank} />);
    await live(() => press("Plus d’actions"));
    await live(() => press("Visible à l’accueil"));
    expect(ui.run.mock.calls[0]?.[0]).toEqual({
      type: "account.star",
      id: bank,
      body: { starred: true },
    });
    expect(ui.show.mock.calls[0]?.[0].message).toBe(
      count === 2
        ? "Ajouté à l’accueil"
        : "L’accueil est plein : retire un compte d’abord",
    );
  },
);

it("leaves a detail only once even on a double press", async () => {
  view = await mount(potPage());
  await live(() => {
    control("screen").onBack();
    control("screen").onBack();
  });
  expect(ui.back).toHaveBeenCalledOnce();
});

function syncedAmount(amount: number, newRevision = false) {
  const records = recordsFromWorld({
    ...W,
    lines: W.lines.map((l) => (l.id === line ? { ...l, amount } : l)),
  });
  if (newRevision) {
    const newer = required(
      records.find((r) => r.kind === "line" && r.id === line),
    );
    newer.hlc = `1900000000000-0001-${FIXTURE_DEVICE_ID}`;
  }
  return stateFromRecords(records);
}

// Publish the accepted edit before resolving, like the app's LocalStore.
function commitAmount(amount: number, wait?: Promise<void>) {
  ui.run.mockImplementationOnce(
    async (command: CommandInput, options?: { beforeEmit?: () => void }) => {
      const outcome = write(command);
      ui.state = syncedAmount(amount);
      options?.beforeEmit?.();
      await wait;
      return outcome;
    },
  );
}

it.each(["amount", "revision"])(
  "does not confirm a monthly edit superseded by a new %s before run resolves",
  async (kind) => {
    view = await mount(potPage());
    await live(() => press("pot-increase"));
    const change = required(ui.pot?.editor?.change);
    const wait = Promise.withResolvers<void>();
    commitAmount(change.save.body.amount, wait.promise);
    await live(() => press(change.keep));
    ui.state =
      kind === "amount"
        ? syncedAmount(30000)
        : syncedAmount(change.save.body.amount, true);
    await view.rerender(potPage());
    await live(() => {
      wait.resolve();
    });
    expect(ui.show).not.toHaveBeenCalledWith(
      expect.objectContaining({ message: change.saved }),
    );
    expect(ui.haptic).not.toHaveBeenCalled();
  },
);

it.each(["amount", "revision"])(
  "keeps a newer %s when Undo is pressed on a previous receipt",
  async (kind) => {
    view = await mount(potPage());
    await live(() => press("pot-increase"));
    const change = required(ui.pot?.editor?.change);
    commitAmount(change.save.body.amount);
    await live(() => press(change.keep));
    expect(ui.show.mock.calls[0]?.[0].message).toBe(change.saved);
    ui.state =
      kind === "amount"
        ? syncedAmount(30000)
        : syncedAmount(change.save.body.amount, true);
    await live(() => ui.show.mock.calls[0]?.[0].action.onPress());
    expect(ui.run).toHaveBeenCalledOnce();
    expect(ui.show.mock.calls.at(-1)?.[0].message).toBe(
      "Cette ligne a changé sur un autre appareil",
    );
  },
);

it("opens the allocation sheet from the loose savings row", async () => {
  view = await mount(<ComptesDetail kind="account" id={bank} />);
  const loose = [...ui.controls.keys()].find((k) => k.includes("sans poche"));
  await live(() => press(required(loose)));
  expect(control("sheet").request).toEqual({ kind: "allocate", id: bank });
});
it("reads the exact over-balance and offers no allocation when funds run short", async () => {
  const funds = W.accounts.map((a) =>
    a.id === bank ? { ...a, startingBalance: a.startingBalance - 22332 } : a,
  );
  ui.state = stateFromWorld({ ...W, accounts: funds });
  view = await mount(<ComptesDetail kind="account" id={bank} />);
  const notice = control(ACCOUNTS_COPY.potsOverSpoken(2000));
  expect(notice.onPress).toBeUndefined();
});

async function correct(balance: number, stale = false) {
  view = await mount(<ComptesDetail kind="account" id={main} />);
  expect(ui.roll).not.toHaveBeenCalled();
  expect(ui.say).not.toHaveBeenCalled();
  await live(() => press("Corriger le solde"));
  const result = runCommand<"account.correct">(
    required(ui.state),
    { type: "account.correct", id: main, body: { balance } },
    ctx,
  );
  if ("error" in result) throw Error(result.message);
  const transaction = required(result.result.transaction);
  ui.state = stateFromWorld({
    ...W,
    transactions: [...W.transactions, transaction],
  });
  await view.rerender(<ComptesDetail kind="account" id={main} />);
  // The write reached readers before the native close. No travel or speech yet.
  expect(ui.roll).not.toHaveBeenCalled();
  expect(ui.say).not.toHaveBeenCalled();
  await live(() => {
    const sheet = control("sheet");
    sheet.onCorrected(
      stale
        ? { ...result.result, transaction: { ...transaction, id: newId() } }
        : result.result,
    );
    sheet.onClose();
  });
}

it("rolls the live adjustment once after close, then quiets a remote interruption without replaying it", async () => {
  await correct(138219);
  expect(ui.roll).toHaveBeenCalledWith(
    expect.objectContaining({
      from: "1 482,35 €",
      to: "1 382,19 €",
      euroStyle: expect.objectContaining({
        fontSize: 48,
        fontVariant: ["tabular-nums"],
        fontFamily: "PocketHero-SemiBold",
      }),
      centsStyle: expect.objectContaining({
        fontSize: 26,
        fontVariant: ["tabular-nums"],
        color: expect.any(String),
      }),
    }),
  );
  expect(ui.say).toHaveBeenCalledExactlyOnceWith(spokenMoney(138219));
  ui.roll.mockClear();
  ui.say.mockClear();
  drawn.length = 0;
  ui.state = stateFromWorld(W);
  await view?.rerender(<ComptesDetail kind="account" id={main} />);
  expect(ui.roll).not.toHaveBeenCalled();
  expect(
    drawn.some((d) => d.type === "Animated.View" && d.props.entering),
  ).toBe(true);
  expect(ui.say).toHaveBeenCalledExactlyOnceWith(spokenMoney(148235));
  await view?.rerender(<ComptesDetail kind="account" id={main} />);
  expect(ui.say).toHaveBeenCalledOnce();
});

it.each(["stale", "crossing zero", "large text", "reduced", "off screen"])(
  "keeps the exact figure without wheels for %s",
  async (reason) => {
    motionOff.current = reason === "reduced";
    ui.focused = reason !== "off screen";
    device.fontScale = reason === "large text" ? 2 : 1;
    await correct(
      reason === "crossing zero" ? -100 : 12400,
      reason === "stale",
    );
    expect(ui.roll).not.toHaveBeenCalled();
    // Reduced motion keeps the fade (AS16).
    if (reason === "off screen" || reason === "reduced")
      expect(
        drawn.some((d) => d.type === "Animated.View" && d.props.entering),
      ).toBe(reason === "reduced");
    if (reason === "off screen") expect(ui.say).not.toHaveBeenCalled();
  },
);

it("stops immediately when motion is reduced and does not replay", async () => {
  vi.useFakeTimers();
  await correct(125500);
  expect(ui.roll).toHaveBeenCalled();
  ui.roll.mockClear();
  motionOff.current = true;
  await view?.rerender(<ComptesDetail kind="account" id={main} />);
  motionOff.current = false;
  await view?.rerender(<ComptesDetail kind="account" id={main} />);
  await live(() => vi.runOnlyPendingTimers());
  expect(ui.roll).not.toHaveBeenCalled();
  expect(ui.say).toHaveBeenCalledOnce();
});

it("uncovers the exact static text by the end of the balance budget", async () => {
  vi.useFakeTimers();
  await correct(150000);
  const hidden = () =>
    flatten(
      drawn.findLast(
        ({ type, props }) =>
          type === "Animated.View" &&
          props.importantForAccessibility === "no-hide-descendants",
      )?.props.style,
    ).opacity;
  expect(hidden()).toBe(0);
  await live(() => vi.advanceTimersByTime(motion.budget.balance));
  expect(hidden()).toBeUndefined();
  expect(ui.say).toHaveBeenCalledExactlyOnceWith(spokenMoney(150000));
});

it.each([
  [320, 118],
  [390, 150],
])("sizes the detail art for a %i dp screen", async (width, expected) => {
  const previous = device.width;
  try {
    device.width = width;
    view = await mount(potPage());
    const drawing = drawn.find(
      ({ props }) =>
        props.importantForAccessibility === "no-hide-descendants" &&
        flatten(props.style).height === size.potPage,
    );
    expect(flatten(drawing?.props.style).width).toBe(expected);
  } finally {
    device.width = previous;
  }
});

/** Everything said and saved, with the store as it stands now. */
const words = () => ui.show.mock.calls.at(-1)?.[0].message;
const undoLast = () =>
  live(() => ui.show.mock.calls.at(-1)?.[0].action.onPress());

it("corrects the balance from the figure itself (AC-36)", async () => {
  view = await mount(<AccountRoute />);
  const figure = control(spokenMoney(148235));
  expect(figure).toMatchObject({ accessibilityHint: "Corriger le solde" });
  await live(() => figure.onPress());
  expect(control("sheet").request).toEqual({ kind: "correct", id: main });
});

it("copies the balance as a bank's field takes it, and says why the main account stays", async () => {
  view = await mount(<AccountRoute />);
  await live(() => press("Plus d’actions"));
  await live(() => press("Copier le solde"));
  expect(ui.copy).toHaveBeenCalledWith("1482,35");
  expect(ui.haptic).toHaveBeenLastCalledWith("confirm");
  expect(ui.show).not.toHaveBeenCalled();
  // The main account holds operations: the press says why it stays.
  await live(() => press("Supprimer"));
  expect(words()).toBe(ACCOUNT_IN_USE);
  expect(ui.controls.has("confirm")).toBe(false);
  expect(ui.run).not.toHaveBeenCalled();
});

// Fails the day Add opens on `from`: take the filter out of subject-menu.tsx.
it("adds an expense or an income on this account (AC-45)", async () => {
  view = await mount(<ComptesDetail kind="account" id={bank} />);
  await live(() => press("Plus d’actions"));
  expect(ui.controls.has("Copier le solde")).toBe(true);
  for (const [label, type] of [
    [copy.addExpense, "expense"],
    [copy.addIncome, "income"],
  ] as const) {
    const draft = newDraft({
      today: W.today,
      ctx: {
        lines: W.lines,
        accounts: W.accounts,
        pots: W.pots,
        rules: W.rules,
        defaultAccountId: main,
      },
      type,
      from: bank,
    });
    expect(ui.controls.has(label)).toBe(true);
    expect(draft.accountId).toBe(bank);
  }
});

it("holds a past row for the operation's own menu, which TalkBack has too (AC-49)", async () => {
  view = await mount(<ComptesDetail kind="account" id={bank} />);
  const row = required(
    comptesPage(required(ui.state), W.today, { kind: "account", id: bank }).view
      .detail as { history: { rows: { id: string; spoken: string }[] } } | null,
  ).history.rows[0];
  const held = control(required(row).spoken) as Control & {
    accessibilityActions: { name: string; label: string }[];
  };
  expect(held.accessibilityActions.map((a) => a.label)).toEqual([
    "Plus d’actions",
    copy.delete,
  ]);
  expect(ui.controls.has("operation-menu")).toBe(false);
  await live(() => held.onLongPress());
  // It leads nowhere to the page it is on.
  expect(control("operation-menu")).toMatchObject({
    id: required(row).id,
    hide: bank,
  });
  await live(() => control("operation-menu").onClose());
});

it("fills a pot or takes from it, each the right way round", async () => {
  view = await mount(potPage());
  await live(() => press("Plus d’actions"));
  await live(() => press("Mettre de l’argent"));
  expect(control("sheet").request).toMatchObject({
    draft: { accountId: main, toAccountId: bank, toPotId: voyage },
  });
  await live(() => press("Reprendre de l’argent"));
  expect(control("sheet").request).toMatchObject({
    draft: { accountId: bank, potId: voyage, toAccountId: main },
  });
  await live(() => press("Voir le virement à faire"));
  expect(control("sheet").request).toEqual({
    kind: "pending",
    id: X.pendingTransfers.voyageBilletsDeTrain,
  });
});

it("deletes an account made by mistake after its question, and gives it back (AC-78)", async () => {
  const id = ledger.ctx.newId();
  ledger.ok({
    type: "account.create",
    body: {
      id,
      name: "Doublon",
      kind: "cash",
      startingBalance: 0,
      startingDate: W.today,
    },
  });
  ui.state = ledger.state;
  view = await mount(<ComptesDetail kind="account" id={id} />);
  await live(() => press("Plus d’actions"));
  await live(() => press("Supprimer"));
  expect(control("confirm")).toMatchObject({
    title: "Supprimer « Doublon » ?",
    confirm: "Supprimer",
  });
  expect(ui.run).not.toHaveBeenCalled();
  await live(() => control("confirm").onConfirm());
  expect(ui.state?.get("account", id)).toBeFalsy();
  expect(ui.back).toHaveBeenCalledOnce();
  expect(words()).toBe("Compte supprimé");
  await undoLast();
  expect(ui.state?.get("account", id)).toMatchObject({ name: "Doublon" });
});

it("leads a loan's address to its place on Comptes, and an archive's to the archives", async () => {
  const { pretAuto, especes } = X.accounts;
  view = await mount(<ComptesDetail kind="account" id={pretAuto} />);
  expect(ui.replace).toHaveBeenLastCalledWith({
    pathname: "/accounts",
    params: { loan: pretAuto },
  });
  await view.unmount();
  ledger.ok({ type: "account.archive", id: especes });
  ui.state = ledger.state;
  view = await mount(<ComptesDetail kind="account" id={especes} />);
  expect(ui.replace).toHaveBeenLastCalledWith("/accounts/archived");
  expect(ui.back).not.toHaveBeenCalled();
  expect(ui.show).not.toHaveBeenCalled();
});

it("types a pot's exact monthly amount, from the one being tried (AC-57)", async () => {
  view = await mount(potPage());
  await live(() => press(`Chaque mois, ${spokenMoney(20000)}`));
  expect(control("sheet").request).toEqual({ kind: "monthly", id: voyage });
  await live(() => press("pot-increase"));
  await live(() => press(`Chaque mois, ${spokenMoney(21000)}`));
  expect(control("sheet").request).toEqual({
    kind: "monthly",
    id: voyage,
    amount: 21000,
  });
  // Kept from the sheet: the amount tried on the page is over.
  await live(() => control("sheet").onKept());
  expect(required(ui.pot).editor?.change).toBeNull();
});

it("goes on stepping while − or + is held, and stops with the finger (AC-58)", async () => {
  vi.useFakeTimers();
  view = await mount(potPage());
  const amount = () => required(ui.pot).editor?.amount;
  await live(() => control("pot-increase").onLongPress());
  expect(amount()).toBe(21000);
  await live(() => vi.advanceTimersByTime(HOLD_REPEAT_MS * 3));
  expect(amount()).toBe(24000);
  await live(() => {
    (last((p) => !!p.onTouchEnd).onTouchEnd as () => void)();
    vi.advanceTimersByTime(HOLD_REPEAT_MS * 5);
  });
  expect(amount()).toBe(24000);
  // Down to ten euros, and no further.
  await live(() => control("pot-decrease").onLongPress());
  for (let i = 0; i < 40; i++)
    await live(() => vi.advanceTimersByTime(HOLD_REPEAT_MS));
  expect(amount()).toBe(1000);
  expect(control("pot-decrease").disabled).toBe(true);
});

it("a press fades the amount; held, its digits change at once (AC-58)", async () => {
  vi.useFakeTimers();
  view = await mount(potPage());
  const said = (n: unknown): string =>
    Array.isArray(n)
      ? n.map(said).join("")
      : n && typeof n === "object"
        ? said((n as { props: Control }).props.children)
        : String(n ?? "");
  /** Whether the amount before it is still drawn, on its way out. */
  const leaving = async (step: () => void, was: string) => {
    drawn.length = 0;
    await live(step);
    return drawn.some(
      (d) =>
        d.type === "Animated.View" &&
        said(d.props.children).replace(/\s/g, " ") === was,
    );
  };
  const hold = () => control("pot-increase").onLongPress();
  const beat = () => vi.advanceTimersByTime(HOLD_REPEAT_MS);
  await live(hold);
  expect(await leaving(beat, "210 €")).toBe(false);
  expect(await leaving(beat, "220 €")).toBe(false);
  await live(() => (last((p) => !!p.onTouchEnd).onTouchEnd as () => void)());
  expect(required(ui.pot).editor?.amount).toBe(23000);
  expect(await leaving(() => press("pot-increase"), "230 €")).toBe(true);
});
