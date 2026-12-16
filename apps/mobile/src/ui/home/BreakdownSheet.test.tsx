// _D’où vient ce chiffre_: its longest label, _Dépenses à date fixe et
// épargne_, wraps beside its figure at 360 dp, and from 130 % the figure goes
// under its label (03-typography § Scaling), so neither is cut.
import type { BreakdownView } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("@/data/local-store/device", () => ({
  localController: () => null,
  setLocalSession: () => {},
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@expo/ui/jetpack-compose", () => {
  const Pass = ({ children }: { children?: ReactNode }) => children ?? null;
  return { ModalBottomSheet: Pass, RNHostView: Pass };
});
vi.mock("../system/PocketHost", () => ({
  PocketHost: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const nothing = () => null;
vi.mock("../plan/FormSheet", () => ({
  FormSheet: nothing,
  SheetButton: nothing,
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../system/RadioGroup", () => ({ RadioGroup: nothing }));
vi.mock("../add/PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../plan/FormError", () => ({ FormError: nothing }));
vi.mock("../system/DateField", () => ({ DateField: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));

const { BreakdownSheet } = await import("./HomeSheets");

const LABEL = "Dépenses à date fixe et épargne";
const view: BreakdownView = {
  title: "D’où vient ce chiffre",
  rows: [
    {
      key: "committed",
      label: LABEL,
      amount: -151765,
      text: "−1 517,65 €",
      spoken: `${LABEL}, moins 1517 euros 65.`,
      target: "plan",
    },
  ],
  perDay: null,
  week: null,
};

function row() {
  const tree = render(
    <BreakdownSheet view={view} onRow={() => {}} onClose={() => {}} />,
  );
  const label = tree.nodes.find((n) => n.type === "Text" && n.text === LABEL);
  const line = tree.nodes.find(
    (n) => n.props.accessibilityLabel === `${LABEL}, moins 1517 euros 65.`,
  );
  return { label: label?.style, line: line?.style };
}

afterEach(() => {
  device.fontScale = 1;
});

describe("BreakdownSheet", () => {
  it("the label wraps from no minimum width, the figure beside it", () => {
    const { label, line } = row();
    expect(line?.flexDirection).toBe("row");
    expect(label).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
    });
  });

  it("from 130 % the figure goes under its label", () => {
    device.fontScale = 1.3;
    const { label, line } = row();
    expect(line?.flexDirection).toBe("column");
    expect(label?.flexBasis).toBeUndefined();
  });
});

it("exposes the remaining lines on adjustment and links to the previous close", () => {
  const row = view.rows[0];
  if (!row) throw Error("missing fixture row");
  const child = {
    ...row,
    label: "Courses",
    spoken: "Courses",
    target: "override" as const,
    lineId: "food",
  };
  const sheet = {
    ...view,
    note: "Tu peux modifier ces montants.",
    rows: [
      { ...row, key: "remaining", subtotal: true, children: [child] },
      {
        ...row,
        key: "carried",
        target: "close",
        month: "2026-11",
        spoken: "Report",
      },
    ],
  } as BreakdownView;
  const draw = (adjust: boolean) =>
    render(
      <BreakdownSheet
        view={sheet}
        adjust={adjust}
        onRow={() => {}}
        onClose={() => {}}
      />,
    );
  expect(draw(false).nodes.some((n) => n.text === "Courses")).toBe(false);
  const expanded = draw(true);
  for (const label of ["Courses", "Report"]) {
    expect(
      expanded.nodes.find((n) => n.props.accessibilityLabel === label)?.props
        .accessibilityRole,
    ).toBe("button");
  }
  expect(expanded.nodes.some((n) => n.text === sheet.note)).toBe(true);
});

it("closes the accounts recap before navigating to the full list", async () => {
  const actions: string[] = [];
  const tree = render(
    <BreakdownSheet
      view={{ ...view, accounts: true }}
      onRow={() => {}}
      onClose={() => actions.push("close")}
      onAccounts={() => actions.push("accounts")}
    />,
  );
  (
    tree.parentOf(tree.text("Voir tous les comptes")).props
      .onPress as () => void
  )();
  await vi.waitFor(() => expect(actions).toEqual(["close", "accounts"]));
});

it("opens the contributor and move from the deficit breakdown", async () => {
  const sent: unknown[] = [];
  const tree = render(
    <BreakdownSheet
      view={{
        ...view,
        contributor: {
          lead: "",
          target: "unplanned",
          text: "Tu as dépensé 40 € hors plan",
          spoken: "Tu as dépensé 40 euros hors plan",
        },
        move: 1000,
      }}
      onRow={() => {}}
      onClose={() => sent.push("close")}
      onContributor={(id) => sent.push(id)}
      onMove={(amount) => sent.push(amount)}
    />,
  );
  for (const name of [
    "Tu as dépensé 40 € hors plan",
    "Prendre sur une autre ligne",
  ]) {
    (tree.parentOf(tree.text(name)).props.onPress as () => void)();
  }
  await vi.waitFor(() =>
    expect(sent).toEqual(["close", "unplanned", "close", 1000]),
  );
});
