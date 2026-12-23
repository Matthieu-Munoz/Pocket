import { comptesPage, formatMoney } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { size } from "@pocket/tokens";
import { afterEach, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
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
vi.mock("./routes", () => ({
  openTransaction: vi.fn(),
  openActivityHistory: vi.fn(),
}));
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

it("renders each day once, planned amounts in pencil and ten linked past operations", () => {
  const subject = { kind: "account" as const, id: X.accounts.compteCourant };
  const {
    view: { detail },
  } = comptesPage(stateFromWorld(W), W.today, subject);
  if (detail?.kind !== "account" || !detail.upcoming)
    throw Error("Missing sample forecast");
  const { upcoming, history } = detail;
  const tree = render(
    <DatedRows subject={subject} upcoming={upcoming} history={history} />,
  );
  const historyButtons = tree.nodes.filter(
    (n) => n.type === "Pressable" && n.props.accessibilityRole === "button",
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
    expect(parent?.type).toBe("View");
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
