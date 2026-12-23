"use client";

import { ADD_NONAME_COPY, NARROW_NBSP } from "@pocket/shared";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { OverTag } from "@/ui/pocket/line-bar";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import type { MenuHandle } from "@/ui/system/menu";
import { SearchField } from "@/ui/system/search-field";
import { webSpring } from "@/ui/system/web-motion";
import { AvatarEmojiPicker, EmojiPicker } from "./emoji-picker";
import { nextActive, type WhatRow } from "./what-rows";

/** 09-content § Add: screen 2's title and its search field. */
export const WHAT_LABEL = `C’était quoi${NARROW_NBSP}?`;

/**
 * Wraps an async action so a second call while the first is in flight does
 * nothing: a double tap on a row, or a tap while Enter fires, saves once
 * (quick add, Review focus 3).
 */
export function oneAtATime<A extends unknown[]>(
  action: (...args: A) => Promise<void>,
): (...args: A) => Promise<void> {
  let busy = false;
  return async (...args: A) => {
    if (busy) return;
    busy = true;
    try {
      await action(...args);
    } finally {
      busy = false;
    }
  };
}

/**
 * _C’était quoi ?_ (add.md § Screen 2, § Web layout): the search, a
 * combobox whose listbox holds the rows; ↑/↓ move the highlight
 * (`aria-activedescendant`), Enter picks it, a click picks a row. A pick
 * saves (new operations) or selects (`selectedKey`, edit mode): the caller
 * decides. Named rows carry the emoji button, _Créer « … »_ also _Ligne…_;
 * these sit in a column beside the listbox, which holds options only.
 * _Sans nom, hors plan_'s avatar is its emoji button (D14.7), laid over the
 * avatar's place in the row's grid row. _Toutes les lignes_ follows.
 */
