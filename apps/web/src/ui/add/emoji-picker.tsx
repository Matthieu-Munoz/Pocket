"use client";

import {
  EXPENSE_EMOJIS,
  isExpenseEmoji,
  NARROW_NBSP,
  searchEmojis,
  whatRowActions,
} from "@pocket/shared";
import {
  type CSSProperties,
  type KeyboardEvent,
  type Ref,
  type SyntheticEvent,
  useId,
  useRef,
  useState,
} from "react";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { Emoji } from "@/ui/emoji/emoji";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { useModalDialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuHandle } from "@/ui/system/menu";
import { SearchField } from "@/ui/system/search-field";

/** 09-content § Add: the button's spoken name, none chosen or one chosen. */
export function emojiButtonLabel(emoji: string | null): string {
  return emoji === null ? "Choisir un émoji" : "Changer l’émoji";
}

/** _Récents_ holds the last 12 emojis used (add.md § The sheet Émoji). */
export const RECENT_MAX = 12;

export type EmojiPickerContent = {
  /** _Récents_: shown only while the search is empty. */
  recent: readonly string[];
  /** The grid: the whole set, or what the search finds, in set order. */
  emojis: readonly string[];
  /** _Aucun émoji pour « … »_ when the search finds nothing, else null. */
  empty: string | null;
};

/**
 * What the picker shows for a search (add.md § The sheet Émoji): with no
 * search, _Récents_ (the caller's newest-first list, each emoji once, only
 * the set's, 12 at most) and the whole set; with one, `searchEmojis` over
 * the French keywords and no _Récents_. _Aucun émoji_ is always first.
 */
export function emojiPickerContent(
  query: string,
  recent: readonly string[],
): EmojiPickerContent {
  const q = query.trim();
  if (q === "") {
    const seen = [...new Set(recent)].filter(isExpenseEmoji);
    return {
      recent: seen.slice(0, RECENT_MAX),
      emojis: EXPENSE_EMOJIS,
      empty: null,
    };
  }
  const emojis = searchEmojis(q);
  return {
    recent: [],
    emojis,
    empty:
      emojis.length === 0
        ? `Aucun émoji pour «${NARROW_NBSP}${q}${NARROW_NBSP}»`
        : null,
  };
}

/**
 * The grid's rows, as lengths: _Aucun émoji_ alone, then _Récents_, then
 * the set (or the matches), each cut into rows of `cols`.
 */
export function emojiRows(
  recent: number,
  emojis: number,
  cols: number,
): number[] {
  const cut = (n: number) =>
    Array.from({ length: Math.ceil(n / cols) }, (_, i) =>
      Math.min(cols, n - i * cols),
    );
  return [1, ...cut(recent), ...cut(emojis)];
}

/** `nextEmojiCell`'s answer for "back to the search field". */
export const EMOJI_SEARCH = -1;

/**
 * The grid's arrow keys (add.md § Accessibility): cells are numbered in
 * reading order over `rows` (from `emojiRows`). Left and right move one cell,
 * up and down a row (onto a shorter row: its last cell; the last row stays
 * put), Home and End to the ends. Up from _Aucun émoji_ is the search
 * (`EMOJI_SEARCH`). Null for a key the grid doesn't handle.
 */
export function nextEmojiCell(
  key: string,
  current: number,
  rows: readonly number[],
): number | null {
  const starts: number[] = [];
  let total = 0;
  for (const length of rows) {
    starts.push(total);
    total += length;
  }
  const at = Math.min(Math.max(current, 0), total - 1);
  let row = 0;
  while (row + 1 < rows.length && (starts[row + 1] ?? total) <= at) row++;
  const col = at - (starts[row] ?? 0);
  const cellIn = (r: number) =>
    (starts[r] ?? 0) + Math.min(col, (rows[r] ?? 1) - 1);
  switch (key) {
    case "ArrowRight":
      return Math.min(at + 1, total - 1);
    case "ArrowLeft":
      return Math.max(at - 1, 0);
    case "ArrowDown":
      if (row + 1 >= rows.length) return at;
      return row === 0 ? (starts[1] ?? at) : cellIn(row + 1);
    case "ArrowUp":
      if (row === 0) return EMOJI_SEARCH;
      return row === 1 ? 0 : cellIn(row - 1);
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
}

/**
 * A key pressed in the grid that belongs to the search (add.md § Web
 * layout: typing goes to the search): a character other than Space (which
 * picks), or Backspace; never a shortcut.
 */
export function typesIntoSearch(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key === "Backspace") return true;
  return [...event.key].length === 1 && event.key !== " ";
}

