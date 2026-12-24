import { comptesPage } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { type ScrollViewInstance, Text } from "react-native";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { choose, drawn, focused, named, press } from "../objects/testing";
import { SubjectMenuProvider } from "./hold-menu";
import { RepaymentBar, revealBar } from "./RepaymentBar";

const host = vi.hoisted(() => ({
  bar: { focus: vi.fn() },
  measure: vi.fn(),
  menu: [] as string[],
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    ...reactNative,
    View: (props: Parameters<typeof reactNative.View>[0]) => {
      const ref = props.ref;
      if (
        props.collapsable === false &&
        ref &&
        typeof ref === "object" &&
        "current" in ref
      ) {
        ref.current = {
          firstElementChild: { firstElementChild: host.bar },
          measureLayout: host.measure,
        };
      }
      return reactNative.View(props);
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: { label: string }[][] }) => {
    host.menu = p.groups.flat().map((i) => i.label);
    return null;
  },
}));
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
it("a hold, or TalkBack's _Plus d'actions_, opens the loan's own menu (AC-18)", async () => {
  const row = comptesPage(stateFromWorld(W), W.today).view.debts?.rows[0];
  if (!row) throw Error("missing loan");
  const items = vi.fn(() => [[{ label: "Paiements", onPress: () => {} }]]);
  const toggle = vi.fn();
  const root = await mount(
    <SubjectMenuProvider value={items}>
      <RepaymentBar
        row={row}
        open={false}
        focus={false}
        scroll={{ current: null }}
        onToggle={toggle}
      >
        {null}
      </RepaymentBar>
    </SubjectMenuProvider>,
  );
  const bar = () => named(row.bar.spoken);
  await live(() => (bar().onLongPress as () => void)());
  expect(items).toHaveBeenLastCalledWith({ kind: row.kind, id: row.id });
  expect(host.menu).toEqual(["Paiements"]);
  host.menu = [];
  await live(() => choose(bar(), "Plus d’actions"));
  expect(items).toHaveBeenCalledTimes(2);
  expect(toggle).not.toHaveBeenCalled();
  await root.unmount();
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

it("restores focus on collapse without scrolling and cancels a stale request", async () => {
  const row = comptesPage(stateFromWorld(W), W.today).view.debts?.rows[0];
  if (!row) throw Error("missing loan");
  const scroll = {
    current: {
      getInnerViewRef: () => ({}),
      scrollTo: vi.fn(),
    } as unknown as ScrollViewInstance,
  };
  const bar = (open: boolean, focus: boolean) => (
    <RepaymentBar
      row={row}
      open={open}
      focus={focus}
      scroll={scroll}
      onToggle={vi.fn()}
    >
      <Text>Paiements</Text>
    </RepaymentBar>
  );
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => frames.push(fn));
  focused.length = 0;
  const root = await mount(bar(true, true));
  try {
    expect(host.measure).toHaveBeenCalledOnce();
    await root.rerender(bar(false, true));
    expect(frames).toHaveLength(2);
    for (const frame of frames.splice(0)) frame();
    expect(focused).toEqual([[host.bar, "focus"]]);
    expect(host.measure).toHaveBeenCalledOnce();
    expect(scroll.current.scrollTo).not.toHaveBeenCalled();
    await root.rerender(bar(false, true));
    expect(frames).toHaveLength(0);
    await root.rerender(bar(true, false));
    await root.rerender(bar(false, true));
    await root.rerender(bar(false, false));
    for (const frame of frames) frame();
    expect(focused).toHaveLength(1);
  } finally {
    await root.unmount();
    vi.unstubAllGlobals();
  }
});
