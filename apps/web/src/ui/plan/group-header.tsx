"use client";

import { type Cents, type Group, spokenMoney } from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { GroupAvatar } from "./group-avatar";

/** _Logement, 2 lignes, 848 euros prévus._ (pocket-components § Group header). */
export function groupLabel(group: Group, lines: number, total: Cents): string {
  const count = `${lines} ligne${lines > 1 ? "s" : ""}`;
  return `${group.name}, ${count}, ${spokenMoney(total, { planned: true })}.`;
}

/**
 * A group in Plan: avatar, name, the planned total in pencil and the
 * expand chevron; the header is an h2 whose button toggles the group, and
 * its overflow menu holds the group's actions.
 */
export function GroupHeader({
  group,
  lines,
  total,
  expanded,
  onToggle,
  menu,
}: {
  group: Group;
  lines: number;
  total: Cents;
  expanded: boolean;
  onToggle: () => void;
  /** None for an archived group, shown only in its archive month. */
  menu?: MenuItem[];
}) {
  return (
    <div className="mt-8 flex items-center gap-1 first:mt-2">
      <h2 className="min-w-0 flex-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={groupLabel(group, lines, total)}
          onClick={onToggle}
          className="state-layer flex min-h-12 w-full items-center gap-2 rounded-small px-4 text-start"
        >
          <GroupAvatar color={group.color} icon={group.icon} size="chip" />
          <span className="min-w-0 flex-1 truncate text-title-small text-on-surface">
            {group.name}
          </span>
          <MoneyText cents={total} style="pencil" size="small" inRow />
          <Icon
            name="expand_more"
            className={cx(
              "text-on-surface-variant transition-transform",
              expanded && "rotate-180",
            )}
          />
        </button>
      </h2>
      {menu ? (
        <Menu items={menu} label={`Plus d’actions pour ${group.name}`} />
      ) : null}
    </div>
  );
}