export type SearchKeyAction =
  | { kind: "focus"; cell: number }
  | { kind: "pick"; emoji: string }
  | { kind: "close" }
  | { kind: "ignore" };

/**
 * A key in the search field (add.md § Accessibility): ↓ enters the grid (the
 * first match while searching, else _Aucun émoji_ under the field), Enter
 * picks the first match while searching, Escape on an empty field closes
 * (with text, the field's own Escape clears it first). Enter with nothing to
 * pick is ignored: the field sits in Add's form, and Enter there would submit
 * it (a save only comes from a deliberate save action). Null: the field's.
 */
export function searchKeyAction(
  key: string,
  query: string,
  firstMatch: string | undefined,
): SearchKeyAction | null {
  const searching = query.trim() !== "";
  switch (key) {
    case "ArrowDown":
      return { kind: "focus", cell: searching && firstMatch ? 1 : 0 };
    case "Enter":
      return searching && firstMatch
        ? { kind: "pick", emoji: firstMatch }
        : { kind: "ignore" };
    case "Escape":
      return query === "" ? { kind: "close" } : null;
    default:
      return null;
  }
}

// React dispatches `close` and `cancel` up the component tree: the picker's
// own stop here, not at Add's dialog around it (as the line picker does).
const stop = (event: SyntheticEvent) => event.stopPropagation();

export type EmojiPickerDialogProps = {
  open: boolean;
  /** Escape, a scrim click, _Fermer_, or a pick. */
  onClose: () => void;
  value: string | null;
  /** A pick: an emoji of the set, or null for _Aucun émoji_. */
  onChange: (emoji: string | null) => void;
  /** The last emojis used, newest first (the caller's, from its operations). */
  recent?: readonly string[];
  /**
   * From medium the popover sits under the element with this CSS
   * anchor-name; without one, it is centred in the window.
   */
  anchor?: string;
  /** Read-only while the form saves: picks close without changing. */
  disabled?: boolean;
  /** Its title; _Émoji_ unless the row says what this one is for (D14.7). */
  title?: string;
  /** A line under the title saying what the emoji does (D14.7). */
  supporting?: string;
  /** _Ligne…_ under the title: the name's line this time (LG-14). */
  onLine?: () => void;
};

/**
 * The picker _Émoji_ (add.md § The sheet Émoji; 09-content § Add): a
 * `<dialog>` with the system's picker container (`.pocket-picker`): a bottom
 * sheet at compact, a popover under `anchor` from medium. The search
 * _Rechercher un émoji_, then a radio group: _Aucun émoji_, _Récents_ while
 * the search is empty, then the set (6 columns at compact; from medium 8, fewer where the window leaves less room) or
 * _Aucun émoji pour « … »_. Each cell is the emoji's Fluent image, spoken as
 * the emoji. Opens focused on the chosen cell (patterns § Pickers). Keys:
 * typing goes to the search, arrows move in the grid (↓ from the search
 * enters it), Enter or Space (or a click) picks and closes, Enter in the
 * search picks its first match (and never submits the form around the
 * picker), Escape clears the search, then closes (`searchKeyAction`).
 * Focus goes back to whatever opened it.
 */
