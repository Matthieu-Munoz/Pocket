import { comptesPage } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { Text } from "react-native";
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import { drawn, named, press } from "../objects/testing";
import { RepaymentBar, revealBar } from "./RepaymentBar";

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
it("opens the plan’s real bar around loan actions with the right month and spoken amount", () => {
  const row = comptesPage(stateFromWorld(W), W.today).view.debts?.rows[0];
  if (!row) throw Error("missing loan");
  const toggle = vi.fn();
  drawn.length = 0;
  const tree = render(
    <RepaymentBar
      row={row}
      open
      focus={false}
      scroll={{ current: null }}
      onToggle={toggle}
    >
      <Text>Paiements</Text>
    </RepaymentBar>,
  );
  const control = named(row.spoken);
  expect(control.accessibilityState).toEqual({ expanded: true });
  expect(tree.nodes.some((n) => n.text === "mars 2028")).toBe(true);
  press(control);
  expect(toggle).toHaveBeenCalledOnce();
});
it("reveals a linked bar from its content position, without animating or stealing a later request", () => {
  const content = {};
  const scroll = { getInnerViewRef: () => content, scrollTo: vi.fn() };
  let measure!: (x: number, y: number) => void;
  const node = {
    measureLayout: (c: unknown, done: typeof measure) => {
      expect(c).toBe(content);
      measure = done;
    },
  };
  const cancel = revealBar(scroll, node);
  cancel();
  measure(0, 456);
  expect(scroll.scrollTo).not.toHaveBeenCalled();
  revealBar(scroll, node);
  measure(0, 456);
  expect(scroll.scrollTo).toHaveBeenCalledWith({ y: 456, animated: false });
});
