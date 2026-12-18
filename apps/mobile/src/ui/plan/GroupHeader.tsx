// A group's header on Plan (pocket-components § Group header, Plan variant;
// § Total row): `expand_more` turning 180° when expanded, the 24dp avatar,
// the name and the month's planned total in pencil, heavier than its lines
// and last, on their amount column (audit P3, X1, X2). A heading that is
// also the expand / collapse control; its expanded state is the control's
// own, not part of the label. A long press opens the group's menu. It opens
// its group's container (P6: `surfaceContainerLow`, `corner.large`), so it
// has no margin of its own: the containers and the bands space Plan. The
// name wraps, never cut; from 130 % the total goes under it, as its lines'
// amounts do, the chevron and the avatar staying on the row.
import { motion, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { TotalRow } from "../pocket/TotalRow";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Chevron } from "./Chevron";
import { groupLabel } from "./labels";
import type { GroupSection } from "./plan-data";
import { pressAndMenu } from "./press-menu";

export function GroupHeader({
  section,
  expanded,
  onToggle,
  onMenu,
}: {
  section: GroupSection;
  expanded: boolean;
  onToggle: () => void;
  /** A long press: the group's menu; none on an archived group. */
  onMenu?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      {...pressAndMenu(onToggle, onMenu)}
      accessible
      accessibilityRole="header"
      accessibilityLabel={groupLabel(section)}
      accessibilityState={{ expanded }}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.root}
    >
      <Chevron expanded={expanded} />
      <GroupAvatar group={section.group} size="chip" />
      <TotalRow
        label={section.group.name}
        cents={section.total}
        kind="planned"
      />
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
  // The chevron under the bands' names, then the name on its lines' names'
  // edge (8 + 24 + 8 + 24 + 8 = 72) and the total on their amounts'.
  root: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingStart: space[2],
    paddingEnd: space[4],
    gap: space[2],
  },
  // The names' edge, as a line row's (16 + 40 + 16).
  empty: {
    paddingStart: space[4] + size.avatar + space[4],
    paddingEnd: space[4],
    paddingVertical: space[2],
  },
});
