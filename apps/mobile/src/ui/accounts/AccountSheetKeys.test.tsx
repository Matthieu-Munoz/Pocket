import { size, space, type as typography } from "@pocket/tokens";
import { useRef, useState } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { CATCHER } from "../add/keypad-input";
import { AccountSheetAmount } from "./AccountSheetKeys";
import { editAmount, type SheetKey } from "./account-sheet-model";

/** The unseen field over the figure (`AmountCatcher`). */
const field = vi.hoisted(() => ({ type: (_: string) => {} }));
const felt = vi.hoisted(() => vi.fn());
vi.mock("react-native", async () => ({
  ...(await import("@/test/native-host")).reactNative,
  TextInput: (p: { onChangeText: typeof field.type }) => {
    field.type = p.onChangeText;
    return null;
  },
}));
vi.mock("expo-clipboard", () => ({}));
vi.mock("../system/haptics", () => ({ haptic: felt }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/PressBase", () => ({ PressBase: () => null }));

// PocketHero-SemiBold's measured advances with tabular digits, including
// the French separators and currency. No layout engine runs in native-host.
const examples = [
  { text: "1357,87", shown: "1 357,87 €", em: 5.848, signed: true },
  { text: "-1357,87", shown: "−1 357,87 €", em: 6.585, signed: true },
  { text: "-99999999,99", shown: "−99 999 999,99 €", em: 9.64, signed: true },
  { text: "99999999,99", shown: "99 999 999,99 €", em: 8.903, signed: false },
  { text: "2", shown: "2 €", em: 1.687, signed: true },
];
it.each([320, 360, 390])(
  "fits corrections and transfers at %i dp without clipping a digit or isolating €",
  (width) => {
    const before = { ...device };
    try {
      for (const fontScale of [1, 2]) {
        Object.assign(device, { width, fontScale });
        for (const { text, shown, em, signed } of examples) {
          const tree = render(
            <AccountSheetAmount
              text={text}
              signed={signed}
              onKey={() => {}}
              onRefused={() => {}}
              disabled={false}
            />,
          );
          const figure = tree.text(shown);
          expect(figure.props.numberOfLines).toBeUndefined();
          expect(figure.props.allowFontScaling).not.toBe(false);
          const label = tree.parentOf(figure);
          expect(label.props.accessibilityLiveRegion).toBe("polite");
          const reserved = tree.nodes
            .filter((n) => n.parent === label.parent && n !== label)
            .reduce((sum, n) => sum + Number(n.style.width ?? 0), 0);
          const room =
            width -
            2 * space[4] -
            (signed ? size.touchTarget : 0) -
            reserved -
            Number(label.style.marginEnd ?? 0);
          const max = Number(figure.props.maxFontSizeMultiplier ?? fontScale);
          const scaledSize =
            Number(figure.style.fontSize) * Math.min(max, fontScale);
          expect(scaledSize * em, shown).toBeLessThanOrEqual(room);
          expect(scaledSize).toBeGreaterThanOrEqual(
            typography.amount.title.fontSize,
          );
          if (text === "2") {
            expect(figure.style.fontSize).toBe(
              typography.amount.entry.fontSize,
            );
            if (fontScale > 1)
              expect(scaledSize).toBeGreaterThan(
                typography.amount.entry.fontSize,
              );
          }
        }
      }
    } finally {
      Object.assign(device, before);
    }
  },
);

it("keeps the same space for the amount as rapid digits make the type smaller", () => {
  const heights = [
    "",
    "9",
    "999",
    "9999",
    "99999",
    "999999",
    "9999999",
    "99999999",
  ].map((text) => {
    const tree = render(
      <AccountSheetAmount
        text={text}
        signed
        disabled={false}
        onKey={() => {}}
        onRefused={() => {}}
      />,
    );
    return tree.nodes.find((n) => n.type === "Text")?.style.lineHeight;
  });
  expect(new Set(heights)).toEqual(
    new Set([typography.amount.entry.lineHeight]),
  );
});

let now = "";
const refused = vi.fn();
function Sheet({ signed }: { signed: boolean }) {
  const [text, setText] = useState<string | undefined>();
  const latest = useRef(text);
  now = text ?? "143,50";
  const onKey = (key: SheetKey) => {
    const next = editAmount(latest.current, latest.current ?? "143,50", key);
    if (next === null) throw new Error(`refused ${key}`);
    latest.current = next;
    setText(next);
  };
  return (
    <AccountSheetAmount
      text={now}
      filled={text === undefined}
      signed={signed}
      onKey={onKey}
      onRefused={refused}
      disabled={false}
    />
  );
}

it("a paste gives a balance its amount, its sign and its zero (LG-02, AN-33)", async () => {
  const root = await mount(<Sheet signed />);
  for (const [copied, text] of [
    ["1200+45,30", "1245,30"],
    ["-0,05", "-0,05"],
    ["1.234.567,89 €", "1234567,89"],
    ["0,00", "0"],
  ] as const) {
    await live(() => field.type(CATCHER + copied));
    expect(now).toBe(text);
  }
  expect(felt).not.toHaveBeenCalled();
  await root.unmount();
});

it("a paste that is no amount leaves the figure and tells the sheet (LG-06)", async () => {
  const root = await mount(<Sheet signed={false} />);
  for (const copied of ["bonjour", "-5"]) {
    felt.mockClear();
    refused.mockClear();
    await live(() => field.type(CATCHER + copied));
    expect(now).toBe("143,50");
    expect(refused).toHaveBeenCalledOnce();
    expect(felt.mock.calls).toEqual([["reject"]]);
  }
  await root.unmount();
});
