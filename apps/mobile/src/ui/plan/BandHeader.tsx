// A band of Plan (plan.md § Android layout notes, audit P2): its name
// (`titleMedium`, `onSurface`) and its subtotal (`amount.title`, pencil) on
// the receipt's amount column, `space.6` above it. A heading (the bands are
// the screen's sections, the groups the level below), read as one stop:
// _Charges, 1188 euros 48 prévus._ From 130 % the subtotal goes under the
// name, as the receipt's figures do.
//
// A band whose only group has its name stands alone (audit question 8,
// decided 15 December, `bandAlone`): the group header isn't drawn, and the
// band row takes its chevron (collapse, `expanded` its own state, as the
// group header's) and its ⋮ (`trailing`, outside the toggle).
import {
  type Cents,
  type LineKind,
  PLAN_BAND_TITLES,
  spokenBandLabel,
} from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { type ReactNode, useEffect } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { springFor } from "../motion";
import { MoneyText } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";

/** `spring.spatial.fast`, as the group header's chevron. */
const CHEVRON_SPRING = springFor(motion.expressive.spatialFast);

export function BandHeader({
  kind,
  subtotal,
  expanded,
  onToggle,
  trailing,
  spoken,
}: {
  kind: LineKind;
  subtotal: Cents;
  /** Alone (its one group's header left out): the group's collapse. */
  expanded?: boolean;
  onToggle?: () => void;
  /** Alone: the group's `more_vert`, after the toggle. */
  trailing?: ReactNode;
  /** Alone: the group's label (_Épargne, 3 lignes, 329 euros 17 prévus._). */
  spoken?: string;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const label = spoken ?? spokenBandLabel({ kind, subtotal });
  const name = (
    <Text
      style={[
        textStyle("titleMedium"),
        styles.name,
        { color: colors.onSurface },
      ]}
    >
      {PLAN_BAND_TITLES[kind]}
    </Text>
  );
  const money = (
    <MoneyText cents={subtotal} kind="planned" amountStyle="title" />
  );
  if (!onToggle)
    return (
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={label}
        style={stacked ? styles.stacked : styles.row}
      >
        {name}
        {money}
      </View>
    );
  return (
    <View style={styles.alone}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="header"
        accessibilityLabel={label}
        accessibilityState={{ expanded: expanded ?? true }}
        android_ripple={{
          color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
        }}
        style={styles.toggle}
      >
        <View style={stacked ? styles.figuresStacked : styles.figures}>
          {name}
          {money}
        </View>
        <Chevron expanded={expanded ?? true} />
      </Pressable>
      {trailing}
    </View>
  );
}

function Chevron({ expanded }: { expanded: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    const to = expanded ? 1 : 0;
    turn.value = reduced ? to : withSpring(to, CHEVRON_SPRING);
  }, [expanded, reduced, turn]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <Icon name="expand_more" color={colors.onSurfaceVariant} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
    paddingHorizontal: space[4],
    marginTop: space[6],
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    marginTop: space[6],
  },
  name: { flexShrink: 1 },
  // Alone: the toggle takes the row, the ⋮ after it (as a group header's).
  alone: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: space[6],
    paddingEnd: space[1],
  },
  toggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingStart: space[4],
  },
  figures: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
  },
  figuresStacked: {
    flex: 1,
    flexDirection: "column",
    alignItems: "flex-start",
  },
});
