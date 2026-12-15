// A band of Plan (plan.md § Android layout notes, audit P2): its name
// (`titleMedium`, `onSurface`) and its subtotal (`amount.title`, pencil) on
// the amount column of the receipt and of the lines, `space.6` above it. A heading (the bands are
// the screen's sections, the groups the level below), read as one stop:
// _Dépenses à date fixe, 1188 euros 48 prévus._ From 130 % the subtotal goes under the
// name, as the receipt's figures do.
//
// A band whose only group has its name stands alone (audit question 8,
// decided 15 December, `bandAlone`): the group header isn't drawn, and the
// band row takes its chevron (collapse, `expanded` its own state, as the
// group header's), before its name, and its menu, on a long press (audit X2:
// nothing after an amount).
import {
  type Cents,
  type LineKind,
  PLAN_BAND_TITLES,
  spokenBandLabel,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { AMOUNT_END } from "./amount-column";
import { Chevron } from "./Chevron";
import { pressAndMenu } from "./press-menu";

export function BandHeader({
  kind,
  subtotal,
  expanded,
  onToggle,
  onMenu,
  spoken,
}: {
  kind: LineKind;
  subtotal: Cents;
  /** Alone (its one group's header left out): the group's collapse. */
  expanded?: boolean;
  onToggle?: () => void;
  /** Alone: the group's menu, on a long press; none on an archived group. */
  onMenu?: () => void;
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
    <Pressable
      {...pressAndMenu(onToggle, onMenu)}
      accessible
      accessibilityRole="header"
      accessibilityLabel={label}
      accessibilityState={{ expanded: expanded ?? true }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.alone}
    >
      <Chevron expanded={expanded ?? true} />
      <View style={stacked ? styles.figuresStacked : styles.figures}>
        {name}
        {money}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space[4],
    paddingStart: space[4],
    paddingEnd: AMOUNT_END,
    marginTop: space[6],
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    paddingStart: space[4],
    paddingEnd: AMOUNT_END,
    marginTop: space[6],
  },
  name: { flexShrink: 1 },
  // Alone: the whole row is the toggle, the chevron before the name.
  alone: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    gap: space[2],
    paddingStart: space[4],
    paddingEnd: AMOUNT_END,
    marginTop: space[6],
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
