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
 * A transaction's avatar (pocket-components § Avatars): its line's group,
 * the dashed unplanned circle (holding an expense's own emoji, if any), or the neutral transfer, adjustment and
 * before-Pocket marks. Decorative: the row's label names it.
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
    return <GroupAvatar color={avatar.color} icon={avatar.icon} size={size} />;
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
          // The owner's emoji, text sized like the icon (pocket-components
          // § Avatars, the one exception to "no emoji in an avatar").
          <span
            className="leading-none"
            style={{ fontSize: `${icon / 16}rem` }}
          >
            {avatar.emoji}
          </span>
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
