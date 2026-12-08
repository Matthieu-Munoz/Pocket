"use client";

import { DATED_LINE_KINDS, type Group, type MonthKey } from "@pocket/shared";
import Link from "next/link";
import type { MouseEvent } from "react";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { GroupAvatar } from "./group-avatar";
import type { PlanRow } from "./plan-view";
import {
  scheduleSummary,
  spokenLineLabel,
  usualMeta,
  weeklyMeta,
} from "./schedule-summary";

/** The small markers after the meta: mode, weekly, override, subscription, rollover. */
function markers(row: PlanRow): IconName[] {
  const { line } = row;
  const icons: IconName[] = [];
  if (line.frequency === "weekly") icons.push("view_week");
  else if (row.override !== null) icons.push("edit_calendar");
  if (DATED_LINE_KINDS.includes(line.kind)) {
    icons.push(line.automatic ? "bolt" : "schedule");
  }
  if (line.subscription) icons.push("autorenew");
  if (line.rollover) icons.push("redo");
  return icons;
}

/**
 * A line in the Plan list (pocket-components § Line row, Plan variant): the
 * group avatar, the name, the schedule summary (a weekly line shows _35 € par
 * semaine_, a month override _780 € d’habitude_), the amount planned for the
 * month in pencil. One link, one spoken sentence.
 */
export function LineRow({
  row,
  group,
  month,
  current,
  href,
  selected = false,
  marked = false,
  onClick,
}: {
  row: PlanRow;
  group: Group;
  month: MonthKey;
  current: MonthKey;
  href: string;
  selected?: boolean;
  /** The row you come back to after saving. */
  marked?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { line } = row;
  const meta = row.archived
    ? "Archivée"
    : line.frequency === "weekly"
      ? weeklyMeta(line)
      : row.override !== null
        ? usualMeta(line)
        : scheduleSummary(line, current);
  const label = spokenLineLabel({
    line,
    amount: row.amount,
    override: row.override,
    month,
    current,
  });
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        aria-label={label}
        aria-current={selected ? "true" : undefined}
        onClick={onClick}
        className={cx(
          "state-layer flex min-h-14 items-center gap-3 rounded-small px-4 py-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary transition-[background-color] duration-700",
          selected || marked
            ? "bg-secondary-container text-on-secondary-container"
            : "text-on-surface",
        )}
      >
        <GroupAvatar color={group.color} icon={group.icon} size="dense" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cx(
              "truncate text-body-large",
              row.archived && "text-on-surface-variant",
            )}
          >
            {line.name}
          </span>
          <span
            className={cx(
              "flex min-w-0 items-center gap-1 text-body-medium",
              selected
                ? "text-on-secondary-container"
                : "text-on-surface-variant",
            )}
          >
            <span className="truncate">{meta}</span>
            {row.archived
              ? null
              : markers(row).map((icon) => (
                  <Icon key={icon} name={icon} size={18} className="shrink-0" />
                ))}
          </span>
        </span>
        <MoneyText cents={row.amount} style="pencil" inRow />
      </Link>
    </li>
  );
}
