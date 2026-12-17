import { size, space, type as typography } from "@pocket/tokens";
import { expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import { AccountSheetAmount } from "./AccountSheetKeys";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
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
      />,
    );
    return tree.nodes.find((n) => n.type === "Text")?.style.lineHeight;
  });
  expect(new Set(heights)).toEqual(
    new Set([typography.amount.entry.lineHeight]),
  );
});
