// A transaction row's meta at large text (10-accessibility § Text size and
// zoom; ledger MF-1): from 130 % the meta words wrap onto more lines instead
// of being cut; below, Activity's rows keep one line each.
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { RowText } from "./days";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../pocket/MoneyText", () => ({ MoneyText: () => null }));
vi.mock("./ActivityAvatar", () => ({ ActivityAvatar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { TransactionRow } = await import("./TransactionRow");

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

  it("at 100 %: one line", () => {
    const { words, line } = meta(1);
    expect(words.props.numberOfLines).toBe(1);
    expect(line.style.flexWrap).toBe("nowrap");
  });

  it("at 130 % and 200 %: wraps, never cut", () => {
    for (const scale of [Math.fround(1.3), 2]) {
      const { words, line } = meta(scale);
      expect(words.props.numberOfLines).toBeUndefined();
      expect(line.style.flexWrap).toBe("wrap");
    }
  });
});
