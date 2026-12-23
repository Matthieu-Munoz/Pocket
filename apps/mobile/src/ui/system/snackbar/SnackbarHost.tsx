// The Android snackbar host (system-components § Snackbars, Decisions R2):
// Expo UI's `SnackbarHost`, themed (`inverseSurface`, `inverseOnSurface`,
// `inversePrimary`), at the bottom with `space.4` side margins and `space.2`
// above the dock and the back-to-now accessory (or the bottom inset off the
// tabs; bars spec § Back-to-now accessory). On a screen with a fixed bottom
// panel it sits above the panel (panel.ts), and above the keyboard with it,
// so it never covers a key or a button (G-7). While a screen comes in over
// the tabs it stays where it was, or goes at once above that screen's panel
// when its height is known (Add's keypad); it takes no tap, and an _Annuler_
// pressed then undoes nothing and is offered again (G-34, transition.ts).
//
// Compose's host queues snackbars and has no dismiss, so Pocket drives it:
// every snackbar is shown with `duration: 'indefinite'` on a freshly mounted
// native host (a new key), and Pocket's own timer (8 s with an action, 4 s
// without, the system's _Time to take action_ honoured) fades it out, then
// remounts an empty host. A new snackbar waits for the current one to fade out
// the same way, 150 ms; a replaced undo's action stands (it is simply never
// called). The
// remounted host binds `showSnackbar` only after its first composition, so
// the show is retried a frame apart until it lands (`showWhenReady`).
// While TalkBack is on a snackbar with an action has no timer: it stays until
// the action is used or the screen changes.
//
// `useSnackbarHeight()` is the shown snackbar plus its margin (0 when none),
// for a screen that keeps room for it. It is apart from `useSnackbar()`, which
// never changes: with both in one, showing, measuring and hiding a snackbar
// each rendered every mounted screen again (G-34).
//
// Gaps (Expo UI 58): no swipe to dismiss and no shape (Compose's default
// `corner.extraSmall` stays, as the book allows).
import {
  SnackbarHost as ComposeSnackbarHost,
  Snackbar,
  type SnackbarHostRef,
} from "@expo/ui/jetpack-compose";
import { space } from "@pocket/tokens";
import { usePathname, useSegments } from "expo-router";
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bottomChromeOf, focusedTab, tabChrome } from "../../bars/chrome-store";
import { chromeHeight } from "../../bars/dock-geometry";
import { EXIT_FADE } from "../../motion";
import { useSessionStore } from "../../session-store";
import { settle } from "../../settle";
import { useTheme } from "../../theme";
import { PocketHost } from "../PocketHost";
import { useScreenReader } from "../useScreenReader";
import {
  dismissOnScreenChange,
  INITIAL_SNACKBAR,
  SHORT_MS,
  type ShownSnackbar,
  type SnackbarPlace,
  type SnackbarRequest,
  showWhenReady,
  snackbarBottom,
  snackbarHeight,
  snackbarLift,
  snackbarPlace,
  snackbarReducer,
  snackbarTimeout,
  UNDO_MS,
} from "./model";
import { snackbarPanels } from "./panel";
import { screenTransitions, TRANSITION_CAP_MS } from "./transition";

export type SnackbarApi = {
  show(s: SnackbarRequest): void;
  dismiss(): void;
};

const NOOP: SnackbarApi = { show() {}, dismiss() {} };
const SnackbarContext = createContext<SnackbarApi>(NOOP);
const SnackbarHeight = createContext(0);

/** Shows and dismisses; the same object for the app's whole life. */
export function useSnackbar(): SnackbarApi {
  return use(SnackbarContext);
}

/** The shown snackbar's height plus its margin; 0 when none. */
export function useSnackbarHeight(): number {
  return use(SnackbarHeight);
}

const MARGIN = space[2];
/** _Annuler_'s press can reach JS a little before the touch it came from. */
export const TOUCH_LAG_MS = 100;
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
function recommended(ms: number): Promise<number> {
  if (Platform.OS !== "android") return Promise.resolve(ms);
  return AccessibilityInfo.getRecommendedTimeoutMillis(ms).catch(() => ms);
}

