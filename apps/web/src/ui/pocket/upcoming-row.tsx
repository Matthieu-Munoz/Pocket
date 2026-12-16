"use client";

import {
  type Group,
  HOME_COPY,
  type Line,
  type UpcomingView,
} from "@pocket/shared";
import Link from "next/link";
import type { CSSProperties } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { ROW_TARGET } from "./home-line-row";

/**
 * A due or upcoming item (pocket-components § Upcoming row): the line's
 * avatar (with a dashed ring while it waits for _Valider_), the relative
 * date and its icon, the planned amount in pencil, _Valider_ under it at
 * the meta line's height, so the row keeps the others' (audit M2), its own
 * 48px target, and the `more_vert` menu (_Valider_, _Pas ce mois-ci_,
 * _Modifier la ligne_). The row opens the line editor. Once validated it
 * turns ink, its ring solid, then collapses (06 § Pencil → ink). On a phone
 * at 200 % (under 300px) the amount and _Valider_ go under the words, whole.
 */
export function UpcomingRow({
  line,
  group,
  view,
  pot = null,
  href,
  showValidate,
  confirmed,
  anchor,
  onValidate,
  menu,
}: {
  line: Line;
  group: Group | undefined;
  view: UpcomingView;
  /** A pot-paid bill: _Payé avec la poche Provision assurance auto_ under its name. */
  pot?: { text: string; spoken: string } | null;
  href: string;
  /** _Valider_ shows (not on a future month). */
  showValidate: boolean;
  /** Validated: pencil → ink, then the row collapses. */
  confirmed: boolean;
  /** The popover's anchor name for this row. */
  anchor: string;
  onValidate: () => void;
  menu: MenuItem[];
}) {
  const dashed = view.ring === "dashed";
  return (
    <li
      className={cx(
        "grid grid-cols-[minmax(0,1fr)] motion-safe:transition-[grid-template-rows,opacity] motion-safe:delay-(--duration-effects-default) motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
        confirmed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <div
        className={cx(
          "group/row relative flex min-h-0 items-start gap-4 rounded-small px-4 py-3 max-[18.75rem]:flex-wrap",
          // Only while it collapses: _Valider_'s target reaches past the row.
          confirmed && "overflow-hidden",
        )}
        style={{ anchorName: anchor } as CSSProperties}
      >
        <Link
          href={href}
          aria-label={
            pot
              ? `${view.spoken.replace(/\.$/, "")}, ${pot.spoken}.`
              : view.spoken
          }
          className={ROW_TARGET}
        />
        <span className="relative shrink-0 p-0.5" aria-hidden>
          {group ? (
            <GroupAvatar color={group.color} icon={group.icon} />
          ) : (
            <span className="block size-avatar" />
          )}
          {dashed ? (
            <span
              className={cx(
                "absolute -inset-0.5 rounded-full border-(length:--spacing-field-border) border-pencil-line motion-safe:transition-opacity motion-safe:duration-(--duration-effects-default)",
                confirmed ? "border-solid opacity-0" : "border-dashed",
              )}
            />
          ) : null}
        </span>
        <span
          aria-hidden
          // On touch the menu always shows: the words stop before it.
          className="flex min-w-0 flex-1 flex-col pt-1 pointer-coarse:pe-8 max-[18.75rem]:pe-0"
        >
          <span className="truncate text-body-large text-on-surface max-[24.375rem]:whitespace-normal">
            {line.name}
          </span>
          {pot ? (
            <span className="flex items-center gap-1 text-body-medium text-on-surface-variant">
              <Icon name="savings" size={18} className="shrink-0" />
              <span className="min-w-0 truncate max-[24.375rem]:whitespace-normal">
                {pot.text}
              </span>
            </span>
          ) : null}
          <span className="text-body-medium text-on-surface-variant">
            {view.metaStart}
            {view.icon ? (
              <Icon
                name={view.icon}
                size={18}
                className="ms-1 inline-block align-[-0.25em]"
              />
            ) : null}
            {view.metaEnd}
          </span>
        </span>
        <span className="relative flex shrink-0 flex-col items-end pt-1 max-[18.75rem]:w-full max-[18.75rem]:flex-row max-[18.75rem]:flex-wrap max-[18.75rem]:items-center max-[18.75rem]:gap-x-4 max-[18.75rem]:justify-between max-[18.75rem]:ps-15 max-[18.75rem]:pt-0">
          {/* The `more_vert` menu sits just before the amount, out of the
              row's flow, so the amount ends on the section's edge like every
              Home amount (04-layout § Alignment). With a mouse it shows on
              hover, focus and while open, over the words' end on the hovered
              row's own color; on touch it always shows. */}
          <span
            className={cx(
              "absolute end-full -top-1 z-10 me-1 isolate rounded-full transition-opacity max-[18.75rem]:start-1 max-[18.75rem]:end-auto",
              TOOLTIPS_END,
              // The mask: the page's surface plus the hovered row's own state
              // layer (current color at the hover opacity), so it reads as the row.
              "pointer-fine:bg-surface before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-full before:bg-current before:opacity-0 pointer-fine:group-hover/row:before:opacity-(--state-layer-hover)",
              "pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:focus-within:opacity-100 pointer-fine:has-[[aria-expanded=true]]:opacity-100",
            )}
          >
            <Menu items={menu} />
          </span>
          <span
            aria-hidden
            className={cx(
              "text-amount-body",
              confirmed
                ? "num-ink text-ink"
                : "num-pencil text-pencil font-(--pencil-amount-body-font-weight)",
              "motion-safe:transition-[font-variation-settings,color] motion-safe:duration-(--duration-effects-default)",
            )}
          >
            <CrossFade text={view.amount} />
          </span>
          {showValidate && view.validate ? (
            <Button
              variant="text"
              aria-label={view.validateSpoken}
              aria-haspopup="dialog"
              // Its 40px pill and 48px target centered on the 20px meta line,
              // its label on the amounts' edge.
              className="relative z-10 -my-2.5 -me-4 max-[18.75rem]:-mx-3"
              onClick={onValidate}
            >
              {HOME_COPY.validate}
            </Button>
          ) : null}
        </span>
      </div>
    </li>
  );
}
