// The keyboard never covers the focused field (patterns § Keyboard and IME):
// every screen's main scroll view is react-native-keyboard-controller's
// keyboard-aware scroll view, and the pinned primary-button bar rides above
// the keyboard. The scroll view keeps what its callers rely on: the ref
// (FieldAnchor's scroll to a field), keyboardShouldPersistTaps, and the
// scroll handler that collapses the header and reports the offset.
import { space } from "@pocket/tokens";
import type { EffectCallback, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Style } from "@/test/native-host";
import { springFor } from "../motion";
import { themeFor } from "../theme-map";
import { supportingRoom } from "./keyboard";
import { BAR_SPRING } from "./top-app-bar";

// A static render runs no effects: `effects.list` keeps them, so a test can
// mount (run them) and unmount (run what they returned) a scroll view.
const effects = vi.hoisted(() => ({
  list: [] as EffectCallback[],
}));
vi.mock("react", async (importOriginal) => {
  const React = await importOriginal<typeof import("react")>();
  return {
    ...React,
    useEffect: (effect: EffectCallback) => {
      effects.list.push(effect);
    },
  };
});
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
/** The scroll handler the screen hands its scroll view, and its worklet. */
const scrollHandler = vi.hoisted(() => ({
  handler: () => {},
  worklet: null as ((event: unknown) => void) | null,
}));
/**
 * The last render's reactions, so a test can scroll (`scrollTo`), and the
 * springs they started. An animated style keeps its worklet under `animated`:
 * `styleNow` reads it again after a scroll.
 */
