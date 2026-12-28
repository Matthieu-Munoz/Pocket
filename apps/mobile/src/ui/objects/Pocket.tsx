// The pocket (pocket-objects § Pocket with pages): the screen's one container
// for money. One to three pages of any content, side by side in a paged
// `ScrollView` inside the pocket's clip, so a sideways drag turns the page and
// a vertical one scrolls the screen. Every page is laid out, so the tallest
// sets the height once: a page turned never moves what is under the pocket
// (`home.pocket.turn-the-page`). The blue itself isn't pressable. The page
// isn't remembered: the pocket opens on its first one.
import { OBJECTS_COPY, pageLabel, pocketPath } from "@pocket/shared";
import { corner, lock, motion, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { amountTextStyle, textStyle } from "../fonts";
import { fadeFor, springFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import type { ViewInstance } from "../splash/target";
import { Handover } from "../system/Handover";
import { ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useScreenReader } from "../system/useScreenReader";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { DASHES } from "./Dashes";
import { type PocketMonth, PocketMonthContext, usePocketInk } from "./tone";

export type PocketPage = {
  key: string;
  /** The dot says it: _Comptes, page 2 sur 2_. */
  name: string;
  content: ReactNode;
};

export type PocketProps = {
  /** One to three pages of any content; the first opens. */
  pages: readonly PocketPage[];
  /** The month shown: what the pocket is drawn on. */
  month?: PocketMonth;
  /** Skeleton blocks in place of the pages. */
  loading?: boolean;
  /** What waits in the mouth, behind the pocket (`SlipStack`). */
  slips?: ReactNode;
  /** With one page, a line in the dots' place. */
  foot?: string | null;
  /** The real amount at the start of the conclusion, if it has one. */
  footAmount?: string;
  /** `footAmount` in words, for TalkBack (`total.spoken`). */
  footSpoken?: string;
  /** The blue itself, for the splash to fly into (`useSplashTarget`). */
  bodyRef?: Ref<ViewInstance>;
  testID?: string;
};

const DOT = springFor(motion.standard.spatialFast);
const DOT_FADE = fadeFor(motion.expressive.effectsDefault);
const OUTLINE = size.fieldBorder;
/** A screen change is over by then. */
const OUT_OF_SIGHT = lock.size.outOfSight;

/** The page a scroll of `x` rests on, with `count` pages `width` wide. */
export function pageAt(x: number, width: number, count: number): number {
  if (width <= 0) return 0;
  return Math.min(Math.max(Math.round(x / width), 0), count - 1);
}

export function Pocket({
  pages,
  month = "current",
  loading = false,
  slips,
  foot,
  footAmount,
  footSpoken,
  bodyRef,
  testID,
}: PocketProps) {
  return (
    <View testID={testID}>
      {slips}
      <PocketMonthContext value={month}>
        <PocketBody month={month} bodyRef={bodyRef}>
          <Handover waiting={loading} skeleton={<PocketSkeleton />}>
            {pages.length > 1 && !loading ? (
              <Pages pages={pages} />
            ) : (
              <>
                {loading ? null : (
                  // The figure's stroke starts outside the pocket.
                  <View style={styles.page}>{pages[0]?.content}</View>
                )}
                {/* Hidden dots keep their room, loading too (D16.2). */}
                {foot && !loading ? (
                  <Foot text={foot} amount={footAmount} spoken={footSpoken} />
                ) : (
                  <View testID="pocket-no-dots" style={styles.noDots} />
                )}
              </>
            )}
          </Handover>
        </PocketBody>
      </PocketMonthContext>
    </View>
  );
}

/** The shape: top corners 18, a 42 deep arc, 40 under the last row. */
function PocketBody({
  month,
  bodyRef,
  children,
}: {
  month: PocketMonth;
  bodyRef?: Ref<ViewInstance>;
  children: ReactNode;
}) {
  const { colors, pocket } = useTheme();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== box.width || height !== box.height) setBox({ width, height });
  };
  const outlined = month === "future";
  const inset = outlined ? OUTLINE : 0;
  return (
    <View
      ref={bodyRef}
      collapsable={false}
      onLayout={onLayout}
      style={styles.body}
    >
      {box.width > 0 && box.height > 0 ? (
        <Svg
          width={box.width}
          height={box.height}
          viewBox={`${-inset / 2} ${-inset / 2} ${box.width} ${box.height}`}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path
            d={pocketPath({
              width: box.width - inset,
              height: box.height - inset,
              topRadius: corner.pocket,
              depth: size.pocketArc,
            })}
            fill={
              // The page's own: a slip goes behind it.
              outlined
                ? colors.surface
                : month === "past"
                  ? pocket.past
                  : pocket.brand
            }
            stroke={outlined ? pocket.pencilLine : undefined}
            strokeWidth={inset}
            strokeDasharray={outlined ? DASHES : undefined}
          />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

function Pages({ pages }: { pages: readonly PocketPage[] }) {
  const reduced = useReducedMotion();
  const reader = useScreenReader();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - 2 * space[4]);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(0);
  const current = Math.min(at, pages.length - 1);
  // A dot was pressed: the pages it passes on the way aren't chosen.
  const goal = useRef<number | null>(null);
  const turn = (to: number) => {
    if (to === current || !pages[to]) return;
    setAt(to);
    AccessibilityInfo.announceForAccessibility(
      pageLabel(pages[to].name, to + 1, pages.length),
    );
  };
  const go = (to: number) => {
    if (to === current) return;
    goal.current = reader ? null : to;
    turn(to);
    scroller.current?.scrollTo({ x: to * width, animated: !reduced });
  };
  // Left for another screen: the first page again, once out of sight.
  const shown = useIsFocused();
  useEffect(() => {
    if (shown) return;
    const timer = setTimeout(() => {
      goal.current = null;
      setAt(0);
      scroller.current?.scrollTo({ x: 0, animated: false });
    }, OUT_OF_SIGHT);
    return () => clearTimeout(timer);
  }, [shown]);
  // The width changed (a fold, a rotation): the same page, at its new place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on a new width only
  useEffect(() => {
    scroller.current?.scrollTo({ x: current * width, animated: false });
  }, [width, reader]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { x } = e.nativeEvent.contentOffset;
    if (goal.current !== null) {
      if (Math.abs(x - goal.current * width) < 2) goal.current = null;
      return;
    }
    turn(pageAt(x, width, pages.length));
  };
  const drawn = pages.map((page, i) => (
    <View
      key={page.key}
      style={{ width }}
      importantForAccessibility={i === current ? "auto" : "no-hide-descendants"}
    >
      {page.content}
    </View>
  ));
  return (
    <>
      {reader ? (
        // TalkBack scrolls whatever can scroll once it has read to its end:
        // it turned the page and went on after it, past the accounts. Nothing
        // scrolls here for it, and the dots turn the page.
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={styles.still}
        >
          <View
            style={[
              styles.row,
              { transform: [{ translateX: -current * width }] },
            ]}
          >
            {drawn}
          </View>
        </View>
      ) : (
        <ScrollPress>
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            overScrollMode="never"
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            onScrollBeginDrag={() => {
              goal.current = null;
            }}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            {drawn}
          </ScrollView>
        </ScrollPress>
      )}
      <View accessibilityLabel={OBJECTS_COPY.pages} style={styles.dots}>
        {pages.map((page, i) => (
          <Dot
            key={page.key}
            label={pageLabel(page.name, i + 1, pages.length)}
            current={i === current}
            reduced={reduced}
            onPress={() => go(i)}
          />
        ))}
      </View>
    </>
  );
}

function Dot({
  label,
  current,
  reduced,
  onPress,
}: {
  label: string;
  current: boolean;
  reduced: boolean;
  onPress: () => void;
}) {
  const ink = usePocketInk();
  const to = current ? size.pagerDotCurrent : size.pagerDot;
  const width = useSharedValue<number>(to);
  useEffect(() => {
    width.value = reduced ? to : withSpring(to, DOT);
  }, [to, reduced, width]);
  const strength = current ? 1 : 0.5;
  const opacity = useSharedValue(strength);
  useEffect(() => {
    opacity.value = withSpring(strength, DOT_FADE);
  }, [strength, opacity]);
  const mark = useAnimatedStyle(() => ({
    width: width.value,
    opacity: opacity.value,
  }));
  return (
    <RingPressable
      ring={{ radius: corner.medium, color: ink.content, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      style={styles.dotTarget}
    >
      <Animated.View
        style={[styles.dot, { backgroundColor: ink.content }, mark]}
      />
    </RingPressable>
  );
}

function Foot({
  text,
  amount,
  spoken,
}: {
  text: string;
  amount?: string;
  spoken?: string;
}) {
  const ink = usePocketInk();
  const figure = amount && text.startsWith(amount) ? amount : "";
  const rest = text.slice(figure.length);
  const money = amountTextStyle("small", "real", true);
  return (
    <View style={[styles.dots, styles.foot]}>
      <Text
        accessibilityLabel={figure && spoken ? `${spoken}${rest}` : undefined}
        style={[
          textStyle("bodyMedium"),
          { color: ink.pencil, textAlign: "center" },
        ]}
      >
        {figure ? (
          <Text style={[money, { color: ink.content }]}>
            {widenSeparators(figure, money)}
          </Text>
        ) : null}
        {rest}
      </Text>
    </View>
  );
}

/** The figure and the pace still to come: blocks in `pocket.onBrand`, 12 %. */
export function PocketSkeleton() {
  const { pocket } = useTheme();
  const block = { backgroundColor: withOpacity(pocket.onBrand, 0.12) };
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={styles.skeleton}
    >
      <View
        style={[
          styles.block,
          block,
          { width: lock.size.skeletonShort, height: space[4] },
        ]}
      />
      <View
        style={[
          styles.block,
          block,
          { width: lock.size.skeletonLong, height: space[16] },
        ]}
      />
      <View style={styles.blocks}>
        <View
          style={[
            styles.block,
            block,
            { width: lock.size.skeletonTiny, height: space[10] },
          ]}
        />
        <View
          style={[
            styles.block,
            block,
            { width: lock.size.skeletonShort, height: space[10] },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  still: { overflow: "hidden" },
  row: { flexDirection: "row" },
  body: { paddingBottom: space[10] },
  page: { overflow: "hidden" },
  // 44 high, 38 of them over the room under the last row.
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    minHeight: lock.size.objectRow,
    marginBottom: lock.size.pocketBelowOverlap,
  },
  // What the dots take under the last row: one page or two, the same height.
  noDots: { height: space["1half"] },
  // The total takes 8 more under it, like the dots' room (FZ-11, D16.2).
  foot: {
    alignItems: "center",
    paddingHorizontal: space[10],
    marginBottom: lock.size.pocketBelowOverlap + space[2],
  },
  dotTarget: {
    width: space[10],
    height: lock.size.objectRow,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { height: size.pagerDot, borderRadius: corner.full },
  skeleton: {
    paddingTop: space[4],
    paddingHorizontal: space[5],
    gap: space[5],
  },
  blocks: { flexDirection: "row", gap: space[10] },
  block: { borderRadius: corner.small },
});
