// The group / line avatar (pocket-components § Avatars): a circle in the
// group's strong fill with its icon in on-fill (rebrand spec § Color). Decorative: the row
// names the line or group. Lines have no icon of their own; an operation
// with a name and its own emoji on a line shows that emoji in the icon's
// place (its Fluent image, sized like the icon).
import type { Group } from "@pocket/shared";
import { corner, size as sizes } from "@pocket/tokens";
import { View } from "react-native";
import { Emoji } from "../emoji/Emoji";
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
  emoji = null,
}: {
  group: Pick<Group, "icon" | "color">;
  size: keyof typeof SIZES;
  /** A named operation's own emoji, in place of the group's icon. */
  emoji?: string | null;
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
        backgroundColor: colors.fill,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {emoji ? (
        <Emoji emoji={emoji} size={icon} />
      ) : (
        <Icon
          name={group.icon as SymbolName}
          size={icon}
          color={colors.onFill}
        />
      )}
    </View>
  );
}
