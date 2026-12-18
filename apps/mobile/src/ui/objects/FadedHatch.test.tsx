// The objects' hatch is `hatch.object` (08-data-viz § Hatches, RC7): ink at
// 18 %, 1.5 / 8, −52°; strong, `hatch.objectPencil`.
import { hatch } from "@pocket/tokens";
import { beforeEach, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { themeFor } from "../theme-map";
import { drawn } from "./testing";

vi.mock("react-native", () => import("./testing").then((m) => m.reactNative));
vi.mock("react-native-svg", () => import("./testing").then((m) => m.svg));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { FadedHatch } = await import("./FadedHatch");
const light = themeFor("light");

beforeEach(() => {
  drawn.length = 0;
});

const stripes = () => {
  const pattern = drawn.find((d) => d.type === "Pattern")?.props;
  const line = drawn.find(
    (d) => d.type === "Rect" && d.props.fillOpacity,
  )?.props;
  return { pattern, line };
};

it.each([
  [false, hatch.object, light.pocket.ink],
  [true, hatch.objectPencil, light.pocket.pencilLine],
])("strong %s draws its hatch token", (strong, look, colour) => {
  render(<FadedHatch ground="#FFFFFF" strong={strong} />);
  const { pattern, line } = stripes();
  expect(pattern).toMatchObject({
    width: look.period,
    patternTransform: `rotate(${look.angle + 90})`,
  });
  expect(line).toMatchObject({
    width: look.line,
    fill: colour,
    fillOpacity: look.opacity,
  });
});
