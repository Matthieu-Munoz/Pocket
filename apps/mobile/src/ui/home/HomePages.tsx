// Home's account pages (home.md § Account pages): the hero card as pages, the
// main account, the starred ones, the recap. A paging scroller with its dots;
// the pages take the height of the one shown, so the lines under an account's
// page don't start below the taller recap. Only the page shown is read.
import { HOME_PAGES_COPY, type Id, type RecapRow } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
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
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Pressable, ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

const HEIGHT = springFor(motion.standard.spatialDefault);

export type HomePage = {
  key: string;
  name: string;
  /** The page's card; `shown`: it is the one on screen. */
  content: (shown: boolean) => ReactNode;
};

/** The page a scroll of `x` rests on, with `count` pages `width` wide. */
export function pageAt(x: number, width: number, count: number): number {
  if (width <= 0) return 0;
  return Math.min(Math.max(Math.round(x / width), 0), count - 1);
}

export function HomePages({ pages }: { pages: readonly HomePage[] }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  const at = Math.min(index, pages.length - 1);
  const [heights, setHeights] = useState<Record<string, number>>({});

  const target = heights[pages[at]?.key ?? ""];
  const height = useSharedValue<number | null>(null);
  useEffect(() => {
    if (target === undefined) return;
    // The first height, and every one under reduced motion, is there at once.
    height.set(
      height.get() === null || reduced ? target : withSpring(target, HEIGHT),
    );
  }, [target, reduced, height]);
  const heightStyle = useAnimatedStyle(() => {
    const now = height.get();
    return now === null ? {} : { height: now };
  });

  const go = (to: number) => {
    if (to < 0 || to >= pages.length) return;
    scroller.current?.scrollTo({ x: to * width, animated: !reduced });
    setIndex(to);
  };

  // Home left (another tab, an account, Add): back on the main account, unseen.
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) return;
    scroller.current?.scrollTo({ x: 0, animated: false });
    setIndex(0);
  }, [focused]);

  // Another width (a fold, a rotation) or an account gone: still on the page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only those two move it
  useEffect(() => {
    scroller.current?.scrollTo({ x: at * width, animated: false });
  }, [width, pages.length]);

  return (
    <View>
      <Animated.View style={[styles.clip, heightStyle]}>
        <ScrollPress>
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            overScrollMode="never"
            contentContainerStyle={styles.pages}
            onMomentumScrollEnd={(e) =>
              setIndex(
                pageAt(e.nativeEvent.contentOffset.x, width, pages.length),
              )
            }
          >
            {pages.map((page, i) => (
              <View
                key={page.key}
                style={{ width }}
                onLayout={(e) => {
                  const next = e.nativeEvent.layout.height;
                  setHeights((h) =>
                    h[page.key] === next ? h : { ...h, [page.key]: next },
                  );
                }}
                importantForAccessibility={
                  i === at ? "auto" : "no-hide-descendants"
                }
              >
                {page.content(i === at)}
              </View>
            ))}
          </ScrollView>
        </ScrollPress>
      </Animated.View>
      {/* One stop for TalkBack, moved by its up and down; a tap on a dot for
          the eyes. */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={HOME_PAGES_COPY.pages}
        accessibilityValue={{
          text: `${pages[at]?.name}, page ${at + 1} sur ${pages.length}`,
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          go(at + (e.nativeEvent.actionName === "increment" ? 1 : -1))
        }
        style={styles.dots}
      >
        {pages.map((page, i) => (
          <Pressable
            key={page.key}
            testID={`home-page-${i}`}
            onPress={() => go(i)}
            style={styles.dotTarget}
          >
            <View
              style={[
                styles.dot,
                i === at
                  ? [styles.dotOn, { backgroundColor: colors.primary }]
                  : { backgroundColor: colors.outline },
              ]}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The recap's rows, on the hero card: what is left on each everyday account. */
export function RecapRows({
  rows,
  onOpen,
}: {
  rows: readonly RecapRow[];
  onOpen: (id: Id) => void;
}) {
  const { pocket } = useTheme();
  const amount = amountTextStyle("body", "real");
  return (
    <View
      style={[
        styles.recap,
        { borderTopColor: withOpacity(pocket.onBrand, 0.24) },
      ]}
    >
      <Text
        accessibilityRole="header"
        style={[textStyle("labelLarge"), { color: pocket.brandPencil }]}
      >
        {HOME_PAGES_COPY.recapRows}
      </Text>
      {rows.map((row) => (
        <RingPressable
          key={row.id}
          ring={{ radius: corner.medium, color: pocket.onBrand }}
          accessibilityRole="button"
          accessibilityLabel={row.spoken}
          onPress={() => onOpen(row.id)}
          style={styles.recapRow}
        >
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.recapName,
              { color: pocket.onBrand },
            ]}
          >
            {row.name}
          </Text>
          <Text style={[amount, styles.recapAmount, { color: pocket.onBrand }]}>
            {widenSeparators(row.text, amount)}
          </Text>
        </RingPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  pages: { alignItems: "flex-start" },
  dots: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignSelf: "center",
  },
  dotTarget: {
    width: space[8],
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { width: 20 },
  recap: {
    alignSelf: "stretch",
    marginTop: space[4],
    paddingTop: space[3],
    borderTopWidth: 1,
  },
  recapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[4],
    minHeight: size.touchTarget,
  },
  recapName: { flexGrow: 1, flexShrink: 1 },
  recapAmount: { marginStart: "auto" },
});
