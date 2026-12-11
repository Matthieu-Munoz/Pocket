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
 * expand chevron; the header is an h3 under its band's h2, whose button
 * toggles the group, and its overflow menu holds the group's actions. It
 * starts its group's container (`surfaceContainerLow`, P6).
 */
export function GroupHeader({
  id,
  group,
  lines,
  total,
  expanded,
  onToggle,
  menu,
}: {
  /** The heading's id, which the group's section and listbox are labelled by. */
  id?: string;
  group: Group;
  lines: number;
  total: Cents;
  expanded: boolean;
  onToggle: () => void;
  /** None for an archived group, shown only in its archive month. */
  menu?: MenuItem[];
}) {
  return (
    // Sticky in the list (plan.md § Web layout), under the compact top app bar.
    <div className="sticky top-top-app-bar-small z-10 flex items-center gap-1 rounded-t-large bg-surface-container-low medium:top-0">
      <h3 id={id} className="min-w-0 flex-1">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className="state-layer flex min-h-12 w-full items-center gap-2 rounded-small px-4 text-start"
        >
          {/* Named from content (label in name): the sentence is read, what
              is seen is hidden from the tree. */}
          <span aria-hidden="true" className="contents">
            <GroupAvatar color={group.color} icon={group.icon} size="chip" />
            <span className="min-w-0 flex-1 truncate text-title-small text-on-surface">
              {group.name}
            </span>
            <MoneyText cents={total} style="pencil" size="small" inRow />
            <Icon
              name="expand_more"
              className={cx(
                // spring.spatial.fast; reduced motion: the chevron swaps.
                "text-on-surface-variant motion-safe:transition-transform motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-spatial-fast",
                expanded && "rotate-180",
              )}
            />
          </span>
          <span className="sr-only">{groupLabel(group, lines, total)}</span>
        </button>
      </h3>
      {menu ? (
        <Menu items={menu} label={`Plus d’actions pour ${group.name}`} />
      ) : null}
    </div>
  );
}
