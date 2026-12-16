// Only the account strip pages horizontally. The budget above stays put.
import {
  type HomePages as AccountPages,
  accountHeroView,
  formatMoney,
  HOME_COPY,
  HOME_PAGES_COPY,
  type HomeAccount,
  type Id,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import {
  type ComponentRef,
  type ReactNode,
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
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { Pressable, ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

const DOT = springFor(motion.expressive.spatialFast);
const TINT = springFor(motion.expressive.effectsFast);

// Only the mark changes size. The adjustable target and budget stay put.
function PageMark({
  active,
  reduced,
  color,
}: {
  active: boolean;
  reduced: boolean;
  color: string;
}) {
  const target = active ? 16 : 7;
  const alpha = active ? 1 : 0.5;
  const width = useSharedValue(target);
  const opacity = useSharedValue(alpha);
  useLayoutEffect(() => {
    width.value = reduced ? target : withSpring(target, DOT);
    opacity.value = reduced ? alpha : withSpring(alpha, TINT);
  }, [target, alpha, width, opacity, reduced]);
  const style = useAnimatedStyle(() => ({
    width: width.value,
    opacity: opacity.value,
  }));
  return (
    <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />
  );
}

export type HomePage = {
  key: string;
  name: string;
  onPress?: () => void;
  /** The account balances; `shown`: it is the one on screen. */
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
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width - 4 * space[4]);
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
  const go = (to: number) => {
    const next = pages[to];
    if (!next || next.key === current) return;
    animate.current = true;
    setSelected(next.key);
  };

  const page = pages[at];
  if (!page) return null;
  return (
    <View>
      <View style={styles.header}>
        {/* The balance button below announces the name and both amounts. */}
        <RingPressable
          accessible={false}
          ring={{ radius: corner.medium, color: pocket.onBrand }}
          importantForAccessibility="no-hide-descendants"
          style={[styles.name, stacksAt(window.fontScale) && styles.largeName]}
          onPress={page.onPress}
        >
          <Text style={[textStyle("titleMedium"), { color: pocket.onBrand }]}>
            {page.name}
          </Text>
        </RingPressable>
        {pages.length > 1 ? (
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Compte affiché"
            accessibilityValue={{
              text: `${pages[at]?.name}, page ${at + 1} sur ${pages.length}`,
            }}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={(e) =>
              go(at + (e.nativeEvent.actionName === "increment" ? 1 : -1))
            }
            style={styles.dots}
          >
            {pages.map((page, i) => (
              <Pressable
                key={page.key}
                accessible={false}
                testID={`home-page-${i}`}
                onPress={() => go(i)}
                style={styles.dotTarget}
              >
                <PageMark
                  active={i === at}
                  reduced={reduced}
                  color={pocket.onBrand}
                />
              </Pressable>
            ))}
          </View>
        ) : null}
        {children}
      </View>
      {/* Use the tallest page for all balances, including negative warnings. */}
      {pages.length === 1 ? (
        page.content(true)
      ) : (
        <ScrollPress>
          <ScrollView
            ref={scroller}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            horizontal
            pagingEnabled
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            overScrollMode="never"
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
                importantForAccessibility={
                  i === at ? "auto" : "no-hide-descendants"
                }
              >
                {page.content(i === at)}
              </View>
            ))}
          </ScrollView>
        </ScrollPress>
      )}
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
  const { pocket } = useTheme();
  return (
    <View
      style={[
        styles.section,
        { borderTopColor: withOpacity(pocket.onBrand, 0.26) },
      ]}
    >
      <HomePages
        pages={pages.pages.map((account) => ({
          key: account.id,
          name: account.name,
          onPress: () => onAccount(account.id),
          content: () => (
            <AccountBalances
              account={account}
              onPress={() => onAccount(account.id)}
            />
          ),
        }))}
      >
        <RingPressable
          accessibilityRole="button"
          ring={{ radius: corner.medium, color: pocket.onBrand }}
          accessibilityLabel={HOME_PAGES_COPY.pages}
          onPress={onAll}
          style={styles.all}
        >
          <Text
            style={[
              textStyle("labelLarge"),
              styles.centered,
              { color: pocket.onBrand },
            ]}
          >
            {HOME_COPY.accounts}
          </Text>
          <Icon
            name="chevron_right"
            size={size.iconInline}
            color={pocket.onBrand}
          />
        </RingPressable>
      </HomePages>
    </View>
  );
}

function AccountBalances({
  account,
  onPress,
}: {
  account: HomeAccount;
  onPress: () => void;
}) {
  const { pocket } = useTheme();
  const projected = accountHeroView(account);
  const real = amountTextStyle("body", "real", true);
  const planned = amountTextStyle("body", "planned", true);
  const balance = formatMoney(account.figures.balance, { centsMode: "always" });
  const label = [textStyle("bodyMedium"), { color: pocket.brandPencil }];
  return (
    <RingPressable
      accessibilityRole="button"
      accessibilityLabel={projected.spoken}
      accessibilityHint={projected.hint}
      ring={{ radius: corner.medium, color: pocket.onBrand, inside: true }}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.values}>
        <View style={styles.value}>
          <Text style={label}>{HOME_PAGES_COPY.balance}</Text>
          <Text style={[real, { color: pocket.onBrand }]}>
            {widenSeparators(balance, real)}
          </Text>
        </View>
        <View style={[styles.value, styles.projected]}>
          <Text style={[label, styles.end]}>{projected.label}</Text>
          <Text
            style={[
              planned,
              styles.end,
              {
                color: projected.sentence ? pocket.onBrand : pocket.brandPencil,
              },
            ]}
          >
            {widenSeparators(projected.text, planned)}
          </Text>
        </View>
      </View>
      {projected.sentence ? (
        <Text
          style={[
            textStyle("labelLarge"),
            styles.end,
            { color: pocket.onBrand },
          ]}
        >
          {projected.sentence}
        </Text>
      ) : null}
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[2],
  },
  name: {
    flexGrow: 1,
    flexBasis: 110,
    minHeight: size.touchTarget,
    justifyContent: "center",
  },
  largeName: { flexBasis: "100%" },
  dots: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    maxWidth: "100%",
  },
  dotTarget: {
    width: space[8],
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 7, height: 7, borderRadius: 4 },

  section: {
    alignSelf: "stretch",
    marginTop: space[3],
    borderTopWidth: 1,
  },
  card: { minHeight: size.touchTarget, gap: space[1] },
  values: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: space[2],
  },
  value: { maxWidth: "100%" },
  projected: { marginStart: "auto" },
  end: { textAlign: "right" },
  all: {
    maxWidth: "100%",
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    marginStart: "auto",
  },
  centered: { textAlign: "center", flexShrink: 1 },
});
