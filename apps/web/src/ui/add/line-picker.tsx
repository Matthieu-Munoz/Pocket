"use client";

import {
  type Cents,
  createLineLabel,
  formatMoney,
  type Id,
  NARROW_NBSP,
  newLineOffer,
} from "@pocket/shared";
import {
  type HTMLAttributes,
  type KeyboardEvent,
  type SyntheticEvent,
  useEffect,
  useId,
  useState,
} from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { RowFades } from "@/ui/system/row-fades";
import { SearchField } from "@/ui/system/search-field";
import type { AddData } from "./add-view";
import { linesFound, pickerGroups } from "./add-view";
import { ChosenMark, choiceRowClass } from "./choice-row";
import { nextActive } from "./what-rows";

// React dispatches `onClose` on any element; this stops the picker's close
// from reaching Add's own dialog (as DiscardDialog does).
const stopClose = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

export type PickerData = Pick<
  AddData,
  "groups" | "lines" | "today" | "rules" | "accounts"
>;
type Mode = Parameters<typeof pickerGroups>[1];

/** The rows the arrows walk, in the order they are drawn. */
export type LineChoice =
  | { kind: "none"; label: string }
  | { kind: "line"; label: string; id: Id }
  | { kind: "new"; label: string };

export function lineChoices(i: {
  data: PickerData;
  mode: Mode;
  query: string;
  offerUnplanned: boolean;
  offerNew: boolean;
}): LineChoice[] {
  const { data, mode, query } = i;
  return [
    ...(i.offerUnplanned && query.trim() === ""
      ? [{ kind: "none" as const, label: "Hors plan" }]
      : []),
    ...pickerGroups(data, mode, query).flatMap(({ lines }) =>
      lines.map((l) => ({ kind: "line" as const, label: l.name, id: l.id })),
    ),
    ...(i.offerNew &&
    newLineOffer({ mode, query, lines: data.lines, groups: data.groups })
      ? [{ kind: "new" as const, label: createLineLabel(query) }]
      : []),
  ];
}

export type LineListProps = {
  id: string;
  data: PickerData;
  mode: Mode;
  planned: ReadonlyMap<Id, Cents>;
  query: string;
  onQuery: (query: string) => void;
  offerUnplanned: boolean;
  offerNew: boolean;
  /** The line chosen now, null for _Hors plan_; undefined: nothing is yet. */
  current: Id | null | undefined;
  onPick: (lineId: Id | null) => void;
  onNew: (query: string) => void;
};

/**
 * The search over the lines (patterns § Pickers: _type to filter, arrows to
 * move, Enter to choose_): a combobox driving a listbox, as in _C’était
 * quoi ?_. Opens on the line chosen now, checked and in view.
 */
