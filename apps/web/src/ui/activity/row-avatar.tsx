import { Emoji } from "@/ui/emoji/emoji";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import type { RowAvatar } from "./rows";

const SIZES = {
  /** 32px, dense web rows. */
  dense: { box: "size-avatar-dense", icon: 20 },
  /** 40px, the detail's title. */
  row: { box: "size-avatar", icon: 24 },
  /** 24px, the detail pane's group totals. */
  chip: { box: "size-avatar-chip", icon: 18 },
} as const;

const NEUTRAL: Record<"transfer" | "adjustment" | "beforePocket", IconName> = {
  transfer: "swap_horiz",
  adjustment: "tune",
  beforePocket: "history",
};

/**
 * A transaction's avatar (pocket-components § Avatars): its line's group
 * (a named operation's emoji in place of the group's icon), the dashed
 * unplanned circle (holding the operation's own emoji, if any), or the
 * neutral transfer, adjustment and before-Pocket marks. Emojis are Fluent
 * images sized like the icon. Decorative: the row's label names it.
 */
export function RowAvatarView({
  avatar,
  size = "dense",
}: {
  avatar: RowAvatar;
  size?: keyof typeof SIZES;
}) {
  const { box, icon } = SIZES[size];
  if (avatar.kind === "group") {
    return (
      <GroupAvatar
        color={avatar.color}
        icon={avatar.icon}
        emoji={avatar.emoji}
        size={size}
      />
    );
  }
  const base = cx(
    "inline-flex shrink-0 items-center justify-center rounded-full text-on-surface-variant",
    box,
  );
  if (avatar.kind === "unplanned") {
    return (
      <span
        aria-hidden
        className={cx(
          base,
          "border-(length:--spacing-field-border) border-dashed border-pencil-line bg-unplanned-container",
        )}
      >
        {avatar.emoji ? (
          // The owner's emoji, sized like the icon (pocket-components
          // § Avatars, the one exception to "no emoji in an avatar").
          <Emoji emoji={avatar.emoji} size={icon} />
        ) : (
          <Icon name="more_horiz" size={icon} />
        )}
      </span>
    );
  }
  return (
    <span aria-hidden className={cx(base, "bg-surface-container-high")}>
      <Icon name={NEUTRAL[avatar.kind]} size={icon} />
    </span>
  );
}
