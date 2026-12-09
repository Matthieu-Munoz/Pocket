// A tab or detail screen: `surface` page, edge to edge, with its top app bar
// (system-components § Top app bars) padded below the status bar. Native
// tabs already pad the bottom inset on Android.
//
// Detail screens get the small bar with a titleLarge title. Top-level tabs
// (Activité, Plan, Comptes) get the medium flexible bar in the interim form
// Decision 1 allows: the page title in headlineMedium, with the highlighter
// swipe on its first word (rebrand spec § Surligneur), is the first row of the
// screen's `ScreenScrollView`, and the small bar's own title fades in once that
// row has scrolled under it. Either way the container turns surfaceContainer
// as soon as content scrolls under it (effects.default).
import { RNHostView, Text, TopAppBar } from "@expo/ui/jetpack-compose";
import { size, space } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import {
  type LayoutChangeEvent,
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
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { TitleSwipe } from "../pocket/TitleSwipe";
import { useTheme } from "../theme";
import { IconButton } from "./IconButton";
import { PocketHost } from "./PocketHost";
import {
  BAR_SPRING,
  barColors,
  barState,
  LARGE_TITLE_ROW,
} from "./top-app-bar";

/** 09-content § Controls: the back and close icon buttons. */
const BACK = "Retour";
const CLOSE = "Fermer";

/** Colour and opacity, not movement: they play under reduced motion too. */
const BAR_ANIM = { ...springFor(BAR_SPRING), reduceMotion: ReduceMotion.Never };

export type ScreenProps = {
  /** The top app bar title; no bar when omitted. */
  title?: string;
  /**
   * A tab's own screen: the medium flexible bar, with a headlineMedium title
   * and the highlighter swipe.
   */
  topLevel?: boolean;
  /** A pushed screen: `arrow_back` (_Retour_) as the bar's navigation icon. */
  onBack?: () => void;
  /**
   * The navigation icon `onBack` shows: `back` (`arrow_back`, _Retour_) or
   * `close` (`close`, _Fermer_) for full-screen forms and setup.
   */
  navIcon?: "back" | "close";
  /** The bar's actions (icon buttons, a status icon), in their order. */
  actions?: ReactNode;
  /**
   * A bar title that is a control, not text (Home's month switcher,
   * patterns § Month navigation). Replaces `title` in the bar.
   */
  titleContent?: ReactNode;
  children?: ReactNode;
};

type ScreenScroll = {
  scrollY: SharedValue<number>;
  titleHeight: SharedValue<number>;
  /** The large title row to put first in the scroll view, if any. */
  largeTitle: ReactNode;
  register: () => () => void;
};

const ScreenScrollContext = createContext<ScreenScroll | null>(null);

export function Screen({
  title,
  topLevel = false,
  onBack,
  navIcon = "back",
  actions,
  titleContent,
  children,
}: ScreenProps) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const titleHeight = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const titleShown = useSharedValue(topLevel ? 0 : 1);
  const [scrollers, setScrollers] = useState(0);
  const register = useCallback(() => {
    setScrollers((n) => n + 1);
    return () => setScrollers((n) => n - 1);
  }, []);
  const expanded = Boolean(title) && topLevel;

  useAnimatedReaction(
    () => barState(scrollY.value, titleHeight.value),
    (now, before) => {
      if (before === null || now.scrolled !== before.scrolled) {
        scrolled.value = withSpring(now.scrolled ? 1 : 0, BAR_ANIM);
      }
      if (expanded && (before === null || now.showTitle !== before.showTitle)) {
        titleShown.value = withSpring(now.showTitle ? 1 : 0, BAR_ANIM);
      }
    },
  );

  const bar = barColors(theme);
  const barStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      scrolled.value,
      [0, 1],
      [bar.rest, bar.scrolled],
    ),
  }));
  const barTitleStyle = useAnimatedStyle(() => ({
    opacity: titleShown.value,
  }));

  const onTitleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      titleHeight.value = event.nativeEvent.layout.height;
    },
    [titleHeight],
  );
  const largeTitle = useMemo(
    () =>
      expanded && title ? (
        <View style={styles.largeTitle} onLayout={onTitleLayout}>
          <TitleSwipe
            title={title}
            textStyle={textStyle("headlineMedium")}
            color={colors.onSurface}
            header
          />
        </View>
      ) : null,
    [expanded, title, colors.onSurface, onTitleLayout],
  );
  const scroll = useMemo<ScreenScroll>(
    () => ({ scrollY, titleHeight, largeTitle, register }),
    [scrollY, titleHeight, largeTitle, register],
  );

  const titleStyle = textStyle("titleLarge");
  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <Animated.View style={[{ paddingTop: insets.top }, barStyle]}>
        {titleContent ? (
          // A control as the title (Home's month switcher): an RN row the
          // height of a small top app bar. Compose's title slot can't size an
          // RN row of buttons from its content.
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
                {expanded && title ? (
                  <RNHostView matchContents>
                    {/* The large title is the screen's heading for TalkBack. */}
                    <Animated.View
                      style={[styles.titleHost, barTitleStyle]}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    >
                      <TitleSwipe
                        title={title}
                        textStyle={titleStyle}
                        color={colors.onSurface}
                        drawIn={false}
                      />
                    </Animated.View>
                  </RNHostView>
                ) : (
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
                )}
              </TopAppBar.Title>
            </TopAppBar>
          </PocketHost>
        ) : null}
      </Animated.View>
      <ScreenScrollContext.Provider value={scroll}>
        {/* No scroll view (an empty tab, a skeleton): the large title rests
            under the bar, as the expanded bar would. */}
        {scrollers === 0 ? largeTitle : null}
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
 * The screen's main scroll view: it drives the top app bar (colour, and on
 * top-level tabs the collapsing title), and on top-level tabs its first row
 * is the headlineMedium page title.
 */
