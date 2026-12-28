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
 * `secondaryContainer`.
 */
export function AccountAvatar({ kind }: { kind: AccountKind }) {
  return (
    <span
      aria-hidden
      className="grid size-avatar shrink-0 place-items-center rounded-full bg-secondary-container text-on-secondary-container"
    >
      <Icon name={ACCOUNT_ICONS[kind]} size={24} />
    </span>
  );
}

/** A pot's avatar, 32px: pocket-shaped, its icon on its group's fill. */
export function PotAvatar({
  icon,
  color,
}: {
  icon: string;
  color: GroupColor;
}) {
  return (
    <span aria-hidden className="shrink-0">
      <PocketShape
        tone={color}
        topRadius={6}
        depth={8}
        className="grid size-avatar-dense place-items-center"
      >
        <Icon name={icon as IconName} size={20} />
      </PocketShape>
    </span>
  );
}
