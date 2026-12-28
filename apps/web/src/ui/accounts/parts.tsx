// The account and pot avatars of the forms.
import type { AccountKind, GroupColor } from "@pocket/shared";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape } from "@/ui/system/pocket-shape";

/** Account types' icons (07-iconography § Accounts). */
export const ACCOUNT_ICONS: Record<AccountKind, IconName> = {
  current: "account_balance",
  savings: "savings",
  mealVoucher: "restaurant",
  cash: "payments",
  loan: "account_balance",
};

/**
 * The account avatar (pocket-components § Avatars): the type's icon on
 * `secondaryContainer`; selected in the list-detail pane, on `surface`.
 */
export function AccountAvatar({
  kind,
  selected = false,
  size = "row",
}: {
  kind: AccountKind;
  selected?: boolean;
  /** `dense`: 32px, a pending row's source and destination. */
  size?: "row" | "dense";
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "grid shrink-0 place-items-center rounded-full",
        size === "row" ? "size-avatar" : "size-avatar-dense",
        selected
          ? "bg-surface text-on-surface"
          : "bg-secondary-container text-on-secondary-container",
      )}
    >
      <Icon name={ACCOUNT_ICONS[kind]} size={size === "row" ? 24 : 20} />
    </span>
  );
}

/** A pot's avatar: pocket-shaped, its icon on its group's fill. */
export function PotAvatar({
  icon,
  color,
  size = "row",
}: {
  icon: string;
  color: GroupColor;
  size?: "row" | "dense";
}) {
  return (
    <span aria-hidden className="shrink-0">
      <PocketShape
        tone={color}
        topRadius={size === "row" ? 8 : 6}
        depth={size === "row" ? 10 : 8}
        className={cx(
          "grid place-items-center",
          size === "row" ? "size-avatar" : "size-avatar-dense",
        )}
      >
        <Icon name={icon as IconName} size={size === "row" ? 24 : 20} />
      </PocketShape>
    </span>
  );
}
