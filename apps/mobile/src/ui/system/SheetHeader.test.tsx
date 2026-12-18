// An object sheet's header (AS-11): the title is the type scale's
// `headlineSmallCompact` (21/26, 550), the scrim the token's opacity.
import { elevation } from "@pocket/tokens";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./IconButton", () => ({ IconButton: () => null }));

const { SheetHeader, SHEET_SCRIM } = await import("./SheetHeader");
const { textStyle } = await import("../fonts");

it("sets the title in headlineSmallCompact and the scrim from the token", () => {
  const tree = render(<SheetHeader title="Courses" onClose={() => {}} />);
  expect(tree.text("Courses").style).toMatchObject(
    textStyle("headlineSmallCompact"),
  );
  expect(SHEET_SCRIM).toBe(elevation.scrimOpacityObject);
});
