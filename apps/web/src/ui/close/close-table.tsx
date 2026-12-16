"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { OverTag } from "@/ui/pocket/line-bar";
import { MoneyInText } from "@/ui/pocket/money-text";
import { TOTAL_AMOUNT, TOTAL_LABEL } from "@/ui/pocket/total-row";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { CLOSE_TEXT } from "./close-copy";
import type {
  CloseRowView,
  CloseTableView,
  EquationRowView,
} from "./close-view";

/**
 * The close's table (month-close.md § Web layout; pocket-components § Close
 * line row, web): _Ligne_, _Réel_, _Prévu_, _Différence_, 40px rows. Each
 * kind is a row group whose header row names it (an h3, real in ink and
 * planned in pencil, the shared total row's look: audit C2); lines follow in plan order, each a link to Activity
 * for that line and month; the items skipped at close stay as rows of their
 * kind (_Pas ce mois-ci_, _68 € d’habitude_); _Hors plan_ reads like a kind
 * (_rien de prévu_). Lines equal to their plan wait under _Toutes les
 * lignes_ until it is expanded. The table ends with its equation, on the
 * _Réel_ column, down to _Reste du mois_ (audit C3).
 *
 * Below 600 px (month-close.md: compact uses the Android steps; audit C4)
 * each row stacks as the Android close line row: the name and its real
 * amount, then _prévu 150 €_ with the words beside it when they fit, else
 * under it; a kind reads _Dépenses à date fixe 1 191,68 € sur 1 188,48 €_. The column
 * headers go; the words they said come before each planned figure.
 */
const DIFF = "max-medium:hidden";
const STACK_TABLE = "max-medium:block";
const STACK_ROW =
  "max-medium:flex max-medium:h-auto max-medium:flex-wrap max-medium:items-baseline max-medium:gap-x-2 max-medium:py-2";
const STACK_NAME = "max-medium:flex-auto";
/** A line's second line, compact: _prévu 68 € +3,20 €_ and the words. */
const STACK_SECOND =
  "max-medium:basis-full max-medium:whitespace-normal max-medium:text-start";
/** The words beside _prévu_, compact only; their own column from medium. */
const COMPACT_WORDS = "medium:hidden";
/** The words before a planned figure, shown only when the row stacks. */
function PlannedBefore({ kind }: { kind: "line" | "kind" }) {
  return (
    <span className="hidden text-body-small text-on-surface-variant max-medium:inline">
      {CLOSE_TEXT.plannedBefore[kind]}{" "}
    </span>
  );
}
/** Overspend words in ink (`pocket.over`): a tone step, never a color. */
const wordsColor = (row: CloseRowView) =>
  row.over ? "text-over" : "text-on-surface-variant";

export function CloseTable({ table }: { table: CloseTableView }) {
  const [all, setAll] = useState(false);
  const bodyId = useId();
  return (
    <div className="-mx-2 overflow-x-auto">
      <table
        id={bodyId}
        className={cx("w-full border-collapse text-start", STACK_TABLE)}
      >
        <thead className="max-medium:hidden">
          <tr className="h-10 text-label-large text-on-surface-variant">
            <th scope="col" className="px-2 text-start font-medium">
              {CLOSE_TEXT.columns.line}
            </th>
            <th scope="col" className="px-2 text-end font-medium">
              {CLOSE_TEXT.columns.real}
            </th>
            <th scope="col" className="px-2 text-end font-medium">
              {CLOSE_TEXT.columns.planned}
            </th>
            <th scope="col" className={cx("px-2 text-start font-medium", DIFF)}>
              {CLOSE_TEXT.columns.diff}
            </th>
          </tr>
        </thead>
        {table.kinds.map((kind) => (
          <tbody key={kind.kind} className={STACK_TABLE}>
            <tr className={cx("h-10 border-t border-divider", STACK_ROW)}>
              <th
                scope="row"
                className={cx("px-2 text-start font-normal", STACK_NAME)}
              >
                <h3 className={TOTAL_LABEL}>{kind.label}</h3>
              </th>
              <td
                className={cx(
                  "px-2 text-end num-ink text-ink whitespace-nowrap",
                  TOTAL_AMOUNT,
                )}
              >
                {kind.real}
              </td>
              {/* Compact: one amount column (the real); the plan goes
                  under the name (audit question 3). */}
              <td
                className={cx("px-2 text-end whitespace-nowrap", STACK_SECOND)}
              >
                <PlannedBefore kind="kind" />
                <span className={cx("num-pencil text-pencil", TOTAL_AMOUNT)}>
                  {kind.planned}
                </span>
              </td>
              <td className={DIFF} />
            </tr>
            {kind.shown.map((row) => (
              <LineRow key={row.lineId} row={row} />
            ))}
            {all
              ? kind.hidden.map((row) => <LineRow key={row.lineId} row={row} />)
              : null}
          </tbody>
        ))}
        <tbody className={STACK_TABLE}>
          <tr
            className={cx("relative h-10 border-t border-divider", STACK_ROW)}
          >
            <th
              scope="row"
              className={cx("px-2 text-start font-normal", STACK_NAME)}
            >
              <h3 className={TOTAL_LABEL}>
                <Link
                  href={table.unplannedHref}
                  className="state-layer rounded-small after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {table.unplanned.label}
                </Link>
              </h3>
            </th>
            <td
              className={cx(
                "px-2 text-end num-ink text-ink whitespace-nowrap",
                TOTAL_AMOUNT,
              )}
            >
              {table.unplanned.real}
            </td>
            {/* Like a kind (C3): rien de prévu where the plan goes, its
                count where the words go (compact: one line under its name). */}
            <td className={cx("px-2 text-end text-body-medium", STACK_SECOND)}>
              <span className="text-pencil">{table.unplanned.planned}</span>
              <span
                className={cx(COMPACT_WORDS, "text-on-surface-variant")}
              >{` · ${table.unplanned.meta}`}</span>
            </td>
            <td
              className={cx(
                "px-2 text-body-medium text-on-surface-variant",
                DIFF,
              )}
            >
              {table.unplanned.meta}
            </td>
          </tr>
        </tbody>
        {table.hiddenCount > 0 ? (
          <tbody className={STACK_TABLE}>
            <tr className={STACK_TABLE}>
              <td colSpan={4} className={cx("pt-2", STACK_TABLE)}>
                <button
                  type="button"
                  aria-expanded={all}
                  aria-controls={bodyId}
                  onClick={() => setAll((v) => !v)}
                  className="state-layer flex min-h-touch-target items-center gap-1 rounded-full px-3 text-label-large text-primary focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {CLOSE_TEXT.allLines}
                  <Icon
                    name="expand_more"
                    size={18}
                    className={cx(
                      "motion-safe:transition-transform",
                      all && "rotate-180",
                    )}
                  />
                </button>
              </td>
            </tr>
          </tbody>
        ) : null}
        {/* Read once, as a list, by the sentence after the table. */}
        <tbody aria-hidden="true" className={STACK_TABLE}>
          {table.equation.rows.map((row, i) => (
            <EquationRow key={row.label} row={row} first={i === 0} />
          ))}
        </tbody>
      </table>
      <p className="sr-only">{table.equation.spoken}</p>
    </div>
  );
}

