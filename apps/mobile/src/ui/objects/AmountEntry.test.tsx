// The sheets' one amount: read as every amount field, and never wider than
// its sheet.
import { type ReactNode, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { flatten } from "@/test/native-host";
import { drawn, named } from "./testing";

vi.mock("react-native", async () => {
  const { reactNative } = await import("./testing");
  const Input = ({ ref: _, ...p }: { ref?: unknown; children?: ReactNode }) => (
    <reactNative.View {...p} />
  );
  return { ...reactNative, TextInput: Input };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountEntry, entrySize } = await import("./AmountEntry");

const field = () => named("Montant");
type Change = (cents: number | null, error: string | null) => void;
function Entry({ ink, onChange }: { ink: boolean; onChange: Change }) {
  const [cents, setCents] = useState<number | null>(6800);
  return (
    <AmountEntry
      label="Montant"
      ink={ink}
      value={cents}
      onChange={(next, error) => {
        setCents(next);
        onChange(next, error);
      }}
    />
  );
}
const entry = (ink: boolean, onChange: Change = () => {}) => (
  <Entry ink={ink} onChange={onChange} />
);
beforeEach(() => {
  drawn.length = 0;
});

it("a filled amount is selected on focus, and typing gives its cents or why not", async () => {
  const onChange = vi.fn();
  const root = await mount(entry(true, onChange));
  expect(field()).toMatchObject({ value: "68", selectTextOnFocus: true });
  const typed = (text: string) =>
    live(() => (field().onChangeText as (t: string) => void)(text));
  await typed("71,20");
  expect(onChange).toHaveBeenLastCalledWith(7120, null);
  expect(field().value).toBe("71,20");
  await typed("71,205");
  expect(onChange).toHaveBeenLastCalledWith(null, expect.any(String));
  await root.unmount();
});

it("selects only until it has the focus: a second digit never replaces the first", async () => {
  const root = await mount(entry(true));
  await live(() => (field().onFocus as () => void)());
  expect(field().selectTextOnFocus).toBe(false);
  await live(() => (field().onBlur as () => void)());
  expect(field().selectTextOnFocus).toBe(true);
  await root.unmount();
});

it("is slanted while only tried, upright once real", async () => {
  const font = async (ink: boolean) => {
    const root = await mount(entry(ink));
    const { fontFamily } = flatten(field().style);
    await root.unmount();
    return fontFamily;
  };
  expect(await font(false)).toBe("PocketHero-Pencil");
  expect(await font(true)).toBe("PocketHero-SemiBold");
});

it("fits a narrow phone's sheet at 200 % text", () => {
  for (const chars of [1, 6, 9]) {
    const size = entrySize(chars, 312, 2);
    expect((chars + 1) * 0.703 * size * 2 + 8).toBeLessThanOrEqual(312);
  }
  expect(entrySize(6, 312, 1)).toBe(56);
});
