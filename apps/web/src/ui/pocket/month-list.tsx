"use client";

import type { MonthKey } from "@pocket/shared";
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cx } from "@/ui/system/cx";
import { closedBy } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { listboxMove } from "@/ui/system/listbox";
import { typeAheadIndex } from "@/ui/system/menu-logic";
import type { MonthListRow } from "./month-list-logic";
import { HIGHLIGHTED } from "./month-parts";

export type MonthListProps = {
  open: boolean;
  /** Escape, a scrim click, _Fermer_, or a choice. */
  onClose: () => void;
  /** _Choisir un mois_ from the month switcher; the field's label otherwise. */
  title: string;
  rows: MonthListRow[];
  onSelect: (month: MonthKey) => void;
  /** _Revenir à ce mois-ci_, pinned above the rows (month switcher, away from the current month). */
  onBack?: () => void;
  /** The trigger's CSS anchor name: medium and up, the list sits under it. */
  anchor?: string;
};

/**
 * The month list (system-components § Date and time pickers): a listbox of
 * budget months, newest first, opened scrolled to the selected month. A
 * `<dialog>` opened with `showModal()`: a bottom sheet at compact, a listbox
 * under its trigger from medium (`.pocket-picker`). Keys follow the
 * `aria-activedescendant` pattern: arrows, Home, End, PageUp, PageDown,
 * type-ahead, Enter or Space to choose.
 */
