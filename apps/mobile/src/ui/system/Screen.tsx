// A tab or detail screen: `surface` page, edge to edge, its top bar padded
// below the status bar. The container turns surfaceContainer as soon as
// content scrolls under it (effects.default).
//
// Tabs (bars spec § Header, B4): `header` is Pocket's own header (`ui/bars`:
// Accueil's month heading, Activité's and Plan's title row and month strip,
// Comptes' title), and `tab` ties the screen to the bottom chrome: its
// scroll content ends with the dock's padding, and tapping its tab again
// scrolls it to the top (then `onReselectAtTop`, Accueil's way back to the
// current month). Detail screens keep the Compose small TopAppBar with a
// titleLarge title; from 130 % font scale (10-accessibility § Text size and
// zoom) its one-line title would be cut, so the bar is an RN row of the same
// parts whose title wraps.
import { RNHostView, Text, TopAppBar } from "@expo/ui/jetpack-compose";
import { size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  createContext,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Text as RNText,
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
  useKeyboardHandler,
} from "react-native-keyboard-controller";
import Animated, {
  interpolateColor,
  ReduceMotion,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useContentPadding, useReselect } from "../bars/chrome";
import { reselectAction, type TabName } from "../bars/dock-geometry";
import { fontScaleKey, stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { IconButton } from "./IconButton";
import {
  fieldClearance,
  fieldRoom,
  keepRevealed,
  keyboardExtraSpace,
  revealField,
  supportingRoom,
} from "./keyboard";
import { PocketHost } from "./PocketHost";
import { ScrollPress } from "./Pressable";
import {
  BAR_SPRING,
  barColors,
  barState,
  scrollIndicatorShown,
} from "./top-app-bar";

/** 09-content § Controls: the back and close icon buttons. */
const BACK = "Retour";
const CLOSE = "Fermer";

/** Colour and opacity, not movement: they play under reduced motion too. */
const BAR_ANIM = { ...springFor(BAR_SPRING), reduceMotion: ReduceMotion.Never };

export type ScreenProps = {
  /** The small top app bar's title (detail screens); no bar when omitted. */
  title?: string;
  /** A pushed screen: `arrow_back` (_Retour_) as the bar's navigation icon. */
  onBack?: () => void;
  /**
   * The navigation icon `onBack` shows: `back` (`arrow_back`, _Retour_) or
   * `close` (`close`, _Fermer_) for full-screen forms and setup.
   */
  navIcon?: "back" | "close";
  /** The bar's actions (icon buttons), in their order. */
  actions?: ReactNode;
  /**
   * A bar title that is a control, not text (a line's month switcher).
   * Replaces `title` in the bar.
   */
  titleContent?: ReactNode;
  /** A tab's own header (`ui/bars`), in place of the bar. */
  header?: ReactNode;
  /** The tab this screen is: the dock's padding and reselect. */
  tab?: TabName;
  /** Accueil away from the current month: a reselect at the top goes back. */
  onReselectAtTop?: () => void;
  children?: ReactNode;
};

type ScreenScroll = {
  scrollY: SharedValue<number>;
  /** The tab's content bottom padding, or null off the tabs. */
  bottomPadding: number | null;
  /** The main scroll view, for the dock's reselect. */
  scroller: { current: ScrollViewInstance | null };
  /** The pinned bar's height (`BottomBar`), 0 when the screen has none. */
  bar: number;
  setBar: (height: number) => void;
};

const ScreenScrollContext = createContext<ScreenScroll | null>(null);

/** The screen's scroll offset (headers collapse on it). */
export function useScreenScrollY(): SharedValue<number> | null {
  return useContext(ScreenScrollContext)?.scrollY ?? null;
}

/**
 * A sheet and the keyboard (patterns § Keyboard and IME). Compose lifts a
 * modal bottom sheet onto the keyboard but never shrinks it, so a tall
 * sheet rose to the status bar and left its button under the keyboard. The
 * sheet sizes its scroll area from the keyboard's height (the height it is
 * going to, set as it starts moving, so the sheet moves once), and unless
 * told not to reveal, the focused field scrolls into view once it is up, and
 * stays there while the sheet settles (`keepRevealed`). Pass `ref`, `onLayout`,
 * `onScroll` and `onScrollBeginDrag` to the sheet's scroll view.
 */
export function useSheetKeyboard({ reveal = true }: { reveal?: boolean } = {}) {
  const [keyboard, setKeyboard] = useState(0);
  const { fontScale } = useWindowDimensions();
  const ref = useRef<ScrollViewInstance | null>(null);
  // Known before the next render, which a busy phone can make late.
  const up = useRef(false);
  const settling = useRef<ReturnType<typeof keepRevealed> | null>(null);
  const stop = useCallback(() => {
    settling.current?.cancel();
    settling.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const move = useCallback(
    (height: number) => {
      up.current = height > 0;
      if (height === 0) stop();
      setKeyboard(height);
    },
    [stop],
  );
  const show = useCallback(() => {
    stop();
    settling.current = keepRevealed(() =>
      revealField({
        view: ref.current,
        field: TextInput.State.currentlyFocusedInput() ?? null,
        ...fieldRoom(fontScale),
      }),
    );
  }, [stop, fontScale]);
  useKeyboardHandler(
    {
      onStart: (e) => {
        "worklet";
        scheduleOnRN(move, e.height);
      },
      onEnd: (e) => {
        "worklet";
        if (reveal && e.height > 0) scheduleOnRN(show);
      },
    },
    [reveal, move, show],
  );
  // The area takes its new height a render later, late on a busy phone: the
  // field is shown again from there, not only from the keyboard's end.
  const onLayout = useCallback(() => {
    if (reveal && up.current) show();
  }, [reveal, show]);
  const onScroll = useCallback(() => settling.current?.moved(), []);
  return { keyboard, up, ref, onLayout, onScroll, onScrollBeginDrag: stop };
}

/**
 * Where `BottomBar` reports its height, so the screen's scroll view keeps
 * the focused field above it; null outside a `Screen`.
 */
export function useBottomBarReport(): ((height: number) => void) | null {
  return useContext(ScreenScrollContext)?.setBar ?? null;
}

export function Screen({
  title,
  onBack,
  navIcon = "back",
  actions,
  titleContent,
  header,
  tab,
  onReselectAtTop,
  children,
}: ScreenProps) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const scroller = useRef<ScrollViewInstance | null>(null);
  const padding = useContentPadding(tab ?? "accounts");
  const [bar, setBar] = useState(0);
  const { fontScale } = useWindowDimensions();
  const wraps = stacksAt(fontScale);

  useReselect(tab ?? null, () => {
    if (!tab) return;
    const action = reselectAction({
      tab,
      // `.get()`, not `.value`: the React Compiler made `scrollY.value` a
      // memo dependency, read on every render (Reanimated's strict warning).
      atTop: scrollY.get() <= 0,
      away: onReselectAtTop !== undefined,
    });
    if (action === "scrollTop")
      scroller.current?.scrollTo({ y: 0, animated: true });
    else if (action === "backToNow") onReselectAtTop?.();
  });

  useAnimatedReaction(
    () => barState(scrollY.value).scrolled,
    (now, before) => {
      if (before === null || now !== before)
        scrolled.value = withSpring(now ? 1 : 0, BAR_ANIM);
    },
  );

  // Plain strings in the closure: a new object each render would re-run the
  // style during render, which reads `scrolled`.
  const { rest, scrolled: under } = barColors(theme);
  const barStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(scrolled.value, [0, 1], [rest, under]),
  }));

  const scroll = useMemo<ScreenScroll>(
    () => ({
      scrollY,
      bottomPadding: tab ? padding : null,
      scroller,
      bar,
      setBar,
    }),
    [scrollY, tab, padding, bar],
  );

  const titleStyle = textStyle("titleLarge");
  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <ScreenScrollContext.Provider value={scroll}>
        <Animated.View style={[{ paddingTop: insets.top }, barStyle]}>
          {header ? (
            header
          ) : titleContent ? (
            // A control as the title (a line's month switcher): an RN row
            // the height of a small top app bar. Compose's title slot can't
            // size an RN row of buttons from its content.
            <View style={styles.customBar}>
              {onBack ? (
                <IconButton
                  icon={navIcon === "close" ? "close" : "arrow_back"}
                  label={navIcon === "close" ? CLOSE : BACK}
                  onPress={onBack}
                  color={colors.onSurface}
                />
              ) : null}
              <View style={styles.customTitle}>{titleContent}</View>
              {actions ? <View style={styles.actions}>{actions}</View> : null}
            </View>
          ) : wraps && (title !== undefined || onBack || actions) ? (
            // From 130 %: Compose's title is one line with an ellipsis, so
            // the bar is an RN row the height of a small top app bar whose
            // title wraps, every word kept.
            <View style={styles.customBar}>
              {onBack ? (
                <IconButton
                  icon={navIcon === "close" ? "close" : "arrow_back"}
                  label={navIcon === "close" ? CLOSE : BACK}
                  onPress={onBack}
                  color={colors.onSurface}
                />
              ) : null}
              <RNText
                accessibilityRole="header"
                style={[
                  titleStyle,
                  styles.wrappedTitle,
                  onBack ? null : styles.titleInset,
                  { color: colors.onSurface },
                ]}
              >
                {title ?? ""}
              </RNText>
              {actions ? <View style={styles.actions}>{actions}</View> : null}
            </View>
          ) : title !== undefined || onBack || actions ? (
            <PocketHost
              // Mounted again at a new font size: Compose's title follows it.
              key={fontScaleKey(fontScale)}
              matchContents={{ vertical: true }}
              style={styles.bar}
            >
              <TopAppBar
                windowInsets={{ start: 0, top: 0, end: 0, bottom: 0 }}
                colors={{
                  containerColor: "transparent",
                  titleContentColor: colors.onSurface,
                }}
              >
                {onBack ? (
                  <TopAppBar.NavigationIcon>
                    <RNHostView matchContents>
                      <View>
                        <IconButton
                          icon={navIcon === "close" ? "close" : "arrow_back"}
                          label={navIcon === "close" ? CLOSE : BACK}
                          onPress={onBack}
                          color={colors.onSurface}
                        />
                      </View>
                    </RNHostView>
                  </TopAppBar.NavigationIcon>
                ) : null}
                {actions ? (
                  <TopAppBar.Actions>
                    <RNHostView matchContents>
                      <View style={styles.actions}>{actions}</View>
                    </RNHostView>
                  </TopAppBar.Actions>
                ) : null}
                <TopAppBar.Title>
                  <Text
                    maxLines={1}
                    overflow="ellipsis"
                    style={{
                      fontFamily: titleStyle.fontFamily,
                      fontSize: titleStyle.fontSize,
                      lineHeight: titleStyle.lineHeight,
                      letterSpacing: titleStyle.letterSpacing,
                    }}
                  >
                    {title ?? ""}
                  </Text>
                </TopAppBar.Title>
              </TopAppBar>
            </PocketHost>
          ) : null}
        </Animated.View>
        <View style={styles.content}>{children}</View>
      </ScreenScrollContext.Provider>
    </View>
  );
}

