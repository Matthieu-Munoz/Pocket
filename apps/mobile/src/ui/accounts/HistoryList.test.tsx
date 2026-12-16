// A detail's _Historique_ on the seed's Livret A (accounts.md § Account
// detail): a transfer's title and its second line wrap, never ellipsized (a
// 360dp phone at 100 % cut _Virement depuis Compte cou…_); the amount stays
// whole beside the title.
import { describe, expect, it, vi } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, ids } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const chain = {
    duration: () => chain,
    springify: () => chain,
    damping: () => chain,
    stiffness: () => chain,
    mass: () => chain,
  };
  return {
    default: { View },
    FadeOut: chain,
    LinearTransition: chain,
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-svg", () => {
  const Nothing = () => null;
  return {
    default: Nothing,
    Circle: Nothing,
    Defs: Nothing,
    Line: Nothing,
    Pattern: Nothing,
    Rect: Nothing,
  };
});
vi.mock("./StarButton", () => ({
  StarButton: () => null,
  useStar: () => ({ on: false, label: "", toggle: () => {} }),
}));
vi.mock("../activity/DayHeader", () => ({ DayHeader: () => null }));
vi.mock("../activity/ActivityAvatar", () => ({ ActivityAvatar: () => null }));
// The pending row's swipe (gesture handler, worklets): not in a history.
vi.mock("../activity/SwipeRow", () => ({ SwipeAction: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HistoryList } = await import("./parts");
const { accountDetail } = await import("./detail-model");

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("HistoryList (Livret A, 360dp, 100 %)", () => {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  const detail = accountDetail(
    data,
    accountsFrom(data, true),
    ids.accounts.livretA,
    date("2026-12-10"),
  );
  const days = (detail?.history ?? []).filter((d) =>
    d.rows.some((r) => r.tx.id === ids.transactions.virementResteNovembre),
  );
  const tree = render(<HistoryList days={days} onOpen={() => {}} />);

  it("lets the title wrap: no line limit, it shrinks beside the amount", () => {
    const title = tree.text("Virement depuis Compte courant");
    expect(title.props.numberOfLines).toBeUndefined();
    expect(title.style.flex ?? title.style.flexShrink).toBe(1);
  });

  it("lets the second line wrap too", () => {
    const line = tree.text("reste de novembre");
    expect(line.props.numberOfLines).toBeUndefined();
    expect(tree.parentOf(line).style.flexWrap).toBe("wrap");
  });

  it("keeps the amount whole beside it", () => {
    const amount = tree.nodes.find(
      (n) => n.type === "Text" && plain(n.text) === "+126,40 €",
    );
    if (!amount) throw new Error("no amount");
    expect(amount.props.numberOfLines).toBeUndefined();
    const title = tree.text("Virement depuis Compte courant");
    const row = tree.commonParent(title, amount);
    const item = tree.itemIn(row, amount);
    // React Native's default flexShrink is 0: the title gives way, not the amount.
    expect(item.style.flexShrink ?? 0).toBe(0);
    expect(item.style.flex).toBeUndefined();
  });
});
