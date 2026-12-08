"use client";

import Link from "next/link";
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import { iconButtonClasses } from "./icon-button";
import type { IconName } from "./icon-names";
import { nextMenuIndex } from "./menu-logic";

export type MenuItem = {
  label: string;
  icon?: IconName;
  onSelect?: () => void;
  href?: string;
  /** _Supprimer_: label and icon in `error`, always last, after a divider. */
  destructive?: boolean;
};

export type MenuProps = {
  items: readonly MenuItem[];
  /** The trigger's accessible name; _Plus d’actions_ for `more_vert`. */
  label?: string;
  icon?: IconName;
  className?: string;
};

/**
 * Overflow actions in a popover menu anchored to an icon button
 * (system-components § Menus and selects). Arrow keys, Home/End move;
 * Escape and outside clicks close (popover="auto").
 */
export function Menu({
  items,
  label = "Plus d’actions",
  icon = "more_vert",
  className,
}: MenuProps) {
  const id = useId();
  const menuId = `${id}-menu`;
  const triggerId = `${id}-trigger`;
  const anchor = `--menu${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const enterOnOpen = useRef(false);
  const [open, setOpen] = useState(false);

  const regular = items.filter((i) => !i.destructive);
  const destructive = items.filter((i) => i.destructive);

  const menuItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const onToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === "open";
      setOpen(isOpen);
      if (isOpen && enterOnOpen.current) menuItems()[0]?.focus();
      enterOnOpen.current = false;
    };
    menu.addEventListener("toggle", onToggle);
    return () => menu.removeEventListener("toggle", onToggle);
  });

  const close = () => {
    menuRef.current?.hidePopover();
    triggerRef.current?.focus({ focusVisible: false } as FocusOptions);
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
    const next = nextMenuIndex(event.key, current, all.length);
    if (next !== null) {
      event.preventDefault();
      all[next]?.focus();
    } else if (event.key === "Tab") {
      menuRef.current?.hidePopover();
    }
  };

  const renderItem = (item: MenuItem) => {
    const classes = cx(
      "state-layer flex h-menu-item-dense w-full items-center gap-3 rounded-small px-3 text-start text-label-large outline-none focus-visible:outline-none focus-visible:before:opacity-(--state-layer-focus) pointer-coarse:h-touch-target",
      item.destructive ? "text-error" : "text-on-surface",
    );
    const content = (
      <>
        {item.icon ? (
          <Icon
            name={item.icon}
            size={20}
            className={
              item.destructive ? "text-error" : "text-on-surface-variant"
            }
          />
        ) : null}
        {item.label}
      </>
    );
    return item.href ? (
      <Link
        key={item.label}
        href={item.href}
        role="menuitem"
        tabIndex={-1}
        className={classes}
        onClick={() => menuRef.current?.hidePopover()}
        onPointerMove={(e) => e.currentTarget.focus()}
      >
        {content}
      </Link>
    ) : (
      <button
        key={item.label}
        type="button"
        role="menuitem"
        tabIndex={-1}
        className={classes}
        onClick={() => {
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
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        popoverTarget={menuId}
        onKeyDown={onTriggerKeyDown}
        className={iconButtonClasses("standard", className)}
        style={{ anchorName: anchor } as CSSProperties}
      >
        <Icon name={icon} />
      </button>
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        role="menu"
        aria-labelledby={triggerId}
        onKeyDown={onMenuKeyDown}
        className="pocket-menu min-w-menu-min-width max-w-menu-max-width rounded-medium bg-surface-container p-1 text-on-surface shadow-level2"
        style={{ positionAnchor: anchor } as CSSProperties}
      >
        {regular.map(renderItem)}
        {destructive.length > 0 && regular.length > 0 ? (
          <hr className="my-1 border-divider" />
        ) : null}
        {destructive.map(renderItem)}
      </div>
    </>
  );
}
