// Hardware back on the check-in (weekly-check-in.md: pushed over Home).
// Opened cold from the weekly notification (`pocket://point`), nothing is
// under it: back lands on Home instead of leaving the app, as Add and the
// close do. With a screen underneath, the navigator pops as usual.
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
const nav = { canGoBack: true, replace: vi.fn() };
vi.mock("expo-router", () => ({
  useFocusEffect: (fn: Effect) => {
    focusEffects.push(fn);
  },
  router: {
    canGoBack: () => nav.canGoBack,
    replace: (href: string) => nav.replace(href),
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

const { useCheckInBack } = await import("./back");

/** What RN does on a press: newest listener first, stop at the first `true`. */
function pressBack(): boolean {
  for (let i = listeners.length - 1; i >= 0; i--)
    if (listeners[i]?.()) return true;
  return false;
}

beforeEach(() => {
  listeners.length = 0;
  focusEffects.length = 0;
  nav.canGoBack = true;
  nav.replace.mockClear();
});

describe("useCheckInBack", () => {
  it("opened cold (nothing under it): back goes to Home, not out of the app", () => {
    const leaveApp = vi.fn(() => false);
    listeners.push(leaveApp);
    nav.canGoBack = false;
    useCheckInBack();
    for (const effect of focusEffects) effect();
    expect(pressBack()).toBe(true);
    expect(nav.replace).toHaveBeenCalledWith("/");
  });

  it("over Home: the navigator pops", () => {
    const navigatorPop = vi.fn(() => true);
    listeners.push(navigatorPop);
    useCheckInBack();
    for (const effect of focusEffects) effect();
    pressBack();
    expect(navigatorPop).toHaveBeenCalledOnce();
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("blurred (a line opened from Autre…): no listener of its own", () => {
    nav.canGoBack = false;
    useCheckInBack();
    const cleanup = focusEffects.map((effect) => effect());
    for (const c of cleanup) if (typeof c === "function") c();
    expect(listeners).toHaveLength(0);
  });
});