export function SnackbarHost({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const pathname = usePathname();
  const screenReader = useScreenReader();
  const [state, dispatch] = useReducer(snackbarReducer, INITIAL_SNACKBAR);
  const [chrome] = useSessionStore(tabChrome);
  const [focused] = useSessionStore(focusedTab);
  const panel = useSyncExternalStore(
    snackbarPanels.subscribe,
    snackbarPanels.get,
  );
  const keyboard = useReanimatedKeyboardAnimation();
  const [measured, setMeasured] = useState(0);
  const hostRef = useRef<SnackbarHostRef>(null);
  const shownAt = useRef(0);
  /**
   * Whether a screen was coming in at the last touch on the snackbar. Not
   * timed: a busy JS thread can handle the press long after its touch.
   */
  const strayTouch = useRef(false);
  const opacity = useSharedValue(1);
  const { current } = state;

  /** Asked for while another one is up: shown once that one has left. */
  const next = useRef<SnackbarRequest | null>(null);
  /**
   * The one on screen, until it is over: from then on, before the next
   * render too, nothing waits for its fade, which that render cancels.
   */
  const shown = useRef<ShownSnackbar | null>(null);
  const finish = useCallback((id: number) => {
    // Over already (its action pressed as it faded out).
    if (shown.current?.id !== id) return;
    shown.current = null;
    const request = next.current;
    next.current = null;
    dispatch(request ? { type: "show", request } : { type: "dismiss", id });
  }, []);
  const fadeOut = useCallback(
    (id: number) => {
      opacity.value = withTiming(0, EXIT_FADE, (done) => {
        if (done) runOnJS(finish)(id);
      });
    },
    [finish, opacity],
  );

  // Show on the freshly mounted native host, then run Pocket's timer.
  useEffect(() => {
    shown.current = current;
    setMeasured(0);
    opacity.value = 1;
    if (!current) return;
    shownAt.current = Date.now();
    let live = true;
    // A host that can't show it (unmounted, a native error): the snackbar
    // is let go, so the next one isn't held behind it.
    const offer = () =>
      settle(
        showWhenReady({
          show: () =>
            hostRef.current?.showSnackbar({
              message: current.message,
              actionLabel: current.action?.label,
              withDismissAction: false,
              duration: "indefinite",
            }),
          live: () => live,
          wait,
        }),
        {
          done: (result) => {
            if (!live || result !== "actionPerformed") return;
            settle(wait(TOUCH_LAG_MS), {
              done: () => {
                // Meant for the screen coming in: Compose has taken the
                // snackbar away, so it is offered again. Held back once: a
                // press without a touch (TalkBack) goes through next.
                if (strayTouch.current) {
                  strayTouch.current = false;
                  if (live) offer();
                  return;
                }
                current.action?.onPress();
                finish(current.id);
              },
            });
          },
          failed: () => {
            if (live) finish(current.id);
          },
        },
      );
    offer();
    return () => {
      live = false;
    };
  }, [current, finish, opacity]);

  useEffect(() => {
    if (!current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let live = true;
    const hasAction = current.action !== undefined;
    // The recommended time comes back asynchronously; the timeout is pure.
    void recommended(hasAction ? UNDO_MS : SHORT_MS).then((ms) => {
      if (!live) return;
      const wait = snackbarTimeout({
        hasAction,
        screenReader,
        recommended: () => ms,
      });
      if (wait !== null) timer = setTimeout(() => fadeOut(current.id), wait);
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [current, screenReader, fadeOut]);

  // Under TalkBack, the screen changing takes the snackbar away.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (
      current &&
      dismissOnScreenChange({
        screenReader,
        shownForMs: Date.now() - shownAt.current,
      })
    )
      finish(current.id);
  }, [pathname, current, screenReader, finish]);

  const show = useCallback(
    (request: SnackbarRequest) => {
      if (!shown.current) {
        dispatch({ type: "show", request });
        return;
      }
      next.current = request;
      fadeOut(shown.current.id);
    },
    [fadeOut],
  );
  const dismiss = useCallback(() => {
    next.current = null;
    if (shown.current) fadeOut(shown.current.id);
    // Asked for, not drawn yet.
    else dispatch({ type: "dismiss" });
  }, [fadeOut]);
  const height = snackbarHeight({
    shown: current !== null,
    measured,
    margin: MARGIN,
  });
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  // The route changes before the screen does: the snackbar keeps its place,
  // and takes no tap, until the new screen is there (G-34).
  const inTabs = segments[0] === "(tabs)";
  const name = inTabs ? "(tabs)" : segments.join("/");
  const ended = useSyncExternalStore(
    screenTransitions.subscribe,
    screenTransitions.get,
  );
  const [placed, setPlaced] = useState<SnackbarPlace | null>(null);
  const place = snackbarPlace(placed, {
    key: inTabs ? name : `${name} ${pathname}`,
    name,
    inTabs,
    target: snackbarBottom({
      inTabs,
      insetBottom: insets.bottom,
      chrome: chromeHeight(bottomChromeOf(chrome, focused)),
      panel: panel?.height,
    }),
    panel,
    ended,
  });
  if (place !== placed) setPlaced(place);
  const { bottom, moving: comingIn } = place;
  useEffect(() => {
    if (!comingIn) return;
    const timer = setTimeout(
      () => screenTransitions.ended(name),
      TRANSITION_CAP_MS,
    );
    return () => clearTimeout(timer);
  }, [comingIn, name]);
  const rides = panel?.rides ?? false;
  const behind = panel?.behind ?? 0;
  const moving = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      {
        translateY: -snackbarLift({
          bottom,
          // The controller counts the keyboard's height down from 0.
          keyboard: -keyboard.height.value,
          progress: keyboard.progress.value,
          rides,
          behind,
        }),
      },
    ],
  }));

  return (
    <SnackbarContext value={api}>
      <SnackbarHeight value={height}>{children}</SnackbarHeight>
      {Platform.OS === "android" ? (
        <Animated.View
          // Coming in: the layer takes the tap itself, _Annuler_ gets none.
          // A busy phone applies that a little late, hence `strayTouch`.
          pointerEvents={comingIn ? "box-only" : "box-none"}
          onTouchStart={() => {
            strayTouch.current = comingIn;
          }}
          style={[styles.layer, { bottom: bottom + MARGIN }, moving]}
          testID="snackbar-layer"
        >
          <PocketHost
            key={state.hostKey}
            matchContents={{ vertical: true }}
            style={styles.host}
            onLayoutContent={(e) => setMeasured(e.nativeEvent.height)}
          >
            <ComposeSnackbarHost ref={hostRef}>
              <Snackbar
                containerColor={theme.colors.inverseSurface}
                contentColor={theme.colors.inverseOnSurface}
                actionContentColor={theme.colors.inversePrimary}
              />
            </ComposeSnackbarHost>
          </PocketHost>
        </Animated.View>
      ) : (
        <View />
      )}
    </SnackbarContext>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    left: space[4],
    right: space[4],
  },
  host: { width: "100%" },
});
