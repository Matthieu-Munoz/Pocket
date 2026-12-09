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
// titleLarge title.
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
  type ScrollViewInstance,
  type ScrollViewProps,
  StyleSheet,
  View,
} from "react-native";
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
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { useTheme } from "../theme";
import { IconButton } from "./IconButton";
import { PocketHost } from "./PocketHost";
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
};

const ScreenScrollContext = createContext<ScreenScroll | null>(null);

/** The screen's scroll offset (headers collapse on it). */
export function useScreenScrollY(): SharedValue<number> | null {
  return useContext(ScreenScrollContext)?.scrollY ?? null;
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
    () => ({ scrollY, bottomPadding: tab ? padding : null, scroller }),
    [scrollY, tab, padding],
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
          ) : title !== undefined || onBack || actions ? (
            <PocketHost matchContents={{ vertical: true }} style={styles.bar}>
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
 * (`contentBottomPadding`) and answers the dock's reselect.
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
  const setRef = useCallback(
    (node: ScrollViewInstance | null) => {
      if (scroller) scroller.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [scroller, ref],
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
  if (stickyHeaderIndices) {
    // Sticky rows must be the scroll view's direct children: no wrapper.
    return (
      <Animated.ScrollView
        {...rest}
        {...indicator}
        ref={setRef}
        contentContainerStyle={[contentContainerStyle, padding]}
        stickyHeaderIndices={stickyHeaderIndices}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {children}
      </Animated.ScrollView>
    );
  }
  return (
    <Animated.ScrollView
      {...rest}
      {...indicator}
      ref={setRef}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <View style={[contentContainerStyle, padding]}>{children}</View>
    </Animated.ScrollView>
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
  content: { flex: 1 },
});
