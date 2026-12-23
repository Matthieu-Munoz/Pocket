"use client";

import Link from "next/link";
import {
  type CSSProperties,
  Fragment,
  type KeyboardEvent,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { buttonClasses } from "./button";
import { cx } from "./cx";
import { Icon } from "./icon";
import { iconButtonClasses } from "./icon-button";
import type { IconName } from "./icon-names";
import { focusOnOpen, nextMenuIndex, typeAheadIndex } from "./menu-logic";
import { PlainTooltip } from "./tooltip";
import { webSpring } from "./web-motion";

export type MenuItem = {
  /** A persistent choice, announced with its current state. */
  checked?: boolean;
  label: string;
  icon?: IconName;
  onSelect?: () => void;
  href?: string;
  /** _Supprimer_: label and icon in `error`, always last, after a divider. */
  destructive?: boolean;
  /**
   * The action writes: disabled while offline (patterns § Web: online only),
   * with the offline banner as the explanation. Otherwise a menu hides an
   * action that can't be used instead of disabling it.
   */
  writes?: boolean;
};

/**
 * A run of items, after a divider when another section comes before it;
 * `title` heads it (the line editor's _Groupe_, plan.md).
 */
export type MenuSection = { title?: string; items: readonly MenuItem[] };

/** Where a right-click (or the context-menu key) asked for the menu. */
export type MenuPointerEvent = {
  clientX: number;
  clientY: number;
  /** The row: the keyboard's context-menu key opens under it, focus returns to it. */
  currentTarget?: EventTarget | null;
  preventDefault?: () => void;
};

export type MenuHandle = {
  /** Opens the menu at the pointer, from a `contextmenu` event. */
  openAt: (event: MenuPointerEvent) => void;
};

export type MenuProps = {
  /** The items of a menu with one section (every menu before the audit round). */
  items?: readonly MenuItem[];
  /** Sections, drawn after `items`. */
  sections?: readonly MenuSection[];
  /** The trigger's accessible name; _Plus d’actions_ for `more_vert`. */
  label?: string;
  icon?: IconName;
  /**
   * A labelled menu button instead of the icon button: the icon, these
   * words (its accessible name) and `expand_more`, which turns 180° while
   * open, as on a select trigger (accounts.md § Web layout, _+ Ajouter ▾_).
   */
  text?: string;
  /** A compact labelled trigger such as Plan’s + Ligne, without the chevron. */
  compactLabel?: boolean;
  /**
   * No trigger: the menu opens only from `ref.openAt` (a one-line group's
   * row on right-click, plan.md); `label` names the menu.
   */
  contextOnly?: boolean;
  ref?: Ref<MenuHandle>;
  className?: string;
};

type Layout = {
  /** Non-empty sections, regular items only. */
  sections: { title?: string; items: MenuItem[] }[];
  /** Every destructive item, last, after one divider. */
  destructive: MenuItem[];
  /** All items in drawn order: what the arrow keys and type-ahead walk. */
  drawn: MenuItem[];
};

/**
 * The order a menu draws its items: each section's regular items, sections
 * in order, then every destructive item after the divider
 * (system-components § Menus: _Supprimer_ always last).
 */
export function menuLayout({
  items,
  sections = [],
}: Pick<MenuProps, "items" | "sections">): Layout {
  const all: readonly MenuSection[] = items
    ? [{ items }, ...sections]
    : sections;
  const drawnSections = all
    .map((s) => ({
      title: s.title,
      items: s.items.filter((i) => !i.destructive),
    }))
    .filter((s) => s.items.length > 0);
  const destructive = all.flatMap((s) => s.items.filter((i) => i.destructive));
  return {
    sections: drawnSections,
    destructive,
    drawn: [...drawnSections.flatMap((s) => s.items), ...destructive],
  };
}

/**
 * A row's right-click for a `contextOnly` menu: opens it at the pointer
 * (`open`, the menu's `openAt`), or undefined when the menu has no item to
 * show (offline, every write left out), so the browser's own menu stays
 * instead of an empty popover.
 */
export function contextMenuHandler<E extends MenuPointerEvent>(
  menu: Pick<MenuProps, "items" | "sections">,
  open: (event: E) => void,
): ((event: E) => void) | undefined {
  return menuLayout(menu).drawn.length > 0 ? open : undefined;
}

export type MenuKeyAction =
  | { kind: "move"; index: number }
  | { kind: "close"; returnFocus: boolean };

/**
 * What a key does inside an open menu whose items read `labels` in drawn
 * order: arrows, Home and End move (wrapping, across sections), a letter
 * jumps to the next label starting with it, Escape closes and returns focus
 * to what opened the menu, Tab closes and lets focus move on.
 */
export function menuKeyAction(
  key: string,
  current: number,
  labels: readonly string[],
  mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {},
): MenuKeyAction | null {
  if (key === "Escape") return { kind: "close", returnFocus: true };
  if (key === "Tab") return { kind: "close", returnFocus: false };
  const index =
    nextMenuIndex(key, current, labels.length) ??
    (mods.ctrlKey || mods.metaKey || mods.altKey
      ? null
      : typeAheadIndex(key, current, labels));
  return index === null ? null : { kind: "move", index };
}

/**
 * Its owner goes with the item it chose (a deleted operation's detail), and
 * the menu with it: its exit plays on a picture of it, inert and unread. One
 * that has closed, or never opened, leaves none.
 */
function leaveMenu(menu: HTMLElement) {
  const { opacity } = getComputedStyle(menu);
  const { left, top } = menu.getBoundingClientRect();
  if (!menu.offsetWidth || opacity === "0") return;
  const copy = menu.cloneNode(true) as HTMLElement;
  for (const el of [copy, ...copy.querySelectorAll("[id]")])
    el.removeAttribute("id");
  copy.removeAttribute("popover");
  copy.inert = true;
  copy.ariaHidden = "true";
  copy.style.cssText = `position:fixed;position-area:none;inset:auto;left:${left}px;top:${top}px;width:${menu.offsetWidth}px;margin:0;scale:none;transition:none;z-index:var(--z-dialog)`;
  document.body.append(copy);
  const exit = webSpring("exit");
  const done = () => copy.remove();
  copy
    .animate([{ opacity }, { opacity: 0 }], {
      ...exit,
      duration: exit.duration * Number(opacity),
    })
    .finished.then(done, done);
}

const EDGE = 8;

/**
 * Where a menu `size` big opens from `point` in a window `view` big: at the
 * pointer, shifted back in at the end edge, above the pointer when there is
 * no room below, never closer than 8px to an edge.
 */
export function menuPointerPosition(
  point: { x: number; y: number },
  size: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number } {
  const left = Math.max(
    EDGE,
    Math.min(point.x, view.width - size.width - EDGE),
  );
  const below = point.y + size.height <= view.height - EDGE;
  const top = below ? point.y : Math.max(EDGE, point.y - size.height);
  return { left, top };
}

/**
 * Overflow actions in a popover menu anchored to an icon button (or, with
 * `text`, a labelled tonal button), or opened at the pointer by `openAt`
 * (system-components § Menus and selects). Arrow keys, Home/End and the
 * first letter (type-ahead) move across sections; Escape closes and returns
 * focus; outside clicks close (popover="auto"). Items fade in `stagger-menu`
 * apart (`.pocket-menu`).
 */
export function Menu({
  items,
  sections,
  label = "Plus d’actions",
  icon = "more_vert",
  text,
  compactLabel,
  contextOnly = false,
  ref,
  className,
}: MenuProps) {
  const id = useId();
  const menuId = `${id}-menu`;
  const triggerId = `${id}-trigger`;
  const anchor = `--menu${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const enterOnOpen = useRef(false);
  /** Set while the menu was opened at the pointer: focus goes back there. */
  const returnTo = useRef<HTMLElement | null>(null);
  const atPointer = useRef(false);
  const [open, setOpen] = useState(false);
  const online = useOnline();

  const layout = menuLayout({ items, sections });
  const labels = layout.drawn.map((i) => i.label);

  const menuItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"],[role="menuitemcheckbox"]',
      ) ?? [],
    );

  useLayoutEffect(() => {
    const menu = menuRef.current;
    return () => {
      if (menu) leaveMenu(menu);
    };
  }, []);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const onBeforeToggle = (event: Event) => {
      // Opened from the trigger: back under it.
      if ((event as ToggleEvent).newState !== "open" || atPointer.current)
        return;
      delete menu.dataset.at;
      menu.style.removeProperty("left");
      menu.style.removeProperty("top");
      returnTo.current = null;
    };
    const onToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === "open";
      setOpen(isOpen);
      if (isOpen) menuItems()[0]?.focus(focusOnOpen(enterOnOpen.current));
      enterOnOpen.current = false;
      atPointer.current = false;
    };
    menu.addEventListener("beforetoggle", onBeforeToggle);
    menu.addEventListener("toggle", onToggle);
    return () => {
      menu.removeEventListener("beforetoggle", onBeforeToggle);
      menu.removeEventListener("toggle", onToggle);
    };
  });

  useImperativeHandle(ref, () => ({
    openAt(event) {
      const menu = menuRef.current;
      // Nothing to show: the browser's own menu stays.
      if (!menu || layout.drawn.length === 0) return;
      event.preventDefault?.();
      const target =
        event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      let { clientX: x, clientY: y } = event;
      // The context-menu key (or Shift+F10) gives no pointer: under the row.
      if (x === 0 && y === 0 && target) {
        const box = target.getBoundingClientRect();
        x = box.left;
        y = box.bottom;
      }
      if (menu.matches(":popover-open")) menu.hidePopover();
      returnTo.current =
        target ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      atPointer.current = true;
      enterOnOpen.current = true;
      menu.dataset.at = "pointer";
      menu.style.left = `${x}px`;
      menu.style.top = `${y}px`;
      menu.showPopover();
      // offsetWidth/Height: the size before the opening scale.
      const at = menuPointerPosition(
        { x, y },
        { width: menu.offsetWidth, height: menu.offsetHeight },
        {
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        },
      );
      menu.style.left = `${at.left}px`;
      menu.style.top = `${at.top}px`;
    },
  }));

  /** Back to the row that opened it at the pointer, else to the trigger. */
  const returnFocus = () =>
    (returnTo.current ?? triggerRef.current)?.focus({
      focusVisible: false,
    } as FocusOptions);

  const hide = () => {
    const menu = menuRef.current;
    if (menu?.matches(":popover-open")) menu.hidePopover();
  };

  const close = () => {
    hide();
    returnFocus();
  };

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") enterOnOpen.current = true;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (open) menuItems()[0]?.focus();
      else {
        enterOnOpen.current = true;
        menuRef.current?.showPopover();
      }
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const all = menuItems();
    const current = all.indexOf(document.activeElement as HTMLElement);
    const action = menuKeyAction(event.key, current, labels, event);
    if (!action) return;
    if (action.kind === "move") {
      event.preventDefault();
      all[action.index]?.focus();
    } else if (action.returnFocus) {
      event.preventDefault();
      close();
    } else {
      hide();
    }
  };

  const renderItem = (item: MenuItem) => {
    const blocked = Boolean(item.writes) && !online;
    const classes = cx(
      "state-layer flex h-menu-item-dense w-full items-center gap-3 rounded-small px-3 text-start text-label-large outline-none focus-visible:outline-none focus-visible:before:opacity-(--state-layer-focus) pointer-coarse:h-touch-target",
      blocked
        ? "text-on-surface/38"
        : item.destructive
          ? "text-error"
          : "text-on-surface",
    );
    const index = layout.drawn.indexOf(item);
    const style = { "--i": index } as CSSProperties;
    const key = `${index}-${item.label}`;
    const content = (
      <>
        {item.icon ? (
          <Icon
            name={item.icon}
            size={20}
            className={
              blocked
                ? undefined
                : item.destructive
                  ? "text-error"
                  : "text-on-surface-variant"
            }
          />
        ) : null}
        {item.label}
      </>
    );
    return item.href ? (
      <Link
        key={key}
        href={item.href}
        role="menuitem"
        tabIndex={-1}
        className={classes}
        style={style}
        onClick={hide}
        onPointerMove={(e) => e.currentTarget.focus()}
      >
        {content}
      </Link>
    ) : (
      <button
        key={key}
        type="button"
        {...(item.checked === undefined
          ? { role: "menuitem" as const }
          : {
              role: "menuitemcheckbox" as const,
              "aria-checked": item.checked,
            })}
        tabIndex={-1}
        aria-disabled={blocked || undefined}
        className={classes}
        style={style}
        onClick={() => {
          if (blocked) return;
          close();
          item.onSelect?.();
        }}
        onPointerMove={(e) => e.currentTarget.focus()}
      >
        {content}
      </button>
    );
  };

  return (
    <>
      {contextOnly ? null : (
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          aria-label={text && !compactLabel ? undefined : label}
          aria-haspopup="menu"
          aria-expanded={open}
          popoverTarget={menuId}
          onKeyDown={onTriggerKeyDown}
          className={
            text
              ? buttonClasses({ variant: "tonal", className })
              : iconButtonClasses("standard", className)
          }
          style={{ anchorName: anchor } as CSSProperties}
        >
          {text ? (
            <>
              <Icon name={icon} size={20} />
              {compactLabel ? (
                <span className="max-slim:hidden">{text}</span>
              ) : (
                text
              )}
              {compactLabel ? null : (
                <Icon
                  name="expand_more"
                  size={20}
                  className={cx(
                    "motion-safe:transition-transform motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-spatial-fast",
                    open && "rotate-180",
                  )}
                />
              )}
            </>
          ) : (
            <>
              <Icon name={icon} />
              <PlainTooltip label={label} />
            </>
          )}
        </button>
      )}
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        role="menu"
        aria-label={contextOnly ? label : undefined}
        aria-labelledby={contextOnly ? undefined : triggerId}
        onKeyDown={onMenuKeyDown}
        className="pocket-menu min-w-menu-min-width max-w-menu-max-width rounded-medium bg-surface-container p-1 text-on-surface shadow-level2"
        style={{ positionAnchor: anchor } as CSSProperties}
      >
        {layout.sections.map((section, i) => (
          <Fragment key={`${section.title ?? ""}:${section.items[0]?.label}`}>
            {i > 0 ? <hr className="my-1 border-divider" /> : null}
            {section.title ? (
              // biome-ignore lint/a11y/useSemanticElements: a group of menu items (ARIA menu pattern), not form fields
              <div role="group" aria-label={section.title}>
                <div
                  aria-hidden
                  className="flex h-8 items-end px-3 pb-1 text-on-surface-variant text-title-small"
                >
                  {section.title}
                </div>
                {section.items.map(renderItem)}
              </div>
            ) : (
              section.items.map(renderItem)
            )}
          </Fragment>
        ))}
        {layout.destructive.length > 0 && layout.sections.length > 0 ? (
          <hr className="my-1 border-divider" />
        ) : null}
        {layout.destructive.map(renderItem)}
      </div>
    </>
  );
}