export function MonthList({
  open,
  onClose,
  title,
  rows,
  onSelect,
  onBack,
  anchor,
}: MonthListProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const baseId = useId();
  const optionId = (i: number) => `${baseId}-${i}`;
  const selectedIndex = Math.max(
    0,
    rows.findIndex((r) => r.selected),
  );
  const [active, setActive] = useState(selectedIndex);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setActive(selectedIndex);
      listRef.current?.removeAttribute("data-pointed");
      dialog.showModal();
      listRef.current?.focus();
      document
        .getElementById(`${baseId}-${selectedIndex}`)
        ?.scrollIntoView({ block: "center" });
    }
    if (!open && dialog.open) dialog.close();
  }, [open, selectedIndex, baseId]);

  const moveTo = (i: number) => {
    setActive(i);
    document.getElementById(optionId(i))?.scrollIntoView({ block: "nearest" });
  };

  const choose = (row: MonthListRow | undefined) => {
    if (!row || row.disabled) return;
    ref.current?.close();
    onSelect(row.month);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(rows[active]);
      return;
    }
    const next = listboxMove(e.key, active, rows.length);
    if (next !== null) {
      e.preventDefault();
      moveTo(next);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typed = typeAheadIndex(
      e.key,
      active,
      rows.map((r) => r.title),
    );
    if (typed !== null) moveTo(typed);
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is the scrim's; Escape closes from the keyboard
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={closedBy(onClose)}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="pocket-picker"
      style={anchor ? ({ positionAnchor: anchor } as CSSProperties) : undefined}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex h-12 shrink-0 items-center justify-center medium:hidden">
          <span
            aria-hidden
            className="h-drag-handle-height w-drag-handle-width rounded-full bg-on-surface-variant"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 ps-6 pe-3 pb-2 medium:sr-only">
          <h2
            id={titleId}
            className="flex-1 text-headline-small text-on-surface"
          >
            {title}
          </h2>
          <IconButton
            icon="close"
            label="Fermer"
            onClick={() => ref.current?.close()}
          />
        </div>
        {onBack ? (
          <button
            type="button"
            onClick={() => {
              ref.current?.close();
              onBack();
            }}
            className="state-layer focus-inset flex min-h-list-one-line shrink-0 items-center gap-3 px-4 text-label-large text-primary medium:mx-1 medium:mt-1 medium:min-h-menu-item-dense medium:rounded-small medium:px-3 pointer-coarse:min-h-touch-target"
          >
            <Icon name="today" />
            Revenir à ce mois-ci
          </button>
        ) : null}
        <div
          ref={listRef}
          role="listbox"
          tabIndex={0}
          aria-labelledby={titleId}
          aria-activedescendant={rows.length ? optionId(active) : undefined}
          onKeyDown={onKeyDown}
          className="group/listbox min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 outline-none medium:p-1"
        >
          {rows.map((row, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: keys are the listbox's (aria-activedescendant)
            // biome-ignore lint/a11y/useFocusableInteractive: the listbox holds focus; options are aria-activedescendant targets
            <div
              key={row.month}
              id={optionId(i)}
              role="option"
              aria-selected={row.selected}
              aria-disabled={row.disabled || undefined}
              aria-label={row.spoken}
              data-active={i === active ? "" : undefined}
              onClick={() => choose(row)}
              onPointerMove={(e) => {
                if (e.pointerType === "touch" || (!e.movementX && !e.movementY))
                  return;
                listRef.current?.setAttribute("data-pointed", "");
                if (!row.disabled && i !== active) setActive(i);
              }}
              className={cx(
                "state-layer flex min-h-list-two-line cursor-default items-center gap-3 px-4 py-2 medium:mx-0 medium:min-h-menu-item-dense medium:rounded-small medium:px-3 pointer-coarse:min-h-touch-target",
                "group-focus-visible/listbox:data-active:before:opacity-(--state-layer-focus)",
                (row.margin || row.spending) && "flex-wrap gap-y-1",
                row.selected
                  ? "bg-secondary-container text-on-secondary-container"
                  : "text-on-surface",
                row.disabled && "text-on-surface/38",
              )}
            >
              <span
                className={cx(
                  "flex min-w-0 flex-1 flex-col",
                  (row.margin || row.spending) && "basis-24 wrap-anywhere",
                )}
              >
                <span className="text-body-large">
                  {/* The current month keeps the highlighter fill; a future
                      one is in pencil (bars spec § Month states). */}
                  <span
                    className={cx(
                      row.isCurrent && HIGHLIGHTED,
                      // On the selected fill the slant stays, the colour is the row's.
                      row.isFuture &&
                        (row.selected || row.disabled
                          ? "[font-variation-settings:var(--pencil-font-variation-settings)]"
                          : "month-pencil"),
                    )}
                  >
                    {row.title}
                  </span>
                </span>
                {row.range ? (
                  <span
                    className={cx(
                      "text-body-small",
                      row.disabled
                        ? "text-on-surface/38"
                        : row.selected
                          ? "text-on-secondary-container"
                          : "text-on-surface-variant",
                    )}
                  >
                    {row.range}
                  </span>
                ) : null}
              </span>
              {/* The state in words, the dot gone (bars spec § Web, month list). */}
              {row.margin || row.spending ? (
                <span className="flex min-w-0 flex-col items-end">
                  <span className={row.margin ? "num-pencil" : "num-ink"}>
                    {row.margin ?? row.spending}
                  </span>
                  {stateWord(row) ? (
                    <span className="text-label-medium">{stateWord(row)}</span>
                  ) : null}
                </span>
              ) : stateWord(row) ? (
                <span
                  className={cx(
                    "text-label-medium",
                    row.disabled
                      ? "text-on-surface/38"
                      : row.selected
                        ? "text-on-secondary-container"
                        : "text-on-surface-variant",
                  )}
                >
                  {stateWord(row)}
                </span>
              ) : null}
              {row.selected ? <Icon name="check" size={20} /> : null}
            </div>
          ))}
        </div>
        {rows.some((row) => row.spending) ? (
          <p className="px-4 pb-2 text-body-medium text-pencil">
            Dépensé au fil du mois
          </p>
        ) : null}
      </div>
    </dialog>
  );
}

/** _Clôturé_, _En cours_, _À venir_; nothing for an open past month. */
function stateWord(row: MonthListRow): string | null {
  if (row.closed) return "Clôturé";
  if (row.isCurrent) return "En cours";
  if (row.isFuture) return "À venir";
  return null;
}
