// A group's header on Plan (pocket-components § Group header, Plan variant):
// 24dp avatar, name, the month's planned total in pencil, and `expand_more`
// turning 180° when expanded (`spring.spatial.fast`; reduced motion: it
// swaps without turning). A heading that is also the expand / collapse
// control; its expanded state is the control's own, not part of the label.
// It opens its group's container (P6: `surfaceContainerLow`, `corner.large`),
// so it has no margin of its own: the containers and the bands space Plan.
// The name wraps, never cut; from 130 % the total goes under it (as
// BandHeader's subtotal does), the avatar, chevron and ⋮ staying on the row.
import { motion, size, space } from "@pocket/tokens";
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
import { GroupAvatar } from "./GroupAvatar";
import { groupLabel } from "./labels";
import type { GroupSection } from "./plan-data";

/** `spring.spatial.fast` (Group header § States). */
const CHEVRON_SPRING = springFor(motion.expressive.spatialFast);

export function GroupHeader({
  section,
  expanded,
  onToggle,
  trailing,
}: {
  section: GroupSection;
  expanded: boolean;
  onToggle: () => void;
  /** After the chevron, outside the toggle: the group's `more_vert`. */
  trailing?: ReactNode;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    const to = expanded ? 1 : 0;
    turn.value = reduced ? to : withSpring(to, CHEVRON_SPRING);
  }, [expanded, reduced, turn]);
  const chevron = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));

  const name = (
    <Text
      style={[
        textStyle("titleSmall"),
        // In the column the name sizes from its lines, not from flex.
        stacked ? null : styles.name,
        { color: colors.onSurface },
      ]}
    >
      {section.group.name}
    </Text>
  );
  const total = (
    <MoneyText cents={section.total} kind="planned" amountStyle="small" />
  );
  const header = (
    <Pressable
      onPress={onToggle}
      accessibilityRole="header"
      accessibilityLabel={groupLabel(section)}
      accessibilityState={{ expanded }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={[styles.root, trailing ? styles.flush : null]}
    >
      <GroupAvatar group={section.group} size="chip" />
      {stacked ? (
        <View style={styles.stacked}>
          {name}
          {total}
        </View>
      ) : (
        <>
          {name}
          {total}
        </>
      )}
      <Animated.View style={chevron}>
        <Icon name="expand_more" color={colors.onSurfaceVariant} />
      </Animated.View>
    </Pressable>
  );
  if (!trailing) return header;
  return (
    <View style={styles.withTrailing}>
      <View style={styles.name}>{header}</View>
      {trailing}
    </View>
  );
}

/** _Aucune ligne dans ce groupe_, on the group name's edge. */
export function EmptyGroup({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text
        style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingHorizontal: space[4],
    gap: space[2],
  },
  name: { flex: 1 },
  // From 130 %: the total under the name (stacksAt), space.2 above and below,
  // its lines clear of the container's edge once they outgrow the row.
  stacked: {
    flex: 1,
    flexDirection: "column",
    alignItems: "flex-start",
    paddingVertical: space[2],
  },
  withTrailing: {
    flexDirection: "row",
    alignItems: "center",
    paddingEnd: space[1],
  },
  flush: { paddingEnd: 0 },
  // Avatar 24 + space.2: the name's edge.
  empty: {
    paddingLeft: space[4] + size.avatarChip + space[2],
    paddingRight: space[4],
    paddingVertical: space[2],
  },
});
