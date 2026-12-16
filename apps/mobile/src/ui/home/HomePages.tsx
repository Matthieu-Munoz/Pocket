// Only the account strip pages horizontally. The budget above stays put.
import {
  type HomePages as AccountPages,
  accountHeroView,
  formatMoney,
  HOME_PAGES_COPY,
  type HomeAccount,
  type Id,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useLayoutEffect,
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

export function HomePages({
  pages,
  children,
}: {
  pages: readonly HomePage[];
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - 2 * space[4]);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [selected, setSelected] = useState(pages[0]?.key);
  const at = Math.max(
    0,
    pages.findIndex((page) => page.key === selected),
  );
  const current = pages[at]?.key;
  const animate = useRef(false);
  useLayoutEffect(() => {
    if (current !== selected) setSelected(current);
    scroller.current?.scrollTo({
      x: at * width,
      animated: animate.current && !reduced,
    });
    animate.current = false;
  }, [width, at, current, selected, reduced]);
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
    const next = pages[to];
    if (!next || next.key === current) return;
    animate.current = true;
    setSelected(next.key);
  };

  if (pages.length <= 1)
    return (
      <>
        {pages[0]?.content(true)}
        {children}
      </>
    );

  return (
    <View>
      <Animated.View style={[styles.clip, heightStyle]}>
        <ScrollPress>
          <ScrollView
            ref={scroller}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            overScrollMode="never"
            contentContainerStyle={styles.pages}
            onMomentumScrollEnd={(e) =>
              setSelected(
                pages[
                  pageAt(e.nativeEvent.contentOffset.x, width, pages.length)
                ]?.key,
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
      <View style={styles.footer}>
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
        {children}
      </View>
    </View>
  );
}

export function AccountSection({
  pages,
  onAccount,
  onAll,
}: {
  pages: AccountPages;
  onAccount: (id: Id) => void;
  onAll: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.section, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <HomePages
        pages={pages.pages.map((account) => ({
          key: account.id,
          name: account.name,
          content: () => (
            <AccountCard
              account={account}
              onPress={() => onAccount(account.id)}
            />
          ),
        }))}
      >
        <RingPressable
          accessibilityRole="button"
          ring={{ radius: corner.medium, color: colors.primary }}
          onPress={onAll}
          style={styles.all}
        >
          <Text
            style={[
              textStyle("labelLarge"),
              styles.centered,
              { color: colors.primary },
            ]}
          >
            Voir tous les comptes
          </Text>
        </RingPressable>
      </HomePages>
    </View>
  );
}

function AccountCard({
  account,
  onPress,
}: {
  account: HomeAccount;
  onPress: () => void;
}) {
  const { colors, pocket } = useTheme();
  const projected = accountHeroView(account);
  const amount = amountTextStyle("body", "real");
  const values = [
    {
      label: HOME_PAGES_COPY.balance,
      text: formatMoney(account.figures.balance, { centsMode: "always" }),
    },
    { label: projected.label, text: projected.text },
  ];
  return (
    <RingPressable
      accessibilityRole="button"
      accessibilityLabel={projected.spoken}
      accessibilityHint={projected.hint}
      ring={{ radius: corner.large, color: colors.primary }}
      onPress={onPress}
      style={styles.card}
    >
      <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
        {account.name}
      </Text>
      <View style={styles.values}>
        {values.map(({ label, text }) => (
          <View key={label} style={styles.value}>
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: colors.onSurfaceVariant },
              ]}
            >
              {label}
            </Text>
            <Text style={[amount, { color: pocket.ink }]}>
              {widenSeparators(text, amount)}
            </Text>
          </View>
        ))}
      </View>
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  pages: { alignItems: "flex-start" },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: space[2],
  },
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
  section: {
    marginHorizontal: space[4],
    marginTop: space[3],
    borderRadius: corner.large,
  },
  card: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[1],
    gap: space[2],
  },
  values: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: space[2],
  },
  value: { maxWidth: "100%" },
  all: {
    maxWidth: "100%",
    minHeight: size.touchTarget,
    justifyContent: "center",
    paddingHorizontal: space[3],
  },
  centered: { textAlign: "center" },
});