export function LineList({
  id,
  data,
  mode,
  planned,
  query,
  onQuery,
  offerUnplanned,
  offerNew,
  current,
  onPick,
  onNew,
}: LineListProps) {
  const choices = lineChoices({
    data,
    mode,
    query,
    offerUnplanned,
    offerNew,
  });
  const chosen = choices.findIndex((c) =>
    c.kind === "none"
      ? current === null
      : c.kind === "line" && c.id === current,
  );
  // Null until an arrow or a letter: the highlight waits on the chosen line.
  const [moved, setMoved] = useState<number | null>(null);
  const at = Math.min(moved ?? Math.max(chosen, 0), choices.length - 1);
  const rowId = (i: number) => `${id}-${i}`;
  const lines = choices.filter((c) => c.kind === "line").length;
  const pick = (choice: LineChoice | undefined) => {
    if (!choice) return;
    if (choice.kind === "new") onNew(query);
    else onPick(choice.kind === "line" ? choice.id : null);
  };
  const type = (next: string) => {
    onQuery(next);
    setMoved(next.trim() === "" ? null : 0);
  };
  // On opening only: after that the list is where the person left it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on open only
  useEffect(() => {
    if (chosen < 0) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(rowId(chosen))?.scrollIntoView({
        block: "center",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      pick(choices[at]);
      return;
    }
    const next = nextActive(event.key, at, choices.length);
    if (next === null) return;
    event.preventDefault();
    setMoved(next);
    document.getElementById(rowId(next))?.scrollIntoView({ block: "nearest" });
  };

  const row = (choice: LineChoice, amount: Cents | null = null) => {
    const i = choices.indexOf(choice);
    const selected = i === chosen;
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: keys are the search field's (aria-activedescendant, APG combobox)
      // biome-ignore lint/a11y/useFocusableInteractive: the field holds focus; options are aria-activedescendant targets
      <div
        id={rowId(i)}
        role="option"
        aria-selected={selected}
        data-row-part=""
        data-active={i === at || undefined}
        onClick={() => pick(choice)}
        className={cx(
          choiceRowClass(selected),
          "ps-11 data-active:before:opacity-(--state-layer-focus)",
          choice.kind === "new" && "text-primary",
        )}
      >
        <span className="min-w-0 flex-1 max-narrow:basis-full">
          {choice.label}
        </span>
        {amount !== null && amount > 0 ? (
          <span className="text-body-medium text-pencil">
            sur <span className="num-pencil">{formatMoney(amount)}</span>
          </span>
        ) : null}
        {selected ? <ChosenMark /> : null}
      </div>
    );
  };
  const none = choices.find((c) => c.kind === "none");
  const create = choices.find((c) => c.kind === "new");
  const lineOf = new Map(
    choices.flatMap((c) => (c.kind === "line" ? [[c.id, c] as const] : [])),
  );

  return (
    <div className="flex flex-col gap-2 text-on-surface">
      <SearchField
        label="Rechercher une ligne"
        value={query}
        onChange={type}
        onClear={() => type("")}
        combobox={{
          listId: `${id}-list`,
          activeId: choices.length > 0 ? rowId(at) : null,
        }}
        onKeyDown={onKeyDown}
      />
      <p className="sr-only" aria-live="polite">
        {query.trim() === "" ? "" : linesFound(lines)}
      </p>
      {/* Each letter fades lines in and out; those that stay take their
          place at once: a press here saves. */}
      <RowFades scope="" rows="[data-row-part]">
        {lines === 0 && query.trim() !== "" ? (
          <p
            data-row-part=""
            className="py-4 text-body-medium text-on-surface-variant"
          >
            {`Aucune ligne pour «${NARROW_NBSP}${query.trim()}${NARROW_NBSP}»`}
          </p>
        ) : null}
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label="Toutes les lignes"
          className="flex max-h-[60dvh] flex-col overflow-y-auto [@media(max-height:30rem)]:max-h-none"
        >
          {none ? row(none) : null}
          {pickerGroups(data, mode, query).map(({ group, lines }) => (
            // biome-ignore lint/a11y/useSemanticElements: a labelled group of options, not a fieldset
            <div key={group.id} role="group" aria-label={group.name}>
              <p
                aria-hidden
                data-row-part=""
                className="flex items-center gap-2 pt-3 pb-1 text-title-small text-on-surface"
              >
                <GroupAvatar
                  color={group.color}
                  icon={group.icon}
                  size="chip"
                />
                {group.name}
              </p>
              {lines.map((line) => {
                const choice = lineOf.get(line.id);
                return choice ? (
                  <div key={line.id} role="presentation">
                    {row(choice, planned.get(line.id) ?? null)}
                  </div>
                ) : null;
              })}
            </div>
          ))}
          {create ? row(create) : null}
        </div>
      </RowFades>
    </div>
  );
}

/**
 * _Toutes les lignes_ (pocket-components § Line picker, the sheet): the
 * search field, _Hors plan_ first (unless `offerUnplanned` is off: _Ligne…_
 * on a name picks a line), then the lines by group in plan order, each with
 * its plan for the month in pencil, and _Nouvelle ligne…_ (`onNew`) last.
 * Web: a dialog stands in for the popover combobox. Opened from _C’était
 * quoi ?_ (quick add § Screen 2) and the operation editor's menu.
 */
export function LinePickerDialog({
  open,
  data,
  mode,
  planned,
  offerUnplanned = true,
  current,
  onClose,
  onPick,
  onNew,
}: {
  open: boolean;
  offerUnplanned?: boolean;
  data: PickerData;
  mode: Mode;
  planned: ReadonlyMap<Id, Cents>;
  current?: Id | null;
  onClose: () => void;
  onPick: (lineId: Id | null) => void;
  /** Makes a line named as typed, over this one; left out: not offered. */
  onNew?: (name: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  return (
    <div className="contents" {...stopClose}>
      <Dialog
        open={open}
        onClose={() => {
          setQuery("");
          onClose();
        }}
        title="Toutes les lignes"
        form
        className="medium:min-w-dialog-max-width"
      >
        <LineList
          id={id}
          data={data}
          mode={mode}
          planned={planned}
          query={query}
          onQuery={setQuery}
          offerUnplanned={offerUnplanned}
          offerNew={onNew !== undefined}
          current={current}
          onPick={(lineId) => {
            onPick(lineId);
            setQuery("");
          }}
          onNew={(name) => {
            onNew?.(name.trim());
            setQuery("");
          }}
        />
      </Dialog>
    </div>
  );
}
