// The figure in Plan's, À venir's and Activité's pockets (03-typography §
// Object type scale, `amount.pocketFigure`; AS-10b): one part, three screens.
import { type } from "@pocket/tokens";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PocketFigure } = await import("./PocketFigure");

it("sets the euros at 52 / 58 and the cents at 28, widened, in one line", () => {
  const tree = render(<PocketFigure cents={154137} kind="planned" />);
  const figure = tree.nodes.find((n) => n.props.adjustsFontSizeToFit);
  expect(figure?.props.numberOfLines).toBe(1);
  expect(figure?.style).toMatchObject({
    fontFamily: "PocketHero-Pencil",
    fontSize: type.amount.pocketFigure.fontSize,
    lineHeight: type.amount.pocketFigure.lineHeight,
  });
  expect(figure?.text).toBe("1541");
  const gap = tree.nodes.find((n) => n.text === " ");
  expect(Number(gap?.style.letterSpacing)).toBeGreaterThan(0);
  const cents = tree.nodes.find((n) => n.text.startsWith(","));
  expect(cents?.text).toBe(",37 €");
  expect(cents?.style).toMatchObject({
    fontFamily: "PocketHero-PencilMedium",
    fontSize: type.amount.pocketFigureCents.fontSize,
  });
  expect(figure?.props.accessibilityLabel).toMatch(/1541 euros 37/);
});

it("is ink when real, in the colour it is given, and says what it's told", () => {
  const tree = render(
    <PocketFigure
      cents={-1200}
      kind="real"
      color="#000001"
      accessibilityLabel="Il manque 12 euros"
    />,
  );
  const figure = tree.nodes.find((n) => n.props.adjustsFontSizeToFit);
  expect(figure?.style).toMatchObject({
    fontFamily: "PocketHero-SemiBold",
    color: "#000001",
  });
  expect(figure?.props.accessibilityLabel).toBe("Il manque 12 euros");
});
