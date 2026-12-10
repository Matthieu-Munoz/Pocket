import type { GroupColor } from "@pocket/shared";
import { Emoji } from "@/ui/emoji/emoji";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { GROUP_COLOR_CLASSES } from "./group-style";

const SIZES = {
  /** 40dp rows. */
  row: { box: "size-avatar", icon: 24 },
  /** 32dp dense web lists. */
  dense: { box: "size-avatar-dense", icon: 20 },
  /** 24dp chips and group headers. */
  chip: { box: "size-avatar-chip", icon: 18 },
} as const;

/**
 * A group's (or its line's) avatar: the group icon on its fill
 * (pocket-components § Avatars; rebrand § Color). A named operation's
 * emoji takes the icon's place, the fill kept. Decorative.
 */
export function GroupAvatar({
  color,
  icon,
  emoji,
  size = "row",
  className,
}: {
  color: GroupColor;
  icon: string;
  /** A named operation's own emoji, drawn in place of the icon. */
  emoji?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { box, icon: iconSize } = SIZES[size];
  const colors = GROUP_COLOR_CLASSES[color];
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        box,
        colors.fill,
        colors.onFill,
        className,
      )}
    >
      {emoji ? (
        <Emoji emoji={emoji} size={iconSize} />
      ) : (
        <Icon name={icon as IconName} size={iconSize} />
      )}
    </span>
  );
}
