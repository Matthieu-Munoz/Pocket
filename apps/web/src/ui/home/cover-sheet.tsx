"use client";

import { newId } from "@pocket/shared";
import { useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { Icon } from "@/ui/system/icon";
import type { CoverRow, CoverView } from "./home-view";
import type { useHomeWrites } from "./use-home-writes";

/**
 * The inside of _Rattraper 20 €_ and _Trouver 52,15 €_ (pocket-components §
 * Move money sheet): the lines that still have money, drawn as their bars
 * with the amount at the end. One tap takes what is missing, or as much as
 * the line has.
 */
export function CoverSheet({
  view,
  onTake,
  onTaken,
}: {
  view: CoverView;
  onTake: ReturnType<typeof useHomeWrites>["takeFrom"];
  /** Saved: the sheet is the screen's to close. */
  onTaken: () => void;
}) {
  // One id per opened sheet: pressed twice, the money moves once.
  const [moveId] = useState(newId);
  // Read live: two taps in one task both see the last render.
  const taking = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const take = async (row: CoverRow) => {
    if (taking.current) return;
    taking.current = true;
    setError(null);
    try {
      await onTake(view, row, moveId);
      onTaken();
    } catch (cause) {
      setError(apiErrorMessage(cause));
      taking.current = false;
    }
  };
  const list = (rows: readonly CoverRow[]) => (
    <ul className="@container/bars flex flex-col gap-(--spacing-spending-bar-gap)">
      {rows.map((row) => (
        <li key={row.id}>
          <button
            type="button"
            data-track=""
            style={groupVars(row.color)}
            className="obj-bar flex w-full items-center gap-2.75 py-1 ps-3 pe-3.5 text-start text-on-surface"
            onClick={() => void take(row)}
          >
            <Spoken name={row.spoken}>
              {row.level > 0 ? (
                <span
                  data-full={row.level >= 0.995 || undefined}
                  className="obj-level"
                  style={{ inlineSize: percent(row.level) }}
                />
              ) : null}
              <Icon
                name={iconOf(row.icon)}
                className="[--icon-size:1.375rem]!"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-x-3 @min-[17.5rem]/bars:flex-row @min-[17.5rem]/bars:items-center">
                <span className="min-w-0 flex-1 text-[1rem]/[1.5rem] font-[550] wrap-anywhere">
                  {row.name}
                </span>
                <span className="text-[0.9375rem]/[1.5rem] num-ink">
                  {row.amount}
                </span>
              </span>
            </Spoken>
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="text-on-surface">
      {view.note ? (
        <p className="text-[1rem]/[1.5rem] text-pencil">{view.note}</p>
      ) : (
        <p className="mb-3 text-[0.875rem]/[1.25rem] text-pencil">
          {view.subtitle}
        </p>
      )}
      {error ? (
        <p role="alert" className="mb-3 text-[0.9375rem]/[1.375rem]">
          {error}
        </p>
      ) : null}
      {list(view.spending)}
      {view.savings ? (
        <>
          <h3 className="mt-4.5 mb-2 text-title-medium">
            {view.savings.title}
          </h3>
          {list(view.savings.rows)}
        </>
      ) : null}
    </div>
  );
}
