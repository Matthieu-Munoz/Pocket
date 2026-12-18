// The sheets' one amount: typed on Pocket's own keys, and never wider than
// its sheet.
import { type as tokenType } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { drawn, motionOff, named } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-reanimated", () =>
  import("./testing").then((m) => m.reanimated()),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", async () => {
  const { reactNative } = await import("./testing");
  return {
    IconButton: (p: { label: string; onPress: () => void }) => (
      <reactNative.Pressable accessibilityLabel={p.label} onPress={p.onPress} />
    ),
  };
});
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => felt.push(kind),
}));
const felt = vi.hoisted(() => [] as string[]);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountEntry, entrySize } = await import("./AmountEntry");
const { SheetKeypad, useKeypadAmount } = await import("./SheetKeypad");

let at: ReturnType<typeof useKeypadAmount>;
function Sheet({ filled, ink }: { filled: number | null; ink: boolean }) {
  at = useKeypadAmount(filled);
  return (
    <>
      <AmountEntry label="Montant" ink={ink} text={at.text} />
      <SheetKeypad onKey={at.press} bottomInset={0} />
    </>
  );
}
const type = async (...keys: string[]) => {
  for (const key of keys)
    await live(() => {
      if (key === "Effacer") {
        const back = named(key);
        (back.onAccessibilityAction as (e: unknown) => void)({
          nativeEvent: { actionName: "activate" },
        });
      } else (named(key).onPress as () => void)();
    });
};
beforeEach(() => {
  drawn.length = 0;
  felt.length = 0;
});

it("the first key replaces an amount filled in, the next ones add to it", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  expect(at.cents).toBe(6800);
  expect(String(named(/^Montant/).accessibilityLabel)).toContain("68 euros");
  await type("7", "1", "Virgule", "2");
  expect(at).toMatchObject({ text: "71,2", cents: 7120 });
  await type("0", "5");
  expect(at.text).toBe("71,20");
  expect(felt).toContain("reject");
  await root.unmount();
});

it("_Effacer_ erases an amount filled in, then one digit at a time", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  await type("Effacer");
  expect(at.cents).toBeNull();
  await type("5", "5", "Effacer");
  expect(at.text).toBe("5");
  await root.unmount();
});

it("no text field: the system's keyboard has nothing to come up for", () => {
  render(<Sheet ink={false} filled={null} />);
  expect(drawn.some((d) => d.type === "TextInput")).toBe(false);
});

it("is slanted while only tried, upright once real", () => {
  const font = (ink: boolean) =>
    render(<Sheet ink={ink} filled={6800} />).text("68").style.fontFamily;
  expect(font(false)).toBe("PocketHero-Pencil");
  expect(font(true)).toBe("PocketHero-SemiBold");
});

it("sets the amount at amount.entrySheet, 54 / 64 (AS-15)", () => {
  const style = render(<Sheet ink filled={6800} />).text("68").style;
  expect(style).toMatchObject({
    fontSize: tokenType.amount.entrySheet.fontSize,
    lineHeight: tokenType.amount.entrySheet.lineHeight,
  });
});

it("fits a narrow phone's sheet at 200 % text", () => {
  for (const chars of [1, 6, 9]) {
    const size = entrySize(chars, 328, 2);
    expect((chars + 1) * 0.74 * size * 2 + 8).toBeLessThanOrEqual(328);
  }
  expect(entrySize(6, 328, 1)).toBe(54);
});

it("widens the thin gap in its supporting text (AS-01b, RC8)", () => {
  const thin = " ";
  render(
    <AmountEntry
      label="Montant"
      ink
      text="2050"
      supportingText={`1${thin}250 € de plus que prévu`}
    />,
  );
  const own = (children: unknown): string =>
    Array.isArray(children)
      ? children.map(own).join("")
      : typeof children === "string"
        ? children
        : "";
  const bare = drawn.filter(
    (d) => d.type === "Text" && /\d \d/.test(own(d.props.children)),
  );
  expect(bare.map((d) => own(d.props.children))).toEqual([]);
});

// A bank balance (Point's _Non, corriger_, D15): Comptes' signed entry, the
// _Changer de signe_ key before the figure, the minus drawn on the figure
// and one signed amount for TalkBack.
it("a signed amount: the Changer de signe key, the minus shown and spoken", async () => {
  const sign = vi.fn();
  render(
    <AmountEntry label="Montant" ink text="45,2" negative onSign={sign} />,
  );
  const key = named("Changer de signe");
  (key.onPress as () => void)();
  expect(sign).toHaveBeenCalledOnce();
  expect(String(named(/^Montant/).accessibilityLabel)).toBe(
    "Montant : moins 45 euros 20",
  );
  const figure = drawn
    .filter((d) => d.type === "Text")
    .map((d) => String(d.props.children ?? ""));
  expect(figure.some((t) => t.startsWith("−"))).toBe(true);
});

it("without onSign there is no sign key, and the amount is never negative", () => {
  render(<AmountEntry label="Montant" ink text="45,2" />);
  expect(() => named("Changer de signe")).toThrow();
  expect(String(named(/^Montant/).accessibilityLabel)).toBe(
    "Montant : 45 euros 20",
  );
});
