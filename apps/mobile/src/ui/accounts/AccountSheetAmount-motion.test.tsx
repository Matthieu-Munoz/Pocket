// Comptes' sheets type their amount as Add does (`controls.amount.type`):
// only the digit just typed or erased moves, the rest is the exact amount.
import { motion } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { drawn, phone, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { themeFor, unseenText } from "../theme-map";
import { AccountSheetAmount } from "./AccountSheetKeys";

vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../add/AmountCatcher", () => ({ AmountCatcher: () => null }));
vi.mock("expo-clipboard", () => ({}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("react-native-worklets", () => ({ scheduleOnRN: () => {} }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/PressBase", () => ({ PressBase: () => null }));

beforeEach(reset);

const sheet = (text: string, filled = false) => (
  <AccountSheetAmount
    text={text}
    filled={filled}
    signed
    onKey={() => {}}
    onRefused={() => {}}
    disabled={false}
  />
);
const layer = () => drawn.findLast((d) => d.props.testID === "amount-moving");
/** Types, and gives what the layer over the amount shows, or null. */
async function typed(from: string, to: string, filled = false) {
  const root = await mount(sheet(from, filled));
  drawn.length = 0;
  await root.rerender(sheet(to));
  const over = layer();
  const words = over ? seen(over.props.children) : null;
  const start = over && flatten(over.props.style).transform;
  await root.unmount();
  return { words, start };
}
/** The letters of `node` with a colour of their own to see. */
function seen(node: unknown): string {
  const unseen = unseenText(themeFor("light"));
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(seen).join("");
  const el = node as {
    type?: unknown;
    props?: { style?: never; children?: unknown };
  } | null;
  if (!el?.props) return "";
  return flatten(el.props.style).color === unseen
    ? ""
    : seen(el.props.children);
}

it("the digit typed comes up, alone", async () => {
  const { words, start } = await typed("66", "668");
  expect(words).toBe("8");
  expect(start).toEqual([{ translateY: motion.offset.arrive }]);
});

it("the digit erased leaves, alone", async () => {
  expect((await typed("668", "66")).words).toBe("8");
});

it("a key over the amount filled in starts anew: nothing is erased", async () => {
  expect((await typed("203,32", "2", true)).words).toBe("2");
});

it("two keys between two drawings, 68 to 66: only the last digit moves", async () => {
  expect((await typed("68", "66")).words).toBe("6");
});

it("still when it opens, and for the sign alone", async () => {
  const root = await mount(sheet("203,32", true));
  expect(layer()).toBeUndefined();
  await root.unmount();
  expect((await typed("12", "-12")).words).toBeNull();
});
