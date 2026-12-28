// What an open month and a project's sheet lead to (actions round, HZ-09 to
// HZ-21): the lines under a figure, the pots and loans under the sentence,
// and a project kept while its savings account is made.
import {
  type IsoDate,
  type MonthKey,
  OUTLOOK_COPY,
  outlook,
} from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as ids,
} from "@pocket/shared/fixtures/example-world";
import { logAutomaticForTest, TestStore } from "@pocket/shared/views/testing";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "../discover/device-record";

type Props = Record<string, unknown> & { children?: ReactNode };
const seen = vi.hoisted(() => ({
  presses: [] as { id: string; onPress: () => void }[],
  buttons: new Map<string, Record<string, unknown>>(),
  name: {} as Record<string, unknown>,
  filled: null as number | null,
  save: vi.fn(),
  line: vi.fn(),
  pot: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("expo-router", () => ({
  router: { navigate: seen.navigate },
  useFocusEffect: () => {},
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../accounts/routes", () => ({
  openLineEditor: seen.line,
  openPot: seen.pot,
  openNewAccount: vi.fn(),
  loanRoute: (id: string) => ({ pathname: "/accounts", params: { loan: id } }),
}));
vi.mock("../home/store-data", () => ({ useTodayStore: () => ({}) }));
vi.mock("../discover/DiscoveryMouth", () => ({ DiscoveryMouth: () => null }));
vi.mock("../objects/Unfold", () => ({
  Unfold: ({ open, children }: Props) => (open ? children : null),
}));
vi.mock("../pocket/MoneyInText", () => ({ MoneyInText: () => null }));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: Props) => {
    seen.presses.push({
      id: String(p.testID),
      onPress: p.onPress as () => void,
    });
    return p.children;
  },
}));
vi.mock("../system/Chevron", () => ({ Chevron: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/SelectMenu", () => ({ SelectMenu: () => null }));
vi.mock("../system/Refreshable", () => ({ Refreshable: () => null }));
vi.mock("../system/Screen", () => ({
  Screen: () => null,
  ScreenScrollView: () => null,
}));
vi.mock("../system/StoreGate", () => ({ StoreGate: () => null }));
vi.mock("../system/screen-shown", () => ({ useScreenShown: () => ({}) }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../objects/Ticket", () => ({ Ticket: () => null }));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: (filled: number | null) => {
    seen.filled = filled;
    return { cents: filled, text: "", helper: null, press: () => {} };
  },
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("../system/Button", () => ({
  Button: (p: Record<string, unknown>) => {
    seen.buttons.set(String(p.label), p);
    return null;
  },
}));
vi.mock("../system/TextField", () => ({
  TextField: (p: Record<string, unknown>) => {
    seen.name = p;
    return null;
  },
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    children: ReactNode;
    action: (done: () => void) => ReactNode;
  }) => (
    <>
      {p.children}
      {p.action(() => {})}
    </>
  ),
}));
vi.mock("../system/Reveal", () => ({
  Reveal: ({ open, children }: Props) => (open ? children : null),
}));
vi.mock("./Forecast", () => ({
  ring: {},
  style: {},
  Reader: () => null,
  ForecastBar: () => null,
  ForecastPocket: () => null,
  useFutureSave: () => ({ save: seen.save, busy: false, error: "" }),
}));
const { MonthDetails } = await import("./MonthDetails");
const { Project } = await import("./AheadScreen");

const today = "2026-12-10" as IsoDate;
const store = new TestStore(exampleWorld, today);
logAutomaticForTest(store, today);
const view = outlook(store.state, today);
if (view.kind !== "plan") throw Error("empty");
const july = view.months.find((m) => m.month === "2027-07");
if (!july) throw Error("no July");

/** The last drawing's pressables with this id, in order. */
const all = (id: string) => seen.presses.filter((p) => p.id === id);
async function press(id: string, at = 0) {
  const target = all(id)[at];
  if (!target) throw Error(`${id} ${at}`);
  seen.presses = [];
  await live(target.onPress);
}

beforeEach(() => {
  seen.presses = [];
  seen.buttons.clear();
  for (const f of [seen.save, seen.line, seen.pot, seen.navigate])
    f.mockClear();
});

it("a figure opens on its lines, each to its editor on that month", async () => {
  const root = await mount(
    <MonthDetails month={july} projections={view.projections} />,
  );
  expect(all("month-row")).toHaveLength(0);
  await press("month-figure", 1);
  expect(all("month-row")).toHaveLength(july.lines.bill.length);
  const at = july.lines.bill.findIndex((l) => l.id === ids.lines.assuranceAuto);
  await press("month-row", at);
  expect(seen.line).toHaveBeenCalledWith(ids.lines.assuranceAuto, "2027-07");
  await root.unmount();
});

it("what is said of a pot opens it, and the sentence its pots and loans", async () => {
  const root = await mount(
    <MonthDetails month={july} projections={view.projections} />,
  );
  await press("month-said");
  expect(seen.pot).toHaveBeenCalledWith(ids.pots.provision);
  await root.rerender(
    <MonthDetails month={july} projections={view.projections} />,
  );
  await press("month-end");
  const places = all("month-row").length;
  expect(places).toBeGreaterThan(1);
  await press("month-row", places - 1);
  expect(seen.navigate).toHaveBeenCalledWith({
    pathname: "/accounts",
    params: { loan: expect.any(String) },
  });
  await root.unmount();
});

const project = (over: object = {}) => (
  <Project
    view={view}
    spread={false}
    draft={{ cents: 120000, name: "Canapé", target: null }}
    close={() => {}}
    onSaved={() => {}}
    onNewAccount={() => {}}
    {...over}
  />
);

it("the keyboard's Terminé saves the project, whose month then opens", async () => {
  const onSaved = vi.fn();
  const root = await mount(project({ onSaved }));
  await live(() => (seen.name.onSubmit as () => void)());
  expect(seen.save).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "project",
      name: "Canapé",
      amount: 120000,
    }),
    expect.any(Function),
  );
  const [action, done] = seen.save.mock.calls[0] ?? [];
  done();
  expect(onSaved).toHaveBeenCalledWith((action as { month: MonthKey }).month);
  await root.unmount();
});

it("goes for a savings account with what was typed, and takes it back", async () => {
  const onNewAccount = vi.fn();
  const root = await mount(
    project({ view: { ...view, accounts: [] }, onNewAccount }),
  );
  expect(seen.filled).toBe(120000);
  expect(seen.name.value).toBe("Canapé");
  const add = seen.buttons.get(OUTLOOK_COPY.addSavingsAccount);
  if (!add) throw Error("no button");
  await live(add.onPress as () => void);
  expect(onNewAccount).toHaveBeenCalledWith({
    cents: 120000,
    name: "Canapé",
    target: null,
  });
  // Without an account, Terminé saves nothing.
  await live(() => (seen.name.onSubmit as () => void)());
  expect(seen.save).not.toHaveBeenCalled();
  await root.unmount();
});

it("a project is tried once its price has an answer", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  const empty = await mount(project({ draft: null }));
  expect(readDiscovery().tried).toEqual([]);
  await empty.unmount();
  const spread = await mount(project({ spread: true }));
  expect(readDiscovery().tried).toEqual([]);
  await spread.unmount();
  const root = await mount(project());
  expect(readDiscovery().tried).toEqual(["project"]);
  await root.unmount();
});
