"use client";

import { type Cents, type Group, plural, spokenMoney } from "@pocket/shared";
import { CollapsingTotalRow } from "@/ui/pocket/total-row";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { GroupAvatar } from "./group-avatar";

/** _Logement, 2 lignes, 848 euros prévus._ (pocket-components § Group header). */
export function groupLabel(group: Group, lines: number, total: Cents): string {
  const count = `${lines} ${plural(lines, "ligne")}`;
  return `${group.name}, ${count}, ${spokenMoney(total, { planned: true })}.`;
}

/**
 * A group in Plan: the shared total row (audit P3): the expand chevron, the
 * avatar, the name, its menu (with a mouse, on hover and focus), then the
 * planned total in pencil, on its lines' amount column and heavier than
 * them. An h3 under its band's h2, whose button toggles the group. It starts
 * its group's container (`surfaceContainerLow`, P6).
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
    <CollapsingTotalRow
      id={id}
      heading="h3"
      label={group.name}
      spoken={groupLabel(group, lines, total)}
      lead={<GroupAvatar color={group.color} icon={group.icon} size="chip" />}
      amount={total}
      expanded={expanded}
      onToggle={onToggle}
      menu={
        menu ? (
          <Menu items={menu} label={`Plus d’actions pour ${group.name}`} />
        ) : undefined
      }
      // Sticky in the list (plan.md § Web layout), under the compact top app bar.
      className="sticky top-top-app-bar-small z-(--z-raised) rounded-t-large bg-surface-container-low medium:top-0"
    />
  );
}
