// The sheets' one amount: typed on Pocket's own keys, and never wider than
// its sheet.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { type as tokenType } from "@pocket/tokens";
import { type ReactElement, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { flatten, render } from "@/test/native-host";
import { CATCHER } from "../add/keypad-input";
import { themeFor, unseenText } from "../theme-map";
import { drawn, motionOff, named } from "./testing";

/** The unseen field over the figure (`AmountCatcher`), and the clipboard. */
const field = vi.hoisted(() => ({
  props: null as null | Record<string, unknown>,
}));
const clipboard = vi.hoisted(() => ({ text: "" }));
vi.mock("react-native", () =>
  import("./testing").then((m) => ({
    ...m.reactNative,
    TextInput: (props: Record<string, unknown>) => {
      field.props = props;
      return null;
    },
  })),
);
vi.mock("expo-clipboard", () => ({
  getStringAsync: async () => clipboard.text,
}));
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
const { SheetKeypad } = await import("./SheetKeypad");
const { useSheetAmount } = await import("./useSheetAmount");

let at: ReturnType<typeof useSheetAmount>;
const UNSEEN = unseenText(themeFor("light"));

function Sheet({ filled, ink }: { filled: number | null; ink: boolean }) {
  at = useSheetAmount(filled);
  return (
    <>
      <AmountEntry label="Montant" ink={ink} {...at.entry} />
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

/** What the amount paints now: its own digits, then the moving ones. */
async function painted(
  root: { rerender: (el: ReactElement) => unknown },
  filled: number | null = null,
) {
  drawn.length = 0;
  await root.rerender(<Sheet ink filled={filled} />);
  const own = drawn.findIndex((d) => d.props.testID === "amount-moving");
  const read = (from: number, to: number) =>
    drawn
      .slice(from, to)
      .filter(
        (d) =>
          d.type === "Text" &&
          d.props.children !== "€" &&
          flatten(d.props.style).color !== UNSEEN,
      )
      .flatMap((d) => d.props.children)
      .filter((c) => typeof c === "string")
      .join("");
  const keys = drawn.findIndex((d) => d.props.testID === "sheet-keypad");
  return own < 0
    ? { still: read(0, keys), moving: "" }
    : { still: read(0, own), moving: read(own, keys) };
}

it.each([
  ["6", "the first digit of the amount filled in"],
  ["7", "another one"],
])("over 68 filled in, %s rises: nothing is erased (%s)", async (key) => {
  const root = await mount(<Sheet ink filled={6800} />);
  await type(key);
  // The moving digit is the new one: an erased 8 would be painted here.
  expect(await painted(root, 6800)).toEqual({ still: "", moving: key });
  await type("8");
  expect((await painted(root, 6800)).moving).toBe("8");
  await root.unmount();
});

it("over 6 filled in, 6 then 8 raises only the 8", async () => {
  const root = await mount(<Sheet ink filled={600} />);
  await type("6");
  expect(await painted(root, 600)).toEqual({ still: "6", moving: "" });
  await type("8");
  expect(await painted(root, 600)).toEqual({ still: "6", moving: "8" });
  await root.unmount();
});

it("every sheet that fills an amount in says so to its figure", () => {
  const src = join(import.meta.dirname, "../..");
  const deaf = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
    .map((f) => join(src, f))
    .filter((f) => {
      const code = readFileSync(f, "utf8");
      return (
        /= use(Keypad|Sheet)Amount\((?!null\))/.test(code) &&
        !/filled=\{\w+\.filled\}|\{\.\.\.\w+\.entry\}/.test(code)
      );
    });
  expect(deaf.map((f) => relative(src, f))).toEqual([]);
});

it("_Effacer_ over 68 filled in takes both digits away", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  await type("Effacer");
  expect((await painted(root, 6800)).moving).toBe("68");
  await root.unmount();
});

it("typed fast, every digit is painted with its own key, the last one alone still rising (AF21)", async () => {
  const root = await mount(<Sheet ink filled={null} />);
  const keys = ["7", "1", "9", "Virgule", "2", "5"];
  const texts = ["7", "71", "719", "719,", "719,2", "719,25"];
  for (const [i, key] of keys.entries()) {
    await type(key);
    expect(await painted(root)).toEqual({
      still: texts[i]?.slice(0, -1),
      moving: texts[i]?.slice(-1),
    });
  }
  expect(at.cents).toBe(71925);
  await root.unmount();
});

it("_Effacer_ again and again, what is left is exact at once; the digit leaves over it", async () => {
  const root = await mount(<Sheet ink filled={null} />);
  await type("7", "1", "9");
  await type("Effacer");
  expect(await painted(root)).toEqual({ still: "71", moving: "9" });
  await type("Effacer", "Effacer");
  expect(at.text).toBe("");
  expect((await painted(root)).still).toBe("0");
  await type("4");
  expect(await painted(root)).toEqual({ still: "", moving: "4" });
  await root.unmount();
});

it("two keys in one frame, or a key over an amount filled in: exact, and still on opening", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  expect(await painted(root)).toEqual({ still: "68", moving: "" });
  await type("7");
  expect(await painted(root)).toEqual({ still: "", moving: "7" });
  await live(() => {
    at.press("1");
    at.press("2");
  });
  expect(await painted(root)).toEqual({ still: "7", moving: "12" });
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

/** The system's menu pastes in the field over the figure. */
const paste = (text: string) =>
  live(() =>
    (field.props as { onChangeText: (t: string) => void }).onChangeText(
      `${CATCHER}${text}`,
    ),
  );

it("a paste over a sheet's amount gives its total at once (AN-33, LG-02)", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  // No keyboard of its own as the sheet opens: the figure is the keypad's.
  expect(field.props).toMatchObject({
    autoFocus: false,
    showSoftInputOnFocus: false,
  });
  for (const [copied, text] of [
    ["12+3,50", "15,50"],
    ["1.234,56 €", "1234,56"],
    ["0,05", "0,05"],
  ] as const) {
    drawn.length = 0;
    await paste(copied);
    expect([at.text, felt]).toEqual([text, []]);
    // Updated once: no digit rises.
    expect(drawn.some((d) => d.props.testID === "amount-moving")).toBe(false);
  }
  expect(felt).toEqual([]);
  // The next key is a key again.
  await type("Effacer");
  expect(at.text).toBe("0,0");
  await root.unmount();
});

it("a paste that is no amount says so, leaves the figure, and is worth nothing until the next key (LG-06)", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  const says = () =>
    drawn.some((d) => String(d.props.children).includes("Indique un montant"));
  drawn.length = 0;
  await paste("bonjour");
  expect(says()).toBe(true);
  expect([at.text, at.cents]).toEqual(["68", null]);
  expect(felt).toEqual(["reject"]);
  await root.rerender(<Sheet ink filled={6800} />);
  await type("5");
  expect([at.text, at.cents]).toEqual(["5", 500]);
  drawn.length = 0;
  await root.rerender(<Sheet ink filled={6800} />);
  expect(says()).toBe(false);
  await root.unmount();
});

let below = false;
function Balance() {
  at = useSheetAmount(null);
  const [negative, setNegative] = useState(false);
  below = negative;
  return (
    <AmountEntry
      label="Montant"
      ink
      {...at.entry}
      negative={negative}
      onSign={() => setNegative((was) => !was)}
    />
  );
}

it("a balance takes a pasted zero, and the pasted sign over the key's", async () => {
  const root = await mount(<Balance />);
  for (const [copied, cents, sign] of [
    ["-45,20", 4520, true],
    ["-0,05", 5, true],
    ["12,40", 1240, false],
    ["−3 €", 300, true],
    ["0 €", 0, false],
    ["0,00", 0, false],
  ] as const) {
    await paste(copied);
    expect([copied, at.cents, below]).toEqual([copied, cents, sign]);
  }
  expect(at.text).toBe("0");
  expect(felt).toEqual([]);
  // Past what the keys can type, it is refused whole: never cut short.
  await paste("-250000");
  expect([at.text, at.cents, felt]).toEqual(["0", null, ["reject"]]);
  await root.unmount();
});

it("TalkBack pastes by the figure's action", async () => {
  const root = await mount(<Sheet ink filled={6800} />);
  const figure = named(/^Montant/);
  expect(figure.accessibilityActions).toEqual([
    { name: "paste", label: "Coller" },
  ]);
  clipboard.text = "42,50";
  await live(() =>
    (figure.onAccessibilityAction as (e: object) => unknown)({
      nativeEvent: { actionName: "paste" },
    }),
  );
  expect(at.text).toBe("42,50");
  await root.unmount();
});
