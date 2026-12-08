// A group's header on Plan (pocket-components § Group header, Plan variant):
// 24dp avatar, name, the month's planned total in pencil, and `expand_more`
// turning 180° when expanded. A heading that is also the expand / collapse
// control; its expanded state is the control's own, not part of the label.
import { motion, size, space } from "@pocket/tokens";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { GroupAvatar } from "./GroupAvatar";
import { groupLabel } from "./labels";
import type { GroupSection } from "./plan-data";

/**
 * `spring.spatial.fast` (Group header § States) as Reanimated's stiffness and
 * damping: damping = ratio × 2√(stiffness × mass), mass 1.
 */
const CHEVRON_SPRING = {
  stiffness: motion.expressive.spatialFast.stiffness,
  damping:
    motion.expressive.spatialFast.dampingRatio *
    2 *
    Math.sqrt(motion.expressive.spatialFast.stiffness),
};

export function GroupHeader({
  section,
  expanded,
  onToggle,
  first,
}: {
  section: GroupSection;
  expanded: boolean;
  onToggle: () => void;
  /** The first header sits closer to the summary. */
  first: boolean;
}) {
  const { colors } = useTheme();
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    turn.value = withSpring(expanded ? 1 : 0, CHEVRON_SPRING);
  }, [expanded, turn]);
  const chevron = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="header"
      accessibilityLabel={groupLabel(section)}
      accessibilityState={{ expanded }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={[styles.root, { marginTop: first ? space[4] : space[8] }]}
    >
      <GroupAvatar group={section.group} size="chip" />
      <Text
        numberOfLines={1}
        style={[
          textStyle("titleSmall"),
          styles.name,
          { color: colors.onSurface },
        ]}
      >
        {section.group.name}
      </Text>
      <MoneyText cents={section.total} kind="planned" amountStyle="small" />
      <Animated.View style={chevron}>
        <Icon name="expand_more" color={colors.onSurfaceVariant} />
      </Animated.View>
    </Pressable>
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
    marginBottom: space[2],
    gap: space[2],
  },
  name: { flex: 1 },
  // Avatar 24 + space.2: the name's edge.
  empty: {
    paddingLeft: space[4] + size.avatarChip + space[2],
    paddingRight: space[4],
    paddingVertical: space[2],
  },
});
