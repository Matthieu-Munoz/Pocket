import {
  formatMoney,
  type Group,
  type PlanBar,
  type PlanCluster,
  type PlanSection,
} from "@pocket/shared";
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { ASKS_ITSELF } from "@/ui/pocket/leave-guard-logic";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

/** A press the page answers itself; any other is the browser's (a new tab). */
export const plainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

export function BudgetBar({
  group,
  icon,
  name,
  spoken,
  hint,
  amount,
  ratio,
  outline,
  href,
  onClick,
  ...button
}: {
  group: Group;
  /** A line's icon (`lineIcon`); a group's own bar draws the group's. */
  icon?: string;
  name: string;
  spoken?: string;
  hint?: string;
  amount: number;
  ratio: number;
  outline?: boolean;
  /** What it opens has an address: a link, whose plain press is `onClick`. */
  href?: string;
} & ComponentPropsWithRef<"button">) {
  const expanded = button["aria-expanded"];
  const content = (
    <>
      {outline ? null : <span className="obj-level" {...levelFill(ratio)} />}
      <Icon
        name={iconOf(icon ?? group.icon)}
        className="[--icon-size:1.375rem]!"
      />
      {/* The name wraps by words, whole, its hint after it (nothing is
          cut at 200 % zoom). */}
      <span className="flex min-w-0 flex-1 basis-20 flex-wrap items-baseline gap-x-2 text-object-name font-[550]">
        <span className="min-w-0 wrap-break-word">{name}</span>
        {hint ? (
          <small className="text-object-detail font-normal text-pencil">
            {hint}
          </small>
        ) : null}
      </span>
      <span className="num-pencil ms-auto text-amount-body font-semibold max-narrow:whitespace-normal max-narrow:wrap-break-word">
        {ownChangeNow() ? (
          formatMoney(amount)
        ) : (
          <CrossFade text={formatMoney(amount)} quiet />
        )}
      </span>
      {expanded !== undefined ? (
        <Icon
          name="expand_more"
          size={20}
          className={cx(
            "-mx-1.5 motion-safe:transition-transform motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
            expanded && "rotate-180",
          )}
        />
      ) : null}
    </>
  );
  // One look and one set of props; only the element differs.
  const Bar = (href ? "a" : "button") as "button";
  return (
    <Bar
      {...(href ? { href, ...ASKS_ITSELF } : { type: "button" })}
      {...button}
      onClick={
        href
          ? (event) => {
              if (!plainClick(event)) return;
              event.preventDefault();
              onClick?.(event);
            }
          : onClick
      }
      style={groupVars(group.color)}
      className="obj-bar plan-bar flex w-full flex-wrap items-center gap-x-2.75 px-3 py-1 text-start"
      data-track={!outline || undefined}
      data-outline={outline || undefined}
    >
      {spoken ? <Spoken name={spoken}>{content}</Spoken> : content}
    </Bar>
  );
}

export const clusterId = (section: PlanSection, cluster: PlanCluster) =>
  `${section.kind}-${cluster.group.id}`;
export function BudgetSection({
  section,
  expanded,
  toggle,
  renderRow,
  onGroupMenu,
  onAdd,
}: {
  section: PlanSection;
  expanded: Set<string>;
  toggle: (key: string) => void;
  renderRow: (bar: PlanBar, group: Group) => ReactNode;
  /** A folded group's right click or context-menu key. */
  onGroupMenu?: (group: Group, event: MouseEvent<HTMLElement>) => void;
  onAdd: () => void;
}) {
  const id = `bande-${section.kind}`;
  const empty = !section.clusters.length;
  return (
    <section aria-labelledby={id} className="mt-4.5 first-of-type:mt-5.5">
      <div className="mb-0.5 flex min-h-10 flex-wrap items-center justify-between gap-x-3">
        <h2
          id={id}
          tabIndex={-1}
          className="plan-heading scroll-mt-17 medium:scroll-mt-4"
        >
          {section.title}
        </h2>
        {empty ? null : (
          <span className="num-pencil text-object-section-title text-pencil">
            {ownChangeNow() ? (
              formatMoney(section.total)
            ) : (
              <CrossFade text={formatMoney(section.total)} quiet />
            )}
          </span>
        )}
      </div>
      {empty ? (
        <button
          type="button"
          className="flex min-h-spending-bar w-full items-center gap-3 rounded-small border border-dashed border-pencil-line px-3 text-start font-medium text-pencil"
          onClick={onAdd}
        >
          <Icon name="add" className="text-primary" />
          {section.emptyLabel}
        </button>
      ) : null}
      <div className="grid gap-spending-bar-gap">
        {section.clusters.map((cluster) => {
          const { group, rows, foldable } = cluster,
            key = clusterId(section, cluster),
            open = expanded.has(key);
          const list = (
            <div
              role="listbox"
              aria-label={group.name}
              className="plan-cluster grid gap-0.5"
            >
              {rows.map((row) => renderRow(row, group))}
            </div>
          );
          return (
            <div key={key} className="min-w-0">
              {foldable ? (
                <>
                  <BudgetBar
                    group={group}
                    name={group.name}
                    hint={`${rows.length} lignes`}
                    amount={cluster.total}
                    ratio={cluster.ratio}
                    aria-expanded={open}
                    aria-controls={key}
                    onClick={() => toggle(key)}
                    onContextMenu={
                      onGroupMenu && ((event) => onGroupMenu(group, event))
                    }
                  />
                  <div
                    id={key}
                    inert={!open}
                    className={cx(
                      "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
                      open
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0",
                    )}
                  >
                    <div className="min-h-0 overflow-clip">
                      <div className="ps-4.5 pt-0.5">{list}</div>
                    </div>
                  </div>
                </>
              ) : (
                list
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
