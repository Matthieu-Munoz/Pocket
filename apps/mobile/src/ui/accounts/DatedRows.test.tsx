import { comptesPage, formatMoney, type MonthKey } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { size } from "@pocket/tokens";
import { afterEach, expect, it, vi } from "vitest";
import { device, type HostNode, render } from "@/test/native-host";
import { DatedRows, DetailRow } from "./DatedRows";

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
vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("highContrastLight") };
});
vi.mock("../system/Button", async () => ({
  Button: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
const ui = vi.hoisted(() => ({
  line: vi.fn(),
  open: vi.fn(),
  removed: vi.fn(),
  pending: vi.fn(),
}));
vi.mock("./routes", () => ({
  openTransaction: ui.open,
  openLineEditor: ui.line,
  openActivityHistory: vi.fn(),
}));
const state = stateFromWorld(W);
vi.mock("@/data/local-store", () => ({ useLocalStore: () => ({ state }) }));
vi.mock("../activity/OperationMenu", () => ({ OperationMenu: () => null }));
vi.mock("../activity/SwipeRow", () => ({
  ROW_MENU: {},
  SwipeAction: ({
    onAction,
    children,
  }: {
    onAction: (restore: () => void) => void;
    children: (remove: () => void) => unknown;
  }) => children(() => onAction(() => {})),
}));
vi.mock("../activity/useDelete", () => ({ useDelete: () => ui.removed }));
vi.mock("../system/PocketHost", async () => ({
  PocketHost: (await import("@/test/native-host")).View,
}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    Box: View,
    DropdownMenuPopup: View,
    DropdownMenuGroup: View,
    Text,
    Checkbox: View,
    DropdownMenuItem: Object.assign(Pressable, {
      Text: View,
      TrailingIcon: View,
    }),
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => null,
  toggleable: (checked: boolean, action: () => void, props: object) => ({
    checked,
    action,
    ...props,
  }),
}));

afterEach(() => {
  device.fontScale = 1;
});

function tapped(node: HostNode | undefined, prop = "onPress", event?: object) {
  const act = node?.props[prop];
  if (typeof act !== "function") throw Error(`no ${prop}`);
  act(event);
}

it("renders each day once, planned amounts in pencil and ten linked past operations", () => {
  const subject = { kind: "account" as const, id: X.accounts.compteCourant };
  const {
    view: { detail },
  } = comptesPage(state, W.today, subject);
  if (detail?.kind !== "account" || !detail.upcoming)
    throw Error("Missing sample forecast");
  const { history } = detail;
  // The last bill, due in the next budget month.
  const lastBill = detail.upcoming.rows.findLastIndex(
    (r) => r.opens?.kind === "line",
  );
  const upcoming = {
    ...detail.upcoming,
    rows: detail.upcoming.rows.map((r, i) =>
      i === lastBill && r.opens?.kind === "line"
        ? { ...r, opens: { ...r.opens, month: "2027-01" as MonthKey } }
        : r,
    ),
  };
  const tree = render(
    <DatedRows
      subject={subject}
      upcoming={upcoming}
      history={history}
      onPending={ui.pending}
    />,
  );
  const buttons = tree.nodes.filter(
    (n) => n.type === "Pressable" && n.props.accessibilityRole === "button",
  );
  const planned = upcoming.rows.filter((r) => r.opens);
  expect(planned.length).toBeGreaterThan(5);
  const historyButtons = buttons.slice(planned.length);
  expect(buttons.map((n) => n.props.accessibilityLabel)).toEqual(
    [...planned, ...history.rows].map((r) => r.spoken),
  );
  // A press opens the line, or the transfer to make (AC-46); the locked row
  // keeps its height.
  const [bill] = buttons;
  const first = planned[0];
  if (first?.opens?.kind !== "line") throw Error("no planned line");
  tapped(bill, "onPress");
  expect(ui.line).toHaveBeenLastCalledWith(first.opens.id, first.opens.month);
  // Each on the month it falls in.
  const months = planned.flatMap((r, i) => {
    if (r.opens?.kind !== "line") return [];
    tapped(buttons[i]);
    expect(ui.line).toHaveBeenLastCalledWith(r.opens.id, r.opens.month);
    return [r.opens.month];
  });
  expect(new Set(months)).toEqual(new Set(["2026-12", "2027-01"]));
  expect(bill?.style.minHeight).toBe(size.datedRow);
  tapped(buttons[planned.findIndex((r) => r.opens?.kind === "pending")]);
  expect(ui.pending).toHaveBeenCalledWith(
    X.pendingTransfers.voyageBilletsDeTrain,
  );
  // Swiped away, or TalkBack's _Supprimer_: the operation goes (AC-48).
  const [past] = historyButtons;
  expect(past?.props.accessibilityActions).toEqual([
    { name: "more", label: "Plus d’actions" },
    { name: "delete", label: "Supprimer" },
  ]);
  tapped(past, "onAccessibilityAction", {
    nativeEvent: { actionName: "delete" },
  });
  expect(ui.removed).toHaveBeenCalledWith(
    expect.objectContaining({ id: history.rows[0]?.id }),
    expect.any(Function),
  );
  expect(historyButtons.map((n) => n.props.accessibilityLabel)).toEqual(
    history.rows.map((r) => r.spoken),
  );
  expect(historyButtons).toHaveLength(10);
  expect(
    tree.nodes
      .filter((n) => n.style.width === size.dayColumn && n.text)
      .map((n) => n.text),
  ).toEqual(
    [...upcoming.rows, ...history.rows].flatMap((row) =>
      row.dayLabel ? [row.dayLabel] : [],
    ),
  );
  for (const row of upcoming.rows) {
    const parent = tree.nodes.find(
      (n) => n.props.accessibilityLabel === row.spoken,
    );
    expect(parent?.type).toBe(row.opens ? "Pressable" : "View");
    // In the two views it fades in (`CrossFade`).
    const amount = tree.nodes.find(
      (n) =>
        n.style.fontFamily === "PocketNum-Pencil" &&
        tree.parentOf(tree.parentOf(n)).parent === parent?.id,
    );
    expect(amount?.text).toBe(formatMoney(row.amount, { sign: "ledger" }));
  }
  expect(
    tree.nodes.filter((n) => n.style.fontFamily === "PocketNum-Medium"),
  ).toHaveLength(10);
  expect(tree.nodes.some((n) => n.props.label === "Voir tout")).toBe(true);
});

it.each([1, 1.3, 2])(
  "keeps a full name accessible and stacks at large text (%s)",
  (fontScale) => {
    device.fontScale = fontScale;
    const label =
      "Une opération au nom beaucoup plus long que la largeur de l’écran";
    const tree = render(
      <DetailRow label={label} amount="−20 €" date="hier" spoken={label} />,
    );
    const row = tree.parentOf(tree.text(label));
    expect(row.props.accessibilityLabel).toBe(label);
    expect(row.style.flexDirection).toBe(fontScale === 1 ? "row" : undefined);
    expect(tree.text("−20 €").props.numberOfLines).toBeUndefined();
    // The name wraps whole at every size, never cut (FY-01).
    expect(tree.text(label).props.numberOfLines).toBeUndefined();
  },
);

it("widens the separators of an amount sentence set as the label (RC8)", () => {
  // The savings' loose line, negative: _1 200,00 € de trop dans les poches_.
  const label = `${formatMoney(-120000, { centsMode: "always" })} de trop`;
  expect(label).toContain(" ");
  const tree = render(<DetailRow label={label} spoken="spoken" />);
  expect(
    tree.nodes.some((n) => n.text === " " && Number(n.style.letterSpacing) > 0),
  ).toBe(true);
});