export function EmojiPickerDialog({
  open,
  onClose,
  value,
  onChange,
  recent = [],
  anchor,
  disabled = false,
  title = "Émoji",
  supporting,
  onLine,
}: EmojiPickerDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const supportingId = useId();
  const recentId = useId();
  const [query, setQuery] = useState("");
  const content = emojiPickerContent(query, recent);
  const cells: (string | null)[] = [null, ...content.recent, ...content.emojis];
  const chosen = value === null ? 0 : cells.indexOf(value);

  const radios = () =>
    Array.from(
      ref.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [],
    );
  const focusCell = (i: number) => {
    const cell = radios()[i];
    cell?.focus();
    cell?.scrollIntoView({ block: "nearest" });
  };
  const searchInput = () =>
    searchRef.current?.querySelector<HTMLInputElement>("input") ?? null;

  // Opens on the chosen cell (_Aucun émoji_ when none, or when the chosen
  // emoji isn't in the set any more).
  const openOn = Math.max(0, chosen);
  useModalDialog(ref, open, {
    onClose,
    onOpen: (dialog) => {
      dialog.inert = false;
      dialog.removeAttribute("aria-hidden");
      focusCell(openOn);
    },
  });

  // Closing, the sheet or popover stays drawn for its exit transition: out
  // of the tab order and the accessibility tree from this task on, not from
  // the re-render after the `close` event.
  const shut = () => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.inert = true;
    dialog.setAttribute("aria-hidden", "true");
    dialog.close();
  };

  const pick = (emoji: string | null) => {
    shut();
    if (!disabled) onChange(emoji);
  };

  /** The emojis per row, as the grid is laid out now. */
  const columns = () => {
    const grid = gridRef.current;
    if (!grid) return 8;
    const template = getComputedStyle(grid).gridTemplateColumns;
    return Math.max(1, template.split(" ").filter(Boolean).length);
  };

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = radios();
    const current = all.indexOf(document.activeElement as HTMLElement);
    if (current < 0) return;
    if (typesIntoSearch(event)) {
      // No preventDefault: the key lands in the search, focused now.
      const input = searchInput();
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      return;
    }
    const next = nextEmojiCell(
      event.key,
      current,
      emojiRows(content.recent.length, content.emojis.length, columns()),
    );
    if (next === null) return;
    event.preventDefault();
    if (next === EMOJI_SEARCH) searchInput()?.focus();
    else focusCell(next);
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // `query` is the field's text before this key: Escape on text clears it
    // (SearchField), Escape on an empty field closes the picker.
    const action = searchKeyAction(event.key, query, content.emojis[0]);
    if (action === null) return;
    // Every action is the picker's, never the browser's: Enter's default
    // would submit the form the picker sits in (Add's).
    event.preventDefault();
    if (action.kind === "focus") focusCell(action.cell);
    else if (action.kind === "pick") pick(action.emoji);
    else if (action.kind === "close") shut();
  };

  const cellClass = (checked: boolean) =>
    cx(
      "state-layer relative inline-flex h-12 items-center justify-center rounded-full",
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
  // Each emoji's first cell (in _Récents_ or the grid) is the one focused.
  let firstChecked = true;
  const cell = (emoji: string, key: string) => {
    const checked = emoji === value;
    const focusable = checked && firstChecked;
    if (focusable) firstChecked = false;
    return (
      // biome-ignore lint/a11y/useSemanticElements: an APG radio group of buttons; arrow keys only move, Enter or Space picks and closes (nextEmojiCell)
      <button
        key={key}
        type="button"
        role="radio"
        aria-checked={checked}
        aria-label={emoji}
        tabIndex={focusable ? 0 : -1}
        onClick={() => pick(emoji)}
        className={cx(cellClass(checked), "w-full")}
      >
        <Emoji emoji={emoji} size={32} />
        {checked ? badge : null}
      </button>
    );
  };
  const grid =
    "grid grid-cols-6 medium:grid-cols-[repeat(auto-fill,3rem)] medium:justify-center";

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={supporting ? supportingId : undefined}
      // As wide as it needs, over or under its trigger (globals.css).
      data-wide=""
      aria-hidden={open ? undefined : true}
      inert={!open}
      onCancel={stop}
      onKeyDown={(event) => {
        // Escape closes here, at once (`shut`), unless the search took it
        // to clear its text.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        shut();
      }}
      onClose={(event) => {
        // `useModalDialog` tells the owner, once really closed (G-29).
        stop(event);
        setQuery("");
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) shut();
      }}
      className={cx(
        "pocket-picker",
        // From medium: room for 8 columns of 48px cells and the search
        // (the picker's own size is a menu's). Under a trigger low in the
        // window it is too tall for either side: open on the side with more
        // room (the container flips) and no taller than that side (100% is
        // the anchored area, less the gap to the trigger).
        "medium:w-[25rem]! medium:max-h-[min(32rem,80vh,calc(100%_-_0.25rem))]! medium:[position-try-order:most-block-size]",
        // No anchor: `.pocket-picker`'s anchored placement (inset: auto,
        // position-area) has nothing to sit under and would leave it in the
        // window's top-left corner. Centred instead, as where anchor
        // positioning is missing.
        !anchor && "medium:inset-0! medium:m-auto!",
      )}
      style={anchor ? ({ positionAnchor: anchor } as CSSProperties) : undefined}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex h-12 shrink-0 items-center justify-center medium:hidden">
          <span
            aria-hidden
            className="h-drag-handle-height w-drag-handle-width rounded-full bg-on-surface-variant"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 ps-6 pe-3 pb-2 medium:ps-4 medium:pe-2 medium:pt-3 medium:pb-1">
          <h2
            id={titleId}
            className="flex-1 text-headline-small text-on-surface medium:text-title-small"
          >
            {title}
          </h2>
          <span className="medium:hidden">
            <IconButton icon="close" label="Fermer" onClick={shut} />
          </span>
        </div>
        {supporting ? (
          <p
            id={supportingId}
            className="px-6 pb-2 text-body-medium text-on-surface-variant medium:px-4"
          >
            {supporting}
          </p>
        ) : null}
        {onLine ? (
          <div className="px-6 pb-1 medium:px-4">
            <Button
              variant="text"
              flush="start"
              aria-haspopup="dialog"
              onClick={() => {
                shut();
                onLine();
              }}
            >
              Ligne…
            </Button>
          </div>
        ) : null}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: keys bubble from the search field inside */}
        <div
          ref={searchRef}
          className="shrink-0 px-4 pb-2 medium:px-2"
          onKeyDown={onSearchKeyDown}
        >
          <SearchField
            label="Rechercher un émoji"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery("")}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 medium:px-2 medium:pb-2">
          <div
            role="radiogroup"
            aria-labelledby={titleId}
            onKeyDown={onGridKeyDown}
          >
            {/* biome-ignore lint/a11y/useSemanticElements: as the cells below */}
            <button
              type="button"
              role="radio"
              aria-checked={value === null}
              aria-label="Aucun émoji"
              tabIndex={value === null || chosen < 0 ? 0 : -1}
              onClick={() => pick(null)}
              className={cx(
                cellClass(value === null),
                "w-full px-4 text-label-large",
              )}
            >
              Aucun émoji
              {value === null ? badge : null}
            </button>
            {content.recent.length > 0 ? (
              // biome-ignore lint/a11y/useSemanticElements: a labelled part of the radio group, not a fieldset of a form
              <div role="group" aria-labelledby={recentId}>
                <p
                  id={recentId}
                  className="px-2 pt-3 pb-1 text-title-small text-on-surface-variant"
                >
                  Récents
                </p>
                <div className={grid}>
                  {content.recent.map((emoji) => cell(emoji, `r-${emoji}`))}
                </div>
                <div
                  aria-hidden
                  className="mx-2 my-2 h-px bg-outline-variant"
                />
              </div>
            ) : null}
            <div ref={gridRef} className={grid}>
              {content.emojis.map((emoji) => cell(emoji, emoji))}
            </div>
          </div>
          <p
            role="status"
            className="px-2 py-4 text-body-medium text-on-surface-variant empty:hidden"
          >
            {content.empty}
          </p>
        </div>
      </div>
    </dialog>
  );
}