export function WhatList({
  id,
  rows,
  query,
  onQuery,
  active,
  onActive,
  selectedKey,
  onPick,
  onEmoji,
  recentEmojis = [],
  onLine,
  onAllLines,
  showAllLines,
  disabled = false,
  inputRef,
}: {
  id: string;
  rows: readonly WhatRow[];
  query: string;
  onQuery: (query: string) => void;
  /** The highlighted row's index. */
  active: number;
  onActive: (index: number) => void;
  /** Edit mode: the row chosen; null when a pick saves. */
  selectedKey: string | null;
  onPick: (row: WhatRow) => void;
  onEmoji: (row: WhatRow, emoji: string | null) => void;
  /** The emoji picker's _Récents_, newest first. */
  recentEmojis?: readonly string[];
  /**
   * _Ligne…_: on _Créer « … »_ a button; on a known name behind its menu
   * (right click, the context-menu key) and in its emoji picker (LG-14).
   */
  onLine: (row: WhatRow) => void;
  onAllLines: () => void;
  showAllLines: boolean;
  /** Saving, or offline: nothing can be picked. */
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement | null>;
}) {
  // The highlight shows while the search has focus (where Enter picks it).
  const [focused, setFocused] = useState(false);
  const listId = `${id}-list`;
  const rowId = (i: number) => `${id}-row-${i}`;
  const at = Math.min(Math.max(active, 0), rows.length - 1);
  const pick = (row: WhatRow | undefined) => {
    if (row && !disabled) onPick(row);
  };

  // Each letter fades the new rows in. One that leaves is gone at once, and
  // those that stay take their place at once: a press here saves, so nothing
  // moves under it and nothing old is drawn over it.
  const grid = useRef<HTMLDivElement>(null);
  const seen = useRef<ReadonlySet<Element> | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the rows drawn
  useLayoutEffect(() => {
    const drawn = new Set<Element>(
      grid.current?.querySelectorAll('[role="option"], [data-row-side]'),
    );
    if (seen.current)
      for (const row of drawn)
        if (!seen.current.has(row))
          row.animate([{ opacity: 0 }, {}], webSpring("effects-default"));
    seen.current = drawn;
  }, [rows]);

  const menus = useRef(new Map<string, MenuHandle>());
  /** The row's menu at the pointer; a row without one keeps the browser's. */
  const openMenu = (row: WhatRow, event: MouseEvent) => {
    const menu = disabled ? undefined : menus.current.get(row.key);
    menu?.openAt({
      clientX: event.clientX,
      clientY: event.clientY,
      preventDefault: () => event.preventDefault(),
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    // The highlighted row's menu, under it: the row itself never has focus.
    if (
      event.key === "ContextMenu" ||
      (event.key === "F10" && event.shiftKey)
    ) {
      const row = rows[at];
      const menu = row && !disabled ? menus.current.get(row.key) : undefined;
      const box = document.getElementById(rowId(at))?.getBoundingClientRect();
      if (!menu || !box) return;
      event.preventDefault();
      menu.openAt({ clientX: box.left, clientY: box.bottom });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      pick(rows[at]);
      return;
    }
    const next = nextActive(event.key, at, rows.length);
    if (next === null) return;
    event.preventDefault();
    onActive(next);
    document.getElementById(rowId(next))?.scrollIntoView({ block: "nearest" });
  };

  // Three columns on shared rows (subgrid): the options, _Ligne…_, the
  // emoji. A row takes the columns its own buttons leave, so its trailing
  // ends on the field's edge or on its own button (WT6a).
  const span = { gridRow: `1 / span ${rows.length}` } as CSSProperties;
  const buttons = (row: WhatRow) =>
    row.key === "create" ? 2 : row.named ? 1 : 0;
  const none = rows.findIndex((row) => row.key === "none");
  const noneRow = rows[none];

  return (
    <div className="flex flex-col gap-2">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: only listens for the field's focus */}
      <div onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        <SearchField
          label={WHAT_LABEL}
          value={query}
          onChange={onQuery}
          onClear={() => onQuery("")}
          combobox={{ listId, activeId: rows.length > 0 ? rowId(at) : null }}
          onKeyDown={onKeyDown}
          inputRef={inputRef}
        />
      </div>
      <div
        ref={grid}
        className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-stretch"
        style={{ gridTemplateRows: `repeat(${rows.length}, auto)` }}
      >
        <div
          id={listId}
          role="listbox"
          aria-label={WHAT_LABEL}
          className="col-span-3 col-start-1 grid grid-cols-subgrid grid-rows-subgrid"
          style={span}
        >
          {rows.map((row, i) => {
            const selected =
              selectedKey === null ? i === at : row.key === selectedKey;
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents: keys are the search field's (aria-activedescendant, APG combobox)
              // biome-ignore lint/a11y/useFocusableInteractive: the field holds focus; options are aria-activedescendant targets
              <div
                key={row.key}
                id={rowId(i)}
                role="option"
                aria-selected={selected}
                aria-disabled={disabled || undefined}
                data-active={(focused && i === at) || undefined}
                onClick={() => pick(row)}
                onContextMenu={(event) => openMenu(row, event)}
                className={cx(
                  "state-layer flex min-h-14 cursor-pointer items-center gap-3 rounded-medium px-2 py-1 text-start transition-colors duration-(--duration-effects-default) ease-effects-default",
                  ["col-span-3", "col-span-2", "col-span-1"][buttons(row)],
                  // A phone at 200 % zoom: the figure goes under the name.
                  "max-narrow:flex-wrap max-narrow:gap-x-2 max-narrow:gap-y-0",
                  "data-active:before:opacity-(--state-layer-focus)",
                  selectedKey !== null &&
                    selected &&
                    "bg-secondary-container text-on-secondary-container",
                  disabled && "cursor-default opacity-38",
                )}
              >
                {/* Seen once, said once: the visible parts are hidden from
                    the tree and the row's sentence is read instead. */}
                {row.key === "none" ? (
                  // The emoji button lies here (D14.7), drawn after the list.
                  <span aria-hidden className="size-avatar shrink-0" />
                ) : (
                  <span aria-hidden className="contents max-narrow:hidden">
                    <RowAvatarView avatar={row.avatar} size="row" />
                  </span>
                )}
                <span
                  aria-hidden
                  className={cx(
                    "flex min-w-0 flex-1 flex-col",
                    // Sans nom keeps its button beside the words.
                    row.key !== "none" && "max-narrow:basis-full",
                  )}
                >
                  <span className="text-body-large text-on-surface">
                    {row.title}
                  </span>
                  {row.subtitle ? (
                    <span className="text-body-medium text-on-surface-variant">
                      {row.subtitle}
                    </span>
                  ) : null}
                </span>
                {row.trailing?.over ? (
                  // Over its plan: the overspend tag, the swatch then
                  // _20 € de plus_ (round 2, item 7).
                  <span aria-hidden className="shrink-0">
                    <OverTag swatch>{row.trailing.text}</OverTag>
                  </span>
                ) : row.trailing ? (
                  <span
                    aria-hidden
                    className={cx(
                      "shrink-0 text-body-medium tabular",
                      row.trailing.pencil
                        ? "num-pencil text-pencil"
                        : "text-on-surface-variant",
                    )}
                  >
                    {row.trailing.text}
                  </span>
                ) : null}
                <span className="sr-only">{row.spoken}</span>
              </div>
            );
          })}
        </div>
        {rows.map((row, i) =>
          buttons(row) ? (
            <div
              key={row.key}
              data-row-side=""
              style={{ gridRow: i + 1 }}
              className={cx(
                "flex items-center gap-1 ps-1 max-compact-small:flex-col",
                buttons(row) === 2 ? "col-span-2 col-start-2" : "col-start-3",
              )}
            >
              {row.key === "create" ? (
                <Button
                  variant="text"
                  disabled={disabled}
                  aria-haspopup="dialog"
                  onClick={() => onLine(row)}
                >
                  Ligne…
                </Button>
              ) : null}
              {row.named ? (
                <EmojiPicker
                  rowTitle={row.title}
                  value={row.emoji}
                  recent={recentEmojis}
                  disabled={disabled}
                  onChange={(emoji) => onEmoji(row, emoji)}
                  onLine={showAllLines ? () => onLine(row) : undefined}
                  menuRef={(menu) => {
                    if (menu) menus.current.set(row.key, menu);
                    else menus.current.delete(row.key);
                  }}
                />
              ) : null}
            </div>
          ) : null,
        )}
        {noneRow ? (
          <div
            style={{ gridRow: none + 1 }}
            className="col-start-1 flex items-center justify-self-start ps-1"
          >
            <AvatarEmojiPicker
              label={ADD_NONAME_COPY.emojiButton}
              title={ADD_NONAME_COPY.emojiTitle}
              supporting={ADD_NONAME_COPY.emojiSupporting}
              value={noneRow.emoji}
              recent={recentEmojis}
              disabled={disabled}
              onChange={(emoji) => onEmoji(noneRow, emoji)}
            />
          </div>
        ) : null}
      </div>
      {showAllLines ? (
        <Button
          flush="start"
          variant="text"
          aria-haspopup="dialog"
          disabled={disabled}
          className="self-start"
          onClick={onAllLines}
        >
          Toutes les lignes
        </Button>
      ) : null}
    </div>
  );
}