export function ScreenScrollView({
  children,
  contentContainerStyle,
  stickyHeaderIndices,
  onScrollY,
  ...rest
}: ScreenScrollViewProps & {
  /** Called on the JS thread with the scroll offset (e.g. to collapse a button). */
  onScrollY?: (y: number, contentHeight: number, viewport: number) => void;
}) {
  const screen = useContext(ScreenScrollContext);
  const fallback = useSharedValue(0);
  const scrollY = screen?.scrollY ?? fallback;
  const register = screen?.register;
  useLayoutEffect(() => register?.(), [register]);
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
  const largeTitle = screen?.largeTitle ?? null;
  if (stickyHeaderIndices) {
    // Sticky rows must be the scroll view's direct children: no wrapper, and
    // the indices move past the large title row.
    const shift = largeTitle ? 1 : 0;
    return (
      <Animated.ScrollView
        {...rest}
        contentContainerStyle={contentContainerStyle}
        stickyHeaderIndices={stickyHeaderIndices.map((i) => i + shift)}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {largeTitle}
        {children}
      </Animated.ScrollView>
    );
  }
  return (
    <Animated.ScrollView {...rest} onScroll={onScroll} scrollEventThrottle={16}>
      {largeTitle}
      {/* The page's own padding and gaps leave the large title on its keyline. */}
      <View style={contentContainerStyle}>{children}</View>
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { width: "100%" },
  actions: { flexDirection: "row", alignItems: "center" },
  titleHost: { alignSelf: "flex-start", paddingHorizontal: space[1] },
  customBar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.topAppBarSmall,
    paddingHorizontal: space[1],
  },
  customTitle: { flex: 1, flexDirection: "row", alignItems: "center" },
  largeTitle: {
    minHeight: LARGE_TITLE_ROW.minHeight,
    justifyContent: "flex-end",
    paddingHorizontal: LARGE_TITLE_ROW.paddingHorizontal,
    paddingBottom: LARGE_TITLE_ROW.paddingBottom,
  },
  content: { flex: 1 },
});
