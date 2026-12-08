// The group / line avatar (pocket-components § Avatars): a circle in the
// group's container color with its icon in on-container. Decorative: the row
// names the line or group. Lines have no icon of their own.
import type { Group } from "@pocket/shared";
import { corner, size as sizes } from "@pocket/tokens";
import { View } from "react-native";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";

const SIZES = {
  /** Rows: 40dp, 24dp icon. */
  row: { box: sizes.avatar, icon: sizes.icon },
  /** Group headers and chips: 24dp, 18dp icon. */
  chip: { box: sizes.avatarChip, icon: sizes.iconInline },
} as const;

export function GroupAvatar({
  group,
  size,
}: {
  group: Pick<Group, "icon" | "color">;
  size: keyof typeof SIZES;
}) {
  const theme = useTheme();
  const colors = theme.group(group.color);
  const { box, icon } = SIZES[size];
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: box,
        height: box,
        borderRadius: corner.full,
        backgroundColor: colors.container,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon
        name={group.icon as SymbolName}
        size={icon}
        color={colors.onContainer}
      />
    </View>
  );
}
