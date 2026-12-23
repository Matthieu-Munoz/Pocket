import {
  formatMoney,
  type Group,
  type PlanBar,
  type PlanCluster,
  type PlanSection,
} from "@pocket/shared";
import {
  type ComponentPropsWithRef,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import { groupVars, iconOf, levelFill } from "@/ui/objects/look";
import {
  dockClearance,
  revealBy,
  revealMargin,
} from "@/ui/objects/spending-bar-reveal";
import { Spoken } from "@/ui/objects/spoken";
import { ASKS_ITSELF } from "@/ui/pocket/leave-guard-logic";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { BarFill } from "@/ui/system/bar-fill";
import { CrossFade } from "@/ui/system/cross-fade";
import { Chevron, DisclosurePanel } from "@/ui/system/disclosure";
import { Icon } from "@/ui/system/icon";
import { reducedMotion, settled } from "@/ui/system/web-motion";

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
  scope = "",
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
  /** What its amount is of (the month): another one's level is at rest. */
  scope?: string;
  /** What it opens has an address: a link, whose plain press is `onClick`. */
  href?: string;
} & ComponentPropsWithRef<"button">) {
  const expanded = button["aria-expanded"];
  const content = (
    <>
      {outline ? null : (
        <BarFill key={scope} big className="obj-level" {...levelFill(ratio)} />
      )}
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
        <Chevron open={expanded === true} className="-mx-1.5" />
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

/**
 * Once the group `bar` opened has its height, the page scrolls just enough
 * for its lines to clear the floating dock, as Home's lines do
 * (home.lines.reveal-above-the-dock); at once under reduced motion.
 */
function showOpened(bar: HTMLElement, panel: HTMLElement) {
  let live = true;
  void settled(panel).then(() => {
    if (!live) return;
    const by = revealBy({
      top: bar.getBoundingClientRect().top,
      bottom: panel.getBoundingClientRect().bottom,
      viewHeight: document.documentElement.clientHeight,
      clearance: dockClearance(),
      margin: revealMargin(),
    });
    if (by > 0)
      window.scrollBy({
        top: by,
        behavior: reducedMotion() ? "instant" : "smooth",
      });
  });
  return () => {
    live = false;
  };
}

/** A group's bar, folded over its lines (plan.expand.open-or-collapse-a-group). */
function FoldedGroup({
  id,
  cluster,
  scope,
  open,
  onToggle,
  onContextMenu,
  children,
}: {
  id: string;
  cluster: PlanCluster;
  scope: string;
  open: boolean;
  onToggle: () => void;
  onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
  children: ReactNode;
}) {
  const bar = useRef<HTMLButtonElement>(null);
  /** Pressed, not open from before: only that brings it into view. */
  const pressed = useRef(false);
  useEffect(() => {
    const panel = document.getElementById(id);
    if (!open || !pressed.current || !bar.current || !panel) return;
    pressed.current = false;
    return showOpened(bar.current, panel);
  }, [open, id]);
  return (
    <>
      <BudgetBar
        ref={bar}
        group={cluster.group}
        name={cluster.group.name}
        hint={`${cluster.rows.length} lignes`}
        amount={cluster.total}
        ratio={cluster.ratio}
        scope={scope}
        id={`${id}-bar`}
        data-row=""
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          pressed.current = !open;
          onToggle();
        }}
        onContextMenu={onContextMenu}
      />
      <DisclosurePanel id={id} open={open}>
        <div className="ps-4.5 pt-0.5">{children}</div>
      </DisclosurePanel>
    </>
  );
}

export function BudgetSection({
  section,
  scope,
  expanded,
  toggle,
  renderRow,
  onGroupMenu,
  onAdd,
}: {
  section: PlanSection;
  /** The month shown. */
  scope: string;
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
          data-row=""
          className="flex min-h-spending-bar w-full items-center gap-3 rounded-small border border-dashed border-pencil-line px-3 text-start font-medium text-pencil"
          onClick={onAdd}
        >
          <Icon name="add" className="text-primary" />
          {section.emptyLabel}
        </button>
      ) : null}
      <div data-moves="" className="grid gap-spending-bar-gap">
        {section.clusters.map((cluster) => {
          const { group, rows, foldable } = cluster,
            key = clusterId(section, cluster),
            open = expanded.has(key);
          const list = (
            <div
              role="listbox"
              aria-label={group.name}
              data-moves=""
              className="plan-cluster grid gap-0.5"
            >
              {rows.map((row) => renderRow(row, group))}
            </div>
          );
          return (
            <div key={key} className="plan-group min-w-0">
              {foldable ? (
                <FoldedGroup
                  id={key}
                  cluster={cluster}
                  scope={scope}
                  open={open}
                  onToggle={() => toggle(key)}
                  onContextMenu={
                    onGroupMenu && ((event) => onGroupMenu(group, event))
                  }
                >
                  {list}
                </FoldedGroup>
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
