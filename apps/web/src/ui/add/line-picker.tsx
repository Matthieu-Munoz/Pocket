"use client";

import { type Cents, formatMoney, type Id, NARROW_NBSP } from "@pocket/shared";
import { type HTMLAttributes, type SyntheticEvent, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { Dialog } from "@/ui/system/dialog";
import { RowFades } from "@/ui/system/row-fades";
import { SearchField } from "@/ui/system/search-field";
import type { AddData, PickerGroup } from "./add-view";
import { linesFound, pickerGroups } from "./add-view";

// React dispatches `onClose` on any element; this stops the picker's close
// from reaching Add's own dialog (as DiscardDialog does).
const stopClose = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

/**
 * _Toutes les lignes_ (pocket-components § Line picker, the sheet): the
 * search field, _Hors plan_ first (unless `offerUnplanned` is off: _Ligne…_
 * on _Créer « … »_ picks a line), then the lines by group in plan order,
 * each with its plan for the month in pencil. Web: a dialog stands in for
 * the popover combobox. Opened from _C’était quoi ?_ (quick add § Screen 2).
 */
export function LinePickerDialog({
  open,
  data,
  mode,
  planned,
  offerUnplanned = true,
  onClose,
  onPick,
}: {
  open: boolean;
  offerUnplanned?: boolean;
  data: Pick<AddData, "groups" | "lines" | "today" | "rules" | "accounts">;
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
            {query.trim() === "" ? "" : linesFound(count)}
          </p>
          {/* Each letter fades lines in and out; those that stay take their
              place at once: a press here saves. */}
          <RowFades scope="" rows="[data-row-part]">
            <ul className="flex max-h-[60dvh] flex-col overflow-y-auto [@media(max-height:30rem)]:max-h-none">
              {query.trim() === "" && offerUnplanned ? (
                <li data-row-part="">
                  <PickRow label="Hors plan" onClick={() => pick(null)} />
                </li>
              ) : null}
              {groups.map(({ group, lines }) => (
                <li key={group.id}>
                  <p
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
                  <ul>
                    {lines.map((line) => (
                      <li key={line.id} data-row-part="">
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
              <p
                data-row-part=""
                className="py-4 text-body-medium text-on-surface-variant"
              >
                {`Aucune ligne pour «${NARROW_NBSP}${query.trim()}${NARROW_NBSP}»`}
              </p>
            ) : null}
          </RowFades>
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
      className="state-layer flex min-h-touch-target w-full items-center gap-3 rounded-small ps-11 pe-3 text-start max-narrow:flex-wrap max-narrow:gap-y-0 max-narrow:ps-3 text-body-large text-on-surface"
    >
      <span className="min-w-0 flex-1 max-narrow:basis-full">{label}</span>
      {planned !== null && planned > 0 ? (
        <span className="text-body-medium text-pencil">
          sur <span className="num-pencil">{formatMoney(planned)}</span>
        </span>
      ) : null}
    </button>
  );
}
