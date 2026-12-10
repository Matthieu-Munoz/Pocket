"use client";

import { EXPENSE_EMOJIS } from "@pocket/shared";
import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PlainTooltip, TOOLTIP_TRIGGER } from "@/ui/system/tooltip";

/** 09-content § Add: the button's spoken name, none chosen or one chosen. */
export function emojiButtonLabel(emoji: string | null): string {
  return emoji === null ? "Choisir un émoji" : "Changer l’émoji";
}

/**
 * The grid's arrow keys (add.md § Accessibility): cell 0 is _Aucun émoji_,
 * a row of its own above the emojis (cells 1 to `count`, `cols` per row).
 * Left and right move one cell, up and down a row, Home and End to the
 * ends; null for a key the grid doesn't handle.
 */
export function nextEmojiCell(
  key: string,
  current: number,
  count: number,
  cols: number,
): number | null {
  const at = Math.min(Math.max(current, 0), count);
  switch (key) {
    case "ArrowRight":
      return Math.min(at + 1, count);
    case "ArrowLeft":
      return Math.max(at - 1, 0);
    case "ArrowDown":
      if (at === 0) return 1;
      return at + cols <= count ? at + cols : at;
    case "ArrowUp":
      return at - cols >= 1 ? at - cols : 0;
    case "Home":
      return 0;
    case "End":
      return count;
    default:
      return null;
  }
}

/**
 * The emoji button and its picker (owner round, Settled point 2; add.md §
 * Web layout): the dashed unplanned avatar itself (40px, a 48px target), so
 * it previews the row, opening a popover titled _Émoji_: _Aucun émoji_, then
 * `EXPENSE_EMOJIS` as a radio grid, 8 per row (6 below 600px). Arrow keys
 * move, Enter or Space (or a click) picks and closes, Escape closes; focus
 * goes back to the button. Built like the group icon picker.
 */
export function EmojiPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: string | null;
  onChange: (emoji: string | null) => void;
  /** Read-only while the form saves. */
  disabled?: boolean;
}) {
  const id = useId();
  const pickerId = `${id}-emoji`;
  const titleId = `${id}-emoji-title`;
  const anchor = `--emoji${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const cells: (string | null)[] = [null, ...EXPENSE_EMOJIS];
  const selected = Math.max(0, cells.indexOf(value));
  const label = emojiButtonLabel(value);

  const radios = () =>
    Array.from(
      pickerRef.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [],
    );

  useEffect(() => {
    const picker = pickerRef.current;
    if (!picker) return;
    const onToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === "open";
      setOpen(isOpen);
      // Opens on the chosen cell (_Aucun émoji_ when none).
      if (isOpen) radios()[selected]?.focus();
    };
    picker.addEventListener("toggle", onToggle);
    return () => picker.removeEventListener("toggle", onToggle);
  });

  const close = () => {
    pickerRef.current?.hidePopover();
    triggerRef.current?.focus();
  };

  const pick = (emoji: string | null) => {
    close();
    if (!disabled) onChange(emoji);
  };

  /** The emojis per row, as the grid is laid out now. */
  const columns = () => {
    const grid = gridRef.current;
    if (!grid) return 8;
    const template = getComputedStyle(grid).gridTemplateColumns;
    return Math.max(1, template.split(" ").filter(Boolean).length);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      // Closes the picker, not Add.
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      pickerRef.current?.hidePopover();
      return;
    }
    const all = radios();
    const current = all.indexOf(document.activeElement as HTMLElement);
    if (current < 0) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      pick(cells[current] ?? null);
      return;
    }
    const next = nextEmojiCell(
      event.key,
      current,
      EXPENSE_EMOJIS.length,
      columns(),
    );
    if (next !== null) {
      event.preventDefault();
      all[next]?.focus();
    }
  };

  const cellClass = (checked: boolean) =>
    cx(
      "state-layer relative inline-flex h-12 items-center justify-center rounded-full outline-none focus-visible:outline-2",
      checked
        ? "bg-secondary-container text-on-secondary-container focus-visible:outline-on-secondary-container"
        : "text-on-surface focus-visible:outline-primary",
    );
  const badge = (
    <span
      aria-hidden
      className="absolute end-0 top-0 grid size-5 place-items-center rounded-full bg-on-secondary-container text-secondary-container"
    >
      <Icon name="check" size={16} />
    </span>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        popoverTarget={pickerId}
        disabled={disabled}
        className={cx(
          TOOLTIP_TRIGGER,
          "touch-target relative inline-flex size-avatar shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        )}
        style={{ anchorName: anchor } as CSSProperties}
      >
        <RowAvatarView
          avatar={{ kind: "unplanned", emoji: value }}
          size="row"
        />
        <PlainTooltip label={label} />
      </button>
      <div
        ref={pickerRef}
        id={pickerId}
        popover="auto"
        role="dialog"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="pocket-menu max-w-[calc(100vw-2rem)] rounded-medium bg-surface-container p-2 text-on-surface shadow-level2"
        // Under the button, opening towards the field (flips at the edges).
        style={
          {
            positionAnchor: anchor,
            positionArea: "block-end span-inline-end",
          } as CSSProperties
        }
      >
        <p id={titleId} className="px-2 pb-2 text-title-small text-on-surface">
          Émoji
        </p>
        <div role="radiogroup" aria-labelledby={titleId}>
          {/* biome-ignore lint/a11y/useSemanticElements: an APG radio group of buttons; arrow keys only move, Enter or Space picks and closes (nextEmojiCell) */}
          <button
            type="button"
            role="radio"
            aria-checked={selected === 0}
            tabIndex={selected === 0 ? 0 : -1}
            onClick={() => pick(null)}
            className={cx(
              cellClass(selected === 0),
              "w-full px-4 text-label-large",
            )}
          >
            Aucun émoji
            {selected === 0 ? badge : null}
          </button>
          <div
            ref={gridRef}
            className="grid grid-cols-[repeat(6,3rem)] medium:grid-cols-[repeat(8,3rem)]"
          >
            {EXPENSE_EMOJIS.map((emoji, i) => {
              const checked = selected === i + 1;
              return (
                // biome-ignore lint/a11y/useSemanticElements: as Aucun émoji above
                <button
                  key={emoji}
                  type="button"
                  role="radio"
                  aria-label={emoji}
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  onClick={() => pick(emoji)}
                  className={cx(cellClass(checked), "w-12")}
                >
                  <span aria-hidden className="text-title-large leading-none">
                    {emoji}
                  </span>
                  {checked ? badge : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