/**
 * The emoji button and its picker (owner round, Settled point 2; add.md §
 * Web layout). A text label at all widths, with the preview on wider
 * screens. Mount the grid on first use and keep it through its exit.
 */
export function EmojiPicker({
  rowTitle,
  value,
  onChange,
  recent = [],
  disabled = false,
  onLine,
  menuRef,
}: {
  rowTitle?: string;
  value: string | null;
  onChange: (emoji: string | null) => void;
  /** The last emojis used, newest first, for _Récents_. */
  recent?: readonly string[];
  /** Read-only while the form saves. */
  disabled?: boolean;
  /** A row of _C’était quoi ?_ with a name: _Ligne…_, in the picker and its menu. */
  onLine?: () => void;
  /** Opens the row's menu (right click, the context-menu key). */
  menuRef?: Ref<MenuHandle>;
}) {
  const id = useId();
  const anchor = `--emoji${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [open, setOpen] = useState<boolean | null>(null);
  const label = emojiButtonLabel(value);
  return (
    <>
      <button
        type="button"
        aria-label={rowTitle ? `Émoji, ${rowTitle} · ${label}` : label}
        aria-haspopup="dialog"
        aria-expanded={open === true}
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="touch-target relative inline-flex min-h-touch-target shrink-0 cursor-pointer items-center justify-center rounded-full px-2 text-label-large text-primary"
        style={{ anchorName: anchor } as CSSProperties}
      >
        <span aria-hidden className="hidden medium:inline-flex me-1">
          <RowAvatarView
            avatar={{ kind: "unplanned", emoji: value }}
            size="row"
          />
        </span>
        Émoji
      </button>
      {open !== null ? (
        <EmojiPickerDialog
          open={open}
          onClose={() => setOpen(false)}
          value={value}
          onChange={onChange}
          recent={recent}
          anchor={anchor}
          disabled={disabled}
          onLine={onLine}
        />
      ) : null}
      {menuRef ? (
        <Menu
          ref={menuRef}
          contextOnly
          label={rowTitle}
          items={whatRowActions({
            named: true,
            anyLine: onLine !== undefined,
          }).map((a) => ({
            label: a.label,
            icon: a.key === "line" ? "edit_note" : "add_reaction",
            onSelect: () => (a.key === "line" ? onLine?.() : setOpen(true)),
          }))}
        />
      ) : null}
    </>
  );
}

/**
 * _Sans nom, hors plan_'s emoji (add.md § Sans nom, D14.7): the row's avatar
 * is the button, its own 48px target. The dashed unplanned circle shows the
 * chosen emoji, or a quiet `add_reaction` when there is none; it opens the
 * picker titled for this one expense.
 */
export function AvatarEmojiPicker({
  label,
  title,
  supporting,
  value,
  onChange,
  recent = [],
  disabled = false,
}: {
  /** The button's spoken name. */
  label: string;
  title: string;
  supporting: string;
  value: string | null;
  onChange: (emoji: string | null) => void;
  recent?: readonly string[];
  disabled?: boolean;
}) {
  const id = useId();
  const anchor = `--emoji${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [open, setOpen] = useState<boolean | null>(null);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open === true}
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="state-layer relative inline-flex size-touch-target shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-default disabled:opacity-38"
        style={{ anchorName: anchor } as CSSProperties}
      >
        <span
          aria-hidden
          className="inline-flex size-avatar items-center justify-center rounded-full border-(length:--spacing-field-border) border-dashed border-pencil-line bg-unplanned-container text-on-surface-variant"
        >
          {value ? (
            <Emoji emoji={value} size={24} />
          ) : (
            <Icon name="add_reaction" size={24} />
          )}
        </span>
      </button>
      {open !== null ? (
        <EmojiPickerDialog
          open={open}
          onClose={() => setOpen(false)}
          value={value}
          onChange={onChange}
          recent={recent}
          anchor={anchor}
          disabled={disabled}
          title={title}
          supporting={supporting}
        />
      ) : null}
    </>
  );
}
