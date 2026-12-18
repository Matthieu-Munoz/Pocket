// A transaction row's 40dp avatar (pocket-components § Avatars): the line's
// group circle, the dashed unplanned circle (1.5dp `pocket.pencilLine`, dash 4, gap
// 3) holding `more_horiz`, or a neutral circle for a transfer, an adjustment
// or the before-Pocket total. A named operation's own emoji takes the icon's
// place in either circle (its Fluent image, sized like the icon; quick add).
// Decorative: the row's label says what it is.
import { corner, size } from "@pocket/tokens";
import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Emoji } from "../emoji/Emoji";
import { GroupAvatar } from "../pocket/GroupAvatar";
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

export function ActivityAvatar({
  avatar,
  tile,
  glyph = "more_horiz",
}: {
  avatar: RowAvatar;
  tile?: boolean;
  /**
   * The unplanned circle's glyph while it holds no emoji: Add's _Sans nom_
   * shows `add_reaction`, its emoji button (D14.7).
   */
  glyph?: SymbolName;
}) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  if (tile) {
    const group = avatar.kind === "group" ? avatar.group : null;
    const tint = group ? theme.group(group.color) : null;
    const dashed = avatar.kind === "unplanned";
    const icon =
      avatar.kind === "group"
        ? avatar.group.icon
        : avatar.kind === "unplanned"
          ? "more_horiz"
          : NEUTRAL[avatar.kind];
    return (
      <View
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 42,
          height: 40,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 7,
          overflow: "hidden",
          backgroundColor:
            dashed || tint ? "transparent" : colors.surfaceContainerHigh,
          borderColor: pocket.pencilLine,
          borderStyle: "dashed",
          borderWidth: dashed ? 1 : 0,
        }}
      >
        {tint ? (
          <Svg width={42} height={40} style={{ position: "absolute" }}>
            <Path d="M0 0H42L38 40H0Z" fill={tint.fill} />
          </Svg>
        ) : null}
        {dashed && avatar.emoji ? (
          <Emoji emoji={avatar.emoji} size={size.iconDense} />
        ) : (
          <Icon
            name={icon as SymbolName}
            size={size.iconDense}
            color={tint?.onFill ?? colors.onSurfaceVariant}
          />
        )}
      </View>
    );
  }
  if (avatar.kind === "group")
    return <GroupAvatar group={avatar.group} size="row" emoji={avatar.emoji} />;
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
          <Emoji emoji={avatar.emoji} size={size.icon} />
        ) : (
          <Icon name={glyph} color={colors.onSurfaceVariant} />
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
