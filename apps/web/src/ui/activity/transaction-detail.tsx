"use client";

import type { PendingTransfer, Transaction } from "@pocket/shared";
import type { KeyboardEvent, ReactNode } from "react";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { addedText, detailRows, detailSubtitle, pendingNote } from "./detail";
import { RowAvatarView } from "./row-avatar";
import { type ActivityWorld, rowView } from "./rows";

export type TransactionDetailProps = {
  tx: Transaction;
  world: ActivityWorld;
  /** The pending transfers: a pot-paid expense shows its own while it waits. */
  pending?: readonly PendingTransfer[];
  headingId: string;
  /** The bar: `arrow_back` below large, then _Modifier_ and `more_vert`. */
  bar: ReactNode;
  /** Escape: back to the row (patterns § List-detail on web, Keyboard). */
  onEscape?: () => void;
  className?: string;
};

/**
 * The transaction's read-only rows (activity.md § Transaction detail; R4):
 * the avatar and line, the amount in `amount.display` ink, its type and
 * day, then _Compte_, _Description_, _Étiquettes_, _Compte pour_ (only when
 * another month) and the pot it was paid with, and when it was added.
 * _Modifier_ opens Add in edit mode; `more_vert` holds _Supprimer_.
 */
export function TransactionDetail({
  tx,
  world,
  pending = [],
  headingId,
  bar,
  onEscape,
  className,
}: TransactionDetailProps) {
  const view = rowView(tx, world);
  const rows = detailRows(tx, world);
  const note = pendingNote(tx, pending, world);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !onEscape) return;
    // A menu or picker open inside handles its own Escape.
    if (event.defaultPrevented) return;
    event.preventDefault();
    onEscape();
  };
  return (
    <article
      aria-labelledby={headingId}
      // Enter on a row moves focus here (patterns § List-detail, Keyboard).
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={cx("pocket-arrive flex flex-col", className)}
    >
      {bar}
      <div className="mt-2 flex items-center gap-4">
        <RowAvatarView avatar={view.avatar} size="row" />
        <h2 id={headingId} className="text-title-large text-on-surface">
          {view.primary}
        </h2>
      </div>
      <div className="ms-14 mt-4 flex flex-col">
        <MoneyText
          cents={view.amount.cents}
          sign={view.amount.sign}
          size="display"
          className={
            view.amount.neutral ? "text-on-surface-variant!" : undefined
          }
        />
        <p className="text-body-medium text-on-surface-variant">
          {detailSubtitle(tx, world.today, world)}
        </p>
      </div>
      <dl className="mt-6 flex flex-col">
        {rows.flatMap((row) =>
          row.label === null
            ? []
            : [
                <div
                  key={row.label}
                  className="flex min-h-list-one-line items-center gap-4 px-4 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 max-[18.75rem]:px-0 max-[18.75rem]:py-2"
                >
                  <dt className="flex w-40 max-[18.75rem]:w-full shrink-0 items-center gap-4 text-body-large text-on-surface-variant">
                    <Icon name={row.icon} className="shrink-0" />
                    {row.label}
                  </dt>
                  <dd className="min-w-0 flex-1 text-body-large text-on-surface max-[18.75rem]:basis-full max-[18.75rem]:ps-10">
                    {row.value}
                  </dd>
                </div>,
              ],
        )}
      </dl>
      {rows.flatMap((row) =>
        row.label === null
          ? [
              <p
                key={row.value}
                className="flex min-h-list-one-line items-center gap-4 px-4 text-body-large text-on-surface"
              >
                <Icon
                  name={row.icon}
                  className="shrink-0 text-on-surface-variant"
                />
                {row.value}
              </p>,
            ]
          : [],
      )}
      {note ? (
        // The linked pending transfer, pencil, and the way to it on Comptes.
        <div className="flex flex-wrap items-center gap-x-4 px-4 ps-14">
          <p className="num-pencil text-body-large text-pencil">{note.text}</p>
          <Button variant="text" href={note.href} className="-ms-3">
            {note.action}
          </Button>
        </div>
      ) : null}
      <p className="mt-6 px-4 text-body-small text-pencil">{addedText(tx)}</p>
    </article>
  );
}
