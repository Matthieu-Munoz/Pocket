// A transaction row's texts (10-accessibility § Text size and zoom; ledger
// MF-1, G-32; audit V3, V4): the meta wraps to a second line before it is
// cut, and from 130 % onto as many as it needs; there the amount goes under
// the name, which is never cut. A transfer's amount is quieter than a spend.
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { RowText } from "./days";

vi.mock("./ReturnTint", () => ({ ReturnTint: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/CrossFade", () => ({
  CrossFade: (p: { children: unknown }) => p.children,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    widenSeparators: (text: string) => text,
    MoneyText: ({ cents, style }: { cents: number; style?: unknown }) => (
      <Text style={style}>{`money:${cents}`}</Text>
    ),
  };
});
vi.mock("./ActivityAvatar", () => ({ ActivityAvatar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { TransactionRow } = await import("./TransactionRow");
const { themeFor } = await import("../theme-map");

const META = "Compte courant";
const text: RowText = {
  primary: "Courses",
  lines: [[{ text: META, icon: null, iconFirst: false, tone: "default" }]],
  amount: {
    cents: -4520 as RowText["amount"]["cents"],
    sign: "auto" as RowText["amount"]["sign"],
    neutral: false,
  },
  avatar: { kind: "none" } as unknown as RowText["avatar"],
  spoken: "Courses, 45 euros 20, Compte courant",
};

const meta = (fontScale: number) => {
  device.fontScale = fontScale;
  const tree = render(<TransactionRow text={text} />);
  const words = tree.text(META);
  return { words, line: tree.parentOf(words) };
};

describe("a transaction row's meta", () => {
  afterEach(() => {
    device.fontScale = 1;
  });

  it("at 100 %: a second line before it is cut (V4)", () => {
    const { words, line } = meta(1);
    expect(words.props.numberOfLines).toBe(2);
    expect(line.style.flexWrap).toBe("wrap");
  });

  it("at 130 % and 200 %: wraps, never cut", () => {
    for (const scale of [Math.fround(1.3), 2]) {
      const { words, line } = meta(scale);
      expect(words.props.numberOfLines).toBeUndefined();
      expect(line.style.flexWrap).toBe("wrap");
    }
  });
});

describe("a transaction row's menu", () => {
  it("opens held, and by TalkBack's Plus d’actions beside Supprimer", () => {
    const onMore = vi.fn();
    const onDelete = vi.fn();
    const row = render(
      <TransactionRow
        text={text}
        onPress={() => {}}
        onMore={onMore}
        onDelete={onDelete}
      />,
    ).nodes.find((n) => n.props.onLongPress);
    const props = row?.props as {
      onLongPress: () => void;
      accessibilityActions: { name: string; label: string }[];
      onAccessibilityAction: (e: unknown) => void;
    };
    props.onLongPress();
    expect(props.accessibilityActions.map((a) => a.label)).toEqual([
      "Plus d’actions",
      "Supprimer",
    ]);
    props.onAccessibilityAction({ nativeEvent: { actionName: "more" } });
    expect(onMore).toHaveBeenCalledTimes(2);
    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe("a transaction row's name and amount (G-32)", () => {
  afterEach(() => {
    device.fontScale = 1;
  });
  const top = (fontScale: number) => {
    device.fontScale = fontScale;
    const tree = render(<TransactionRow text={text} />);
    const name = tree.text("Courses");
    return { name, row: tree.commonParent(name, tree.text("money:-4520")) };
  };

  it("at 100 %: side by side, the name on one line", () => {
    const { name, row } = top(1);
    expect(row.style.flexDirection).toBe("row");
    expect(name.props.numberOfLines).toBe(1);
  });

  it("from 130 %: the amount below the texts, start-aligned, the name whole (AT-11)", () => {
    for (const board of [false, true])
      for (const scale of [Math.fround(1.3), 2]) {
        device.fontScale = scale;
        const tree = render(<TransactionRow text={text} board={board} />);
        const name = tree.text("Courses");
        const words = tree.text(META);
        const money = tree.text("money:-4520");
        const order = (n: { id: number }) => tree.nodes.indexOf(n as never);
        // activity.md:48: the amount below the texts, name then meta.
        expect(order(name)).toBeLessThan(order(words));
        expect(order(words)).toBeLessThan(order(money));
        const column = tree.commonParent(name, money);
        expect(column.style.flexDirection ?? "column").toBe("column");
        expect(tree.parentOf(money).style.alignSelf).toBe("flex-start");
        expect(name.props.numberOfLines).toBeUndefined();
        // A flex name in a column would take no height.
        expect(name.style.flex).toBeUndefined();
      }
  });
});

describe("a transfer's amount (V3)", () => {
  it("is onSurfaceVariant; an expense keeps the money text's ink", () => {
    const color = (neutral: boolean) =>
      render(
        <TransactionRow
          text={{ ...text, amount: { ...text.amount, neutral } }}
        />,
      ).text("money:-4520").style.color;
    expect(color(true)).toBe(themeFor("light").colors.onSurfaceVariant);
    expect(color(false)).toBeUndefined();
  });
});
