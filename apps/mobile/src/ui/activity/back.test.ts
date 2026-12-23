// Hardware back in the search view: it closes the search only while Activity
// is the focused screen. A pushed screen on top (a result's transaction
// screen) or another tab must get the press: RN calls the newest listener
// first, so a listener left registered while Activity is in the background
// would swallow the back meant for them.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = () => boolean;
type Effect = () => (() => void) | undefined;
const listeners: Listener[] = [];
/** Focus effects registered by the hook under test (useFocusEffect). */
const focusEffects: Effect[] = [];

vi.mock("react", () => ({
  // Outside a renderer: useCallback is the identity, useEffect runs at once
  // (the view is mounted).
  useCallback: <T>(fn: T) => fn,
  useEffect: (fn: Effect) => {
    fn();
  },
}));
vi.mock("expo-router", () => ({
  useFocusEffect: (fn: Effect) => {
    focusEffects.push(fn);
  },
}));
vi.mock("react-native", () => ({
  BackHandler: {
    addEventListener: (_: string, listener: Listener) => {
      listeners.push(listener);
      return {
        remove: () => {
          const i = listeners.indexOf(listener);
          if (i >= 0) listeners.splice(i, 1);
        },
      };
    },
  },
}));

const { useSearchBack } = await import("./back");

/** What RN does on a press: newest listener first, stop at the first `true`. */
function pressBack(): boolean {
  for (let i = listeners.length - 1; i >= 0; i--)
    if (listeners[i]?.()) return true;
  return false;
}

beforeEach(() => {
  listeners.length = 0;
  focusEffects.length = 0;
});

describe("useSearchBack", () => {
  it("off, back is the screen's; on, it is taken (a pocket's filter)", () => {
    const clear = vi.fn();
    useSearchBack(clear, false);
    for (const effect of focusEffects) effect();
    expect(pressBack()).toBe(false);
    useSearchBack(clear, true);
    for (const effect of focusEffects) effect();
    expect(pressBack()).toBe(true);
    expect(clear).toHaveBeenCalledOnce();
  });

  it("leaves back to the pushed transaction screen while Activity is blurred", () => {
    // The navigator's own listener, added when the container mounted.
    const navigatorPop = vi.fn(() => true);
    listeners.push(navigatorPop);
    const closeSearch = vi.fn();

    // Search open, a result tapped: /transaction/[id] is pushed, so
    // Activity is mounted but not focused. No focus effect has run.
    useSearchBack(closeSearch);
    pressBack();

    expect(closeSearch).not.toHaveBeenCalled();
    expect(navigatorPop).toHaveBeenCalledOnce();
  });

  it("closes the search while Activity is focused, and stops on blur", () => {
    const navigatorPop = vi.fn(() => true);
    listeners.push(navigatorPop);
    const closeSearch = vi.fn();

    useSearchBack(closeSearch);
    const cleanup = focusEffects.map((effect) => effect());
    pressBack();
    expect(closeSearch).toHaveBeenCalledOnce();
    expect(navigatorPop).not.toHaveBeenCalled();

    // Plan tab, or a pushed screen: Activity blurs.
    for (const c of cleanup) if (typeof c === "function") c();
    pressBack();
    expect(closeSearch).toHaveBeenCalledOnce();
    expect(navigatorPop).toHaveBeenCalledOnce();
  });
});