/**
 * One term of the equation: its label on the _Ligne_ column, its real
 * figure with the operator on the _Réel_ column (ink, `amount.body`); the
 * result after a rule (`outlineVariant`), weight 600.
 */
function EquationRow({ row, first }: { row: EquationRowView; first: boolean }) {
  const weight = row.result ? "font-semibold" : null;
  return (
    <tr
      className={cx(
        "h-8",
        first && "*:pt-4",
        row.result && "h-10 border-t border-outline-variant",
        STACK_ROW,
        "max-medium:py-1",
      )}
    >
      <td
        className={cx(
          "px-2 text-start text-body-medium text-on-surface",
          STACK_NAME,
          weight,
        )}
      >
        {row.label}
      </td>
      <td
        className={cx(
          "px-2 text-end text-amount-body num-ink text-ink whitespace-nowrap",
          weight,
        )}
      >
        {row.amount}
      </td>
      <td colSpan={2} className={DIFF} />
    </tr>
  );
}

function LineRow({ row }: { row: CloseRowView }) {
  return (
    <tr className={cx("relative h-10 hover:bg-on-surface/8", STACK_ROW)}>
      <th
        scope="row"
        className={cx("ps-6 pe-2 text-start font-normal", STACK_NAME)}
      >
        <Link
          href={row.href}
          className="text-body-medium text-on-surface after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-primary"
        >
          {row.name}
        </Link>
        {/* Over its plan: Home's `+20 €` tag (round 2, item 7) under the
            name from medium, so _Prévu_ keeps one aligned figure per row
            (audit question 4); not spoken (the difference says it). */}
        {row.overTag ? (
          <span aria-hidden="true" className="block pb-1 max-medium:hidden">
            <OverTag>{row.overTag}</OverTag>
          </span>
        ) : null}
      </th>
      <td className="px-2 text-end text-amount-small num-ink text-ink whitespace-nowrap">
        {row.real}
      </td>
      <td
        className={cx(
          "px-2 text-end whitespace-nowrap",
          STACK_SECOND,
          "max-medium:ps-6",
        )}
      >
        {/* Compact: _prévu 68 €_ and the tag, then the words under them
            (audit question 3). */}
        <span className="max-medium:flex max-medium:flex-col max-medium:items-start max-medium:gap-y-0.5">
          <span className="inline-flex items-baseline gap-1.5">
            <PlannedBefore kind="line" />
            <span className="text-amount-small num-pencil text-pencil font-(--pencil-amount-small-font-weight)">
              {row.planned}
            </span>
            {row.overTag ? (
              <span aria-hidden="true" className="medium:hidden">
                <OverTag>{row.overTag}</OverTag>
              </span>
            ) : null}
          </span>
          <span
            className={cx(COMPACT_WORDS, "text-body-medium", wordsColor(row))}
          >
            <Difference row={row} />
          </span>
        </span>
      </td>
      <td className={cx("px-2 text-body-medium", wordsColor(row), DIFF)}>
        <Difference row={row} />
      </td>
    </tr>
  );
}

/** The words: an amount in them through MoneyInText; a skipped item's usual amount in pencil. */
function Difference({ row }: { row: CloseRowView }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      {row.icon ? <Icon name={row.icon} size={18} /> : null}
      <span>
        <MoneyInText text={row.difference} />
        {row.usual ? (
          <>
            {" · "}
            <span className="text-pencil">
              <MoneyInText text={row.usual} pencil />
            </span>
          </>
        ) : null}
      </span>
    </span>
  );
}