export type ScreenScrollViewProps = Omit<
  ScrollViewProps,
  "onScroll" | "scrollEventThrottle"
> & {
  /** The scroll view itself (to scroll to a field, FieldAnchor.tsx). */
  ref?: Ref<ScrollViewInstance>;
};

/**
 * The screen's main scroll view: it drives the top bar (colour, and the
 * tabs' headers), and on a tab it ends with the dock's padding
 * (`contentBottomPadding`) and answers the dock's reselect. It is keyboard
 * aware (patterns § Keyboard and IME): a focused field scrolls to end
 * `space.4` above the keyboard, or above the screen's `BottomBar` riding on
 * it, and while the keyboard is up the content scrolls past it, so the last
 * rows (Activity's search results) can be reached. Callers pass nothing.
 */
export function ScreenScrollView({
  children,
  contentContainerStyle,
  stickyHeaderIndices,
  onScrollY,
  ref,
  ...rest
}: ScreenScrollViewProps & {
  /** Called on the JS thread with the scroll offset. */
  onScrollY?: (y: number, contentHeight: number, viewport: number) => void;
}) {
  const screen = useContext(ScreenScrollContext);
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const focused = useIsFocused();
  const [dragged, setDragged] = useState(false);
  useEffect(() => {
    if (!focused) setDragged(false);
  }, [focused]);
  const indicator = {
    showsVerticalScrollIndicator:
      rest.showsVerticalScrollIndicator ??
      scrollIndicatorShown({ focused, dragged }),
    onScrollBeginDrag: (
      e: Parameters<NonNullable<ScrollViewProps["onScrollBeginDrag"]>>[0],
    ) => {
      setDragged(true);
      rest.onScrollBeginDrag?.(e);
    },
  };
  const fallback = useSharedValue(0);
  const scrollY = screen?.scrollY ?? fallback;
  const scroller = screen?.scroller;
  // The view last attached: a new one (a list replacing its loading state)
  // starts at the top, so the screen's offset starts over with it.
  const attached = useRef<ScrollViewInstance | null>(null);
  // The offset is the Screen's: when this scroll view unmounts (the loading
  // state's, replaced by the list's own instance), the next one starts at 0.
  useEffect(
    () => () => {
      scrollY.value = 0;
    },
    [scrollY],
  );
  const setRef = useCallback(
    (node: ScrollViewInstance | null) => {
      if (node && node !== attached.current) {
        if (attached.current) scrollY.value = 0;
        attached.current = node;
      }
      if (scroller) scroller.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [scroller, ref, scrollY],
  );
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
    if (onScrollY)
      scheduleOnRN(
        onScrollY,
        event.contentOffset.y,
        event.contentSize.height,
        event.layoutMeasurement.height,
      );
  });
  const padding =
    screen?.bottomPadding != null
      ? { paddingBottom: screen.bottomPadding }
      : null;
  const clearance = { bar: screen?.bar ?? 0, bottom: insets.bottom };
  const scroll = {
    ...rest,
    ...indicator,
    ref: setRef as Ref<KeyboardAwareScrollViewRef>,
    bottomOffset: fieldClearance({
      ...clearance,
      below: supportingRoom(fontScale),
    }),
    extraKeyboardSpace: keyboardExtraSpace(clearance),
    // Reanimated's worklet handler: its ScrollView (the one the keyboard
    // aware view renders) takes it as onScroll.
    onScroll: onScroll as unknown as ScrollViewProps["onScroll"],
    scrollEventThrottle: 16,
  };
  if (stickyHeaderIndices) {
    // Sticky rows must be the scroll view's direct children: no wrapper.
    return (
      <ScrollPress>
        <KeyboardAwareScrollView
          {...scroll}
          contentContainerStyle={[contentContainerStyle, padding]}
          stickyHeaderIndices={stickyHeaderIndices}
        >
          {children}
        </KeyboardAwareScrollView>
      </ScrollPress>
    );
  }
  return (
    // The content view grows to the viewport at least (the scroll view's
    // own container holds it and the keyboard's spacer), so the caller's
    // `flexGrow` or `justifyContent` works as on a plain ScrollView.
    <ScrollPress>
      <KeyboardAwareScrollView {...scroll} contentContainerStyle={styles.grow}>
        <View style={[styles.grow, contentContainerStyle, padding]}>
          {children}
        </View>
      </KeyboardAwareScrollView>
    </ScrollPress>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { width: "100%" },
  actions: { flexDirection: "row", alignItems: "center" },
  customBar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.topAppBarSmall,
    paddingHorizontal: space[1],
  },
  customTitle: { flex: 1, flexDirection: "row", alignItems: "center" },
  // The wrapping title: space.2 above and below its lines.
  wrappedTitle: { flex: 1, paddingVertical: space[2] },
  // No navigation icon: the bar's 4dp plus this make Compose's 16dp inset.
  titleInset: { paddingStart: space[3] },
  content: { flex: 1 },
  grow: { flexGrow: 1 },
});
