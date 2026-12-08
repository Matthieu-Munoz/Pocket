"use client";

import {
  type Cents,
  formatMoney,
  type Group,
  type Id,
  type IsoDate,
  NARROW_NBSP,
} from "@pocket/shared";
import {
  type HTMLAttributes,
  type SyntheticEvent,
  useId,
  useState,
} from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { Chip } from "@/ui/system/chip";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { SearchField } from "@/ui/system/search-field";
import type { AddData, LineChip, PickerGroup } from "./add-view";
import { chipStatus, pickerGroups } from "./add-view";

/** 09-content § Add. */
export const UNPLANNED_CAPTION = "Hors plan si aucune ligne n’est choisie";
export const NO_LINES =
  "Aucune ligne pour l’instant. La dépense sera hors plan.";

// React dispatches `onClose` on any element; this stops the picker's close
// from reaching Add's own dialog (as DiscardDialog does).
const stopClose = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

/**
 * The line chips (pocket-components § Line picker): a single-select group
 * labelled _Ligne_, wrapping, the due line first with its plan in pencil,
 * then _Autre ligne…_ which opens _Toutes les lignes_. Tapping the selected
 * chip deselects it. The caption says _Hors plan_ until a chip is chosen.
 */
export function LineChips({
  chips,
  selectedId,
  groups,
  dueDates,
  today,
  showCaption,
  empty,
  onSelect,
  onMore,
  disabled = false,
}: {
  chips: readonly LineChip[];
  selectedId: Id | null;
  groups: readonly Group[];
  dueDates: ReadonlyMap<Id, IsoDate | null>;
  today: IsoDate;
  showCaption: boolean;
  /** No line of this mode at all: the empty sentence instead of chips. */
  empty: boolean;
  onSelect: (lineId: Id | null) => void;
  onMore: () => void;
  disabled?: boolean;
}) {
  const captionId = useId();
  if (empty) {
    return (
      <p className="text-body-medium text-on-surface-variant">{NO_LINES}</p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <fieldset
        aria-describedby={showCaption ? captionId : undefined}
        className="flex flex-wrap gap-2"
      >
        <legend className="mb-2 text-label-large text-on-surface">Ligne</legend>
        {chips.map((chip) => {
          if (chip.kind === "unplanned") {
            return (
              <Chip
                key="unplanned"
                selected={selectedId === null}
                disabled={disabled}
                onClick={() => onSelect(null)}
              >
                Hors plan
              </Chip>
            );
          }
          const group = groups.find((g) => g.id === chip.line.groupId);
          const selected = chip.line.id === selectedId;
          const status = chipStatus(
            chip,
            dueDates.get(chip.line.id) ?? null,
            today,
          );
          return (
            <Chip
              key={chip.line.id}
              selected={selected}
              disabled={disabled}
              leading={
                group ? (
                  <GroupAvatar
                    color={group.color}
                    icon={group.icon}
                    size="chip"
                  />
                ) : undefined
              }
              onClick={() => onSelect(selected ? null : chip.line.id)}
            >
              {chip.line.name}
              {status ? (
                <>
                  <span className="sr-only">{status}</span>
                  <span aria-hidden className="ms-1 num-pencil text-pencil">
                    {formatMoney(chip.planned)}
                  </span>
                </>
              ) : null}
            </Chip>
          );
        })}
        <Chip disabled={disabled} onClick={onMore} aria-haspopup="dialog">
          <span className="inline-flex items-center gap-1">
            Autre ligne…
            <Icon name="expand_more" size={18} />
          </span>
        </Chip>
      </fieldset>
      {showCaption ? (
        <p id={captionId} className="text-body-small text-pencil">
          {UNPLANNED_CAPTION}
        </p>
      ) : null}
    </div>
  );
}

/**
 * _Toutes les lignes_ (pocket-components § Line picker, the sheet): the
 * search field, _Hors plan_ first, then the lines by group in plan order,
 * each with its plan for the month in pencil. Web: a dialog stands in for
 * the popover combobox.
 */
export function LinePickerDialog({
  open,
  data,
  mode,
  planned,
  onClose,
  onPick,
}: {
  open: boolean;
  data: Pick<AddData, "groups" | "lines" | "today" | "rules">;
  mode: Parameters<typeof pickerGroups>[1];
  planned: ReadonlyMap<Id, Cents>;
  onClose: () => void;
  onPick: (lineId: Id | null) => void;
}) {
  const [query, setQuery] = useState("");
  const groups: PickerGroup[] = pickerGroups(data, mode, query);
  const count = groups.reduce((n, g) => n + g.lines.length, 0);
  const pick = (lineId: Id | null) => {
    onPick(lineId);
    setQuery("");
  };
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
        <div className="flex flex-col gap-2 text-on-surface">
          <SearchField
            label="Rechercher une ligne"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery("")}
          />
          <p className="sr-only" aria-live="polite">
            {query.trim() === "" ? "" : `${count} lignes`}
          </p>
          <ul className="flex max-h-[60dvh] flex-col overflow-y-auto">
            {query.trim() === "" ? (
              <li>
                <PickRow label="Hors plan" onClick={() => pick(null)} />
              </li>
            ) : null}
            {groups.map(({ group, lines }) => (
              <li key={group.id}>
                <p className="flex items-center gap-2 pt-3 pb-1 text-title-small text-on-surface">
                  <GroupAvatar
                    color={group.color}
                    icon={group.icon}
                    size="chip"
                  />
                  {group.name}
                </p>
                <ul>
                  {lines.map((line) => (
                    <li key={line.id}>
                      <PickRow
                        label={line.name}
                        planned={planned.get(line.id) ?? null}
                        onClick={() => pick(line.id)}
                      />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {count === 0 && query.trim() !== "" ? (
            <p className="py-4 text-body-medium text-on-surface-variant">
              {`Aucune ligne pour «${NARROW_NBSP}${query.trim()}${NARROW_NBSP}»`}
            </p>
          ) : null}
        </div>
      </Dialog>
    </div>
  );
}

function PickRow({
  label,
  planned = null,
  onClick,
}: {
  label: string;
  planned?: Cents | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="state-layer flex min-h-touch-target w-full items-center gap-3 rounded-small ps-11 pe-3 text-start text-body-large text-on-surface"
    >
      <span className="flex-1">{label}</span>
      {planned !== null && planned > 0 ? (
        <span className="text-body-medium text-pencil">
          sur <span className="num-pencil">{formatMoney(planned)}</span>
        </span>
      ) : null}
    </button>
  );
}