const worklets = vi.hoisted(() => ({
  reactions: [] as (() => void)[],
  springs: [] as unknown[][],
}));
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View, ScrollView: View },
    ReduceMotion: { Never: "never" },
    interpolateColor: (at: number, _input: number[], colors: string[]) =>
      colors[Math.round(at)],
    useAnimatedReaction: (
      pick: () => unknown,
      react: (now: unknown, before: unknown) => void,
    ) => {
      let before: unknown = null;
      worklets.reactions.push(() => {
        const now = pick();
        react(now, before);
        before = now;
      });
    },
    useAnimatedScrollHandler: (worklet: (event: unknown) => void) => {
      scrollHandler.worklet = worklet;
      return scrollHandler.handler;
    },
    useAnimatedStyle: (animated: () => unknown) => ({ animated }),
    useSharedValue: (value: unknown) => ({
      value,
      get() {
        return this.value;
      },
    }),
    withSpring: (...spring: unknown[]) => {
      worklets.springs.push(spring);
      return spring[0];
    },
  };
});
vi.mock("react-native-keyboard-controller", async () => {
  const { View } = await import("@/test/native-host");
  return {
    KeyboardAwareScrollView: (props: Record<string, unknown>) => (
      <View {...props} testID="keyboard-aware" />
    ),
    KeyboardStickyView: (props: Record<string, unknown>) => (
      <View {...props} testID="keyboard-sticky" />
    ),
  };
});
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const Part = (props: Record<string, unknown>) => <View {...props} />;
  return {
    default: Part,
    Defs: Part,
    LinearGradient: Part,
    Rect: Part,
    Stop: Part,
  };
});
vi.mock("react-native-worklets", () => ({ scheduleOnRN: () => {} }));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    RNHostView: Pass,
    Text: (p: { children?: ReactNode }) => (
      <View testID="compose-text" {...p} />
    ),
    TopAppBar: Object.assign(Pass, {
      NavigationIcon: Pass,
      Actions: Pass,
      Title: Pass,
    }),
  };
});
vi.mock("../bars/chrome", () => ({
  useContentPadding: () => 0,
  useReselect: () => {},
}));
const icons = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("./IconButton", () => ({
  IconButton: (p: Record<string, unknown>) => {
    icons.push(p);
    return null;
  },
}));
vi.mock("./PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
const scheme = vi.hoisted(() => ({
  now: "light" as "light" | "dark" | "highContrastLight",
}));
const reduced = vi.hoisted(() => ({ now: false }));
vi.mock("./useReducedMotion", () => ({
  useReducedMotion: () => reduced.now,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor(scheme.now) };
});

const { Screen, ScreenScrollView, useScreenScrollY } = await import("./Screen");
const { BottomBar } = await import("./BottomBar");
const { flatten, Text } = await import("@/test/native-host");

/** What `Probe` last read: the screen's scroll offset. */
const probed: { y: { value: number } | null } = { y: null };
function Probe() {
  probed.y = useScreenScrollY() as unknown as { value: number };
  return null;
}

describe("ScreenScrollView", () => {
  it("is the keyboard-aware scroll view, with the caller's props and the screen's scroll handler", () => {
    const tree = render(
      <Screen title="Nouvelle ligne">
        <ScreenScrollView keyboardShouldPersistTaps="handled">
          <Text>Nom</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "keyboard-aware");
    if (!scroll) throw new Error("no keyboard-aware scroll view");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scroll.props.onScroll).toBe(scrollHandler.handler);
    expect(scroll.props.scrollEventThrottle).toBe(16);
    // No pinned bar measured yet: the field and the line under it (font
    // scale 1 here) end space.4 above the keyboard.
    expect(scroll.props.bottomOffset).toBe(space[4] + supportingRoom(1));
    // The field is inside it.
    const label = tree.text("Nom");
    expect(tree.commonParent(label, scroll)).toBeDefined();
  });

  it("forwards its ref to the caller", () => {
    const ref = { current: null as unknown };
    const tree = render(
      <Screen title="Nouvelle ligne">
        <ScreenScrollView ref={ref as never}>
          <Text>Nom</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "keyboard-aware");
    const setRef = scroll?.props.ref;
    if (typeof setRef !== "function") throw new Error("no ref passed down");
    const node = { scrollTo: () => {} };
    setRef(node);
    expect(ref.current).toBe(node);
  });

  // Phase 2 leftovers (ds-repass follow-ups, Phase 7 MK2): the caller's
  // content style lands on a view as tall as the viewport at least, so a
  // `flexGrow`/`justifyContent` in it works as on a plain ScrollView.
  it("grows the caller's content style to the viewport", () => {
    const tree = render(
      <Screen title="Nouvelle ligne">
        <ScreenScrollView contentContainerStyle={{ justifyContent: "center" }}>
          <Text>Nom</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "keyboard-aware");
    if (!scroll) throw new Error("no keyboard-aware scroll view");
    expect(scroll.props.contentContainerStyle).toEqual({ flexGrow: 1 });
    const content = tree.parentOf(tree.text("Nom"));
    expect(content.parent).toBe(scroll.id);
    expect(content.style.flexGrow).toBe(1);
    expect(content.style.justifyContent).toBe("center");
  });

  // ...and a scroll view that replaces another (a list after its loading
  // state) starts at the top, so the bar's colour and the tabs' headers
  // don't keep the old one's offset.
  it("starts the screen's offset over when a new scroll view mounts", () => {
    const seen = probed;
    const tree = render(
      <Screen title="Activité">
        <Probe />
        <ScreenScrollView>
          <Text>Nom</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "keyboard-aware");
    const setRef = scroll?.props.ref;
    if (typeof setRef !== "function" || !seen.y) throw new Error("no ref");
    const first = { scrollTo: () => {} };
    setRef(first);
    seen.y.value = 320;
    // The same view again (a re-render's ref call): the offset stays.
    setRef(null);
    setRef(first);
    expect(seen.y.value).toBe(320);
    // Another view: back to the top.
    setRef({ scrollTo: () => {} });
    expect(seen.y.value).toBe(0);
  });

  // The Phase 2 leftover's own case: inside one Screen, the loading state's
  // scroll view unmounts and the list's mounts in its place (two instances,
  // not one instance given a new node).
  it("starts the screen's offset over when its scroll view unmounts", () => {
    const seen = probed;
    effects.list = [];
    render(
      <Screen title="Activité">
        <Probe />
        <ScreenScrollView key="loading">
          <Text>Chargement</Text>
        </ScreenScrollView>
      </Screen>,
    );
    if (!seen.y) throw new Error("no offset");
    const cleanups = effects.list.map((run) => run());
    seen.y.value = 320;
    // `loading` flips: the first scroll view unmounts.
    for (const cleanup of cleanups) cleanup?.();
    expect(seen.y.value).toBe(0);
  });

  it("keeps sticky rows as the scroll view's direct children", () => {
    const tree = render(
      <Screen title="Activité">
        <ScreenScrollView stickyHeaderIndices={[0]}>
          <Text>Mercredi 9 décembre</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const scroll = tree.nodes.find((n) => n.props.testID === "keyboard-aware");
    if (!scroll) throw new Error("no keyboard-aware scroll view");
    expect(scroll.props.stickyHeaderIndices).toEqual([0]);
    expect(tree.text("Mercredi 9 décembre").parent).toBe(scroll.id);
  });
});

describe("BottomBar", () => {
  it("renders its children inside the keyboard-following wrapper", () => {
    const tree = render(
      <BottomBar>
        <Text>Enregistrer</Text>
      </BottomBar>,
    );
    const sticky = tree.nodes.find((n) => n.props.testID === "keyboard-sticky");
    if (!sticky) throw new Error("no keyboard-sticky wrapper");
    let at = tree.text("Enregistrer");
    while (at.parent !== null && at.id !== sticky.id) at = tree.parentOf(at);
    expect(at.id).toBe(sticky.id);
  });

  it("keeps its bottom inset padding behind the keyboard once it is up", () => {
    const tree = render(
      <BottomBar>
        <Text>Enregistrer</Text>
      </BottomBar>,
    );
    const sticky = tree.nodes.find((n) => n.props.testID === "keyboard-sticky");
    expect(sticky?.props.offset).toEqual({ closed: 0, opened: 48 });
    const bar = tree.parentOf(tree.text("Enregistrer"));
    expect(bar.style.paddingBottom).toBe(space[4] + 48);
  });
});

// A detail screen's title at large text (10-accessibility § Text size and
// zoom; system-components § Top app bar): the Compose bar keeps its title to
// one line with an ellipsis, so at 200 % _Paiement en plusieurs fois_ read
// "Paiement en plusie…". From 130 % the bar is an RN row whose title wraps.
describe("The detail screen's top bar", () => {
  afterEach(() => {
    device.fontScale = 1;
  });
  const TITLE = "Paiement en plusieurs fois";

  it("wraps its title from 130 %: an RN heading with no line cap", () => {
    device.fontScale = 2;
    const tree = render(<Screen title={TITLE} onBack={() => {}} />);
    const title = tree.text(TITLE);
    expect(title.props.accessibilityRole).toBe("header");
    expect(title.props.numberOfLines).toBeUndefined();
    expect(title.style.flex).toBe(1);
  });

  it("says _Retour_ on its arrow, or the screen's own back label", () => {
    device.fontScale = 2;
    icons.length = 0;
    render(<Screen title={TITLE} onBack={() => {}} />);
    expect(icons.at(-1)).toMatchObject({ icon: "arrow_back", label: "Retour" });
    render(
      <Screen title={TITLE} onBack={() => {}} backLabel="Retour au plan" />,
    );
    expect(icons.at(-1)).toMatchObject({
      icon: "arrow_back",
      label: "Retour au plan",
    });
  });

  it("keeps the Compose bar below 130 %", () => {
    device.fontScale = 1;
    const tree = render(<Screen title={TITLE} onBack={() => {}} />);
    expect(() => tree.text(TITLE)).toThrow();
  });
});

// navigation.header.keep-the-page-colour (D47; system-components § The quiet
// header, everywhere): tabs' headers and small bars alike.
describe("The quiet header", () => {
  afterEach(() => {
    scheme.now = "light";
    reduced.now = false;
    device.fontScale = 1;
  });
  /** Every bar a screen can have. */
  const BARS = {
    "small bar": { title: "Réglages", onBack: () => {} },
    "tab's header": { header: <Text>Décembre</Text> },
    "title control": { titleContent: <Text>Courses</Text> },
  };
  const draw = (bar: object = BARS["small bar"]) => {
    worklets.reactions = [];
    worklets.springs = [];
    const tree = render(
      <Screen {...bar}>
        <ScreenScrollView>
          <Text>Compte Google</Text>
        </ScreenScrollView>
      </Screen>,
    );
    const edge = tree.nodes.find((n) => n.props.testID === "header-edge");
    if (!edge) throw new Error("no header edge");
    const run = () => {
      for (const reaction of worklets.reactions) reaction();
    };
    // Reanimated runs each reaction once on mount.
    run();
    const scrollTo = (y: number) => {
      scrollHandler.worklet?.({ contentOffset: { y } });
      run();
    };
    return { tree, edge, scrollTo };
  };
  /** A node's style with its animated part as it is now. */
  const styleNow = ({ style: { animated, ...style } }: HostNode): Style => ({
    ...style,
    ...(typeof animated === "function" ? flatten(animated()) : {}),
  });

  it("keeps the page's colour at the top and under scroll", () => {
    for (const name of ["light", "dark"] as const)
      for (const fontScale of [1, 2])
        for (const [kind, bar] of Object.entries(BARS)) {
          scheme.now = name;
          device.fontScale = fontScale;
          const { tree, scrollTo } = draw(bar);
          for (const y of [0, 1, 400]) {
            scrollTo(y);
            const painted = tree.nodes
              .map((n) => styleNow(n).backgroundColor)
              .filter((c) => c !== undefined);
            expect(
              new Set(painted),
              `${kind}, ${name}, ${fontScale}, y ${y}`,
            ).toEqual(new Set([themeFor(name).colors.surface]));
          }
        }
  });

  it("shows its edge while content is under it, on effects.default", () => {
    const { edge, scrollTo } = draw();
    const opacity = () => styleNow(edge).opacity;
    expect(opacity()).toBe(0);
    worklets.springs = [];
    scrollTo(1);
    expect(opacity()).toBe(1);
    expect(worklets.springs).toEqual([[1, springFor(BAR_SPRING)]]);
    // Further down nothing starts again.
    scrollTo(400);
    expect(opacity()).toBe(1);
    expect(worklets.springs).toHaveLength(1);
    // Back at the top, and pulled past it, the edge is gone.
    scrollTo(0);
    expect(opacity()).toBe(0);
    expect(worklets.springs.at(-1)).toEqual([0, springFor(BAR_SPRING)]);
    scrollTo(-40);
    expect(opacity()).toBe(0);
  });

  it("sets its edge at once under reduced motion", () => {
    reduced.now = true;
    const { edge, scrollTo } = draw();
    const opacity = () => styleNow(edge).opacity;
    expect(opacity()).toBe(0);
    scrollTo(1);
    expect(opacity()).toBe(1);
    scrollTo(0);
    expect(opacity()).toBe(0);
    expect(worklets.springs).toEqual([]);
  });

  it("fades from it over the first 18dp of the content, and takes no touch", () => {
    const { tree, edge } = draw();
    expect(edge.style).toMatchObject({ position: "absolute", top: 0 });
    expect(edge.style.height).toBe(18);
    expect(edge.props.pointerEvents).toBe("none");
    const stops = tree.nodes.filter((n) => n.props.stopColor);
    expect(stops.map((n) => [n.props.stopColor, n.props.stopOpacity])).toEqual([
      [themeFor("light").colors.surface, 1],
      [themeFor("light").colors.surface, 0],
    ]);
    // Over the content: after it, in the same container.
    expect(tree.nodes.indexOf(edge)).toBeGreaterThan(
      tree.nodes.indexOf(tree.text("Compte Google")),
    );
  });

  it("is a 1dp outline line in high contrast", () => {
    scheme.now = "highContrastLight";
    const { tree, edge } = draw();
    expect(edge.style.height).toBe(1);
    expect(edge.style.backgroundColor).toBe(
      themeFor("highContrastLight").colors.outline,
    );
    expect(tree.nodes.some((n) => n.props.stopColor)).toBe(false);
  });
});

describe("the bar's title (AS-19)", () => {
  it("is one line with no `overflow` prop, which yoga read as its own", () => {
    const tree = render(<Screen title="Abonnements" />);
    const title = tree.nodes.find((n) => n.props.testID === "compose-text");
    if (!title) throw new Error("no Compose title");
    expect(title.props.maxLines).toBe(1);
    expect("overflow" in title.props).toBe(false);
  });
});
