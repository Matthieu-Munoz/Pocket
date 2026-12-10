// A transaction row's 40dp avatar (pocket-components § Avatars): the line's
// group circle, the dashed unplanned circle (1.5dp `pocket.pencilLine`, dash 4, gap
// 3) holding `more_horiz` or the expense's own emoji (text sized like the
// icon), or a neutral circle for a transfer, an adjustment or the
// before-Pocket total. Decorative: the row's label says what it is.
import { corner, size } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { GroupAvatar } from "../plan/GroupAvatar";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import type { RowAvatar } from "./days";

const NEUTRAL: Record<
  Exclude<RowAvatar["kind"], "group" | "unplanned">,
  SymbolName
> = {
  transfer: "swap_horiz",
  adjustment: "tune",
  beforePocket: "history",
};

/** 1.5dp dashed ring: the pencil line, the planned state's border. */
const RING = size.fieldBorder;

export function ActivityAvatar({ avatar }: { avatar: RowAvatar }) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  if (avatar.kind === "group")
    return <GroupAvatar group={avatar.group} size="row" />;
  const box = {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  if (avatar.kind === "unplanned") {
    const r = (size.avatar - RING) / 2;
    return (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[box, { backgroundColor: pocket.unplannedContainer }]}
      >
        <Svg
          width={size.avatar}
          height={size.avatar}
          style={{ position: "absolute" }}
        >
          <Circle
            cx={size.avatar / 2}
            cy={size.avatar / 2}
            r={r}
            stroke={pocket.pencilLine}
            strokeWidth={RING}
            strokeDasharray="4 3"
            fill="none"
          />
        </Svg>
        {avatar.emoji ? (
          <Text allowFontScaling={false} style={styles.emoji}>
            {avatar.emoji}
          </Text>
        ) : (
          <Icon name="more_horiz" color={colors.onSurfaceVariant} />
        )}
      </View>
    );
  }
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[box, { backgroundColor: colors.surfaceContainerHigh }]}
    >
      <Icon name={NEUTRAL[avatar.kind]} color={colors.onSurfaceVariant} />
    </View>
  );
}

// The emoji fills the icon's 24dp box at any font scale: the avatar doesn't
// grow with the text.
const styles = StyleSheet.create({
  emoji: {
    fontSize: size.icon - 4,
    lineHeight: size.icon,
    textAlign: "center",
    includeFontPadding: false,
  },
});
