// A month read on a pocket's columns (`Reader`), told once the finger lifts:
// Rapports' discovery slip leaves then, never under the finger.
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, named } from "../objects/testing";

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("@/data/local-store/device", () => ({ localController: {} }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
}));
vi.mock("../plan/local-api", () => ({ runOn: () => undefined }));
vi.mock("../objects/FadedHatch", () => ({ FadedHatch: () => null }));
vi.mock("../objects/Pocket", () => ({ Pocket: () => null }));
vi.mock("../objects/SlantedLevel", () => ({ SlantedLevel: () => null }));
vi.mock("../objects/Unfold", () => ({ Unfold: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/RingPressable", () => ({ RingPressable: () => null }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Reader } = await import("./Forecast");

const read = vi.fn();
const clear = vi.fn();
const done = vi.fn();
const reader = (index: number) => (
  <Reader
    label="Mois"
    value=""
    index={index}
    count={5}
    read={read}
    clear={clear}
    done={done}
  >
    {null}
  </Reader>
);
const send = (name: string, x: number, y = 0) =>
  live(() =>
    (named("Mois")[name] as (e: unknown) => void)({
      nativeEvent: { locationX: x, pageY: y, layout: { width: 100 } },
    }),
  );

beforeEach(() => {
  drawn.length = 0;
  for (const f of [read, clear, done]) f.mockClear();
});

it("a drag tells once it ends; a tap on another month too", async () => {
  const root = await mount(reader(0));
  await send("onLayout", 0);
  await send("onTouchStart", 5);
  await send("onTouchMove", 50);
  expect(read).toHaveBeenLastCalledWith(2);
  expect(done).not.toHaveBeenCalled();
  await send("onTouchEnd", 50);
  expect(done).toHaveBeenCalledOnce();
  await send("onTouchStart", 90);
  await send("onTouchEnd", 90);
  expect(done).toHaveBeenCalledTimes(2);
  await root.unmount();
});

it("a scroll, and a tap that goes back to every month, read none", async () => {
  const root = await mount(reader(0));
  await send("onLayout", 0);
  await send("onTouchStart", 50);
  await send("onTouchMove", 51, 40);
  await send("onTouchEnd", 51, 60);
  await send("onTouchStart", 5);
  await send("onTouchEnd", 5);
  expect(clear).toHaveBeenCalledOnce();
  expect(done).not.toHaveBeenCalled();
  await root.unmount();
});

it("TalkBack's next month is one read", async () => {
  const root = await mount(reader(0));
  await live(() =>
    (named("Mois").onAccessibilityAction as (e: unknown) => void)({
      nativeEvent: { actionName: "increment" },
    }),
  );
  expect(read).toHaveBeenCalledWith(1);
  expect(done).toHaveBeenCalledOnce();
  await root.unmount();
});
