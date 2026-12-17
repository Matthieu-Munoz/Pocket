"use client";

import {
  type Id,
  OBJECTS_COPY,
  type PocketAccountRow as RowView,
} from "@pocket/shared";
import Link from "next/link";
import { CrossFade } from "@/ui/system/cross-fade";
import { Icon } from "@/ui/system/icon";
import { iconOf } from "./look";
import { Spoken } from "./spoken";

/**
 * The pocket's second page (pocket-objects § Account rows in the pocket):
 * the label, what its two amounts are, then each account today and at the
 * end of its month. Home opens a sheet; Comptes links to a detail. From 130 % text
 * the amounts go under the name. A row with nothing planned shows today alone.
 */
export function PocketAccountRows({
  rows,
  note = null,
  title = OBJECTS_COPY.accounts,
  ...action
}: {
  rows: readonly RowView[];
  /** _aujourd’hui, puis au 4 janv._ */
  note?: string | null;
  title?: string;
} & (
  | { onOpen: (id: Id) => void }
  | { href: (id: Id) => string; current: Id | null }
)) {
  const rowClass =
    "state-layer focus-inset flex min-h-pocket-row w-full items-center gap-2.75 rounded-slip py-1.25 ps-3 pe-2 text-start";
  return (
    <div>
      {title || note ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 ps-pocket-inset pe-8 pt-3.25 text-[1rem]/[1.375rem] font-medium">
          {title}
          {note ? (
            <span className="obj-note text-[0.8125rem]/[1.375rem] font-normal">
              {note}
            </span>
          ) : null}
        </p>
      ) : null}
      <ul className="px-2 pt-0.75">
        {rows.map((row) => {
          const content = (
            <Spoken name={row.spoken}>
              <Icon
                name={iconOf(row.icon)}
                className="[--icon-size:1.375rem]!"
              />
              <span className="flex min-w-0 flex-1 flex-col @min-[17.5rem]/pocket:flex-row @min-[17.5rem]/pocket:items-center @min-[17.5rem]/pocket:gap-2">
                <span className="min-w-0 flex-1 text-[1rem]/[1.3125rem] font-medium wrap-anywhere">
                  {row.name}
                </span>
                <span className="min-w-0 @min-[17.5rem]/pocket:text-end">
                  <span className="block text-amount-account num-ink">
                    <CrossFade quiet text={row.today} align="end" />
                  </span>
                  {row.planned !== null ? (
                    <span className="obj-note block text-[0.875rem]/[1.125rem]">
                      {row.until ? `${row.until} ` : null}
                      <span className="num-pencil">
                        <CrossFade quiet text={row.planned} align="end" />
                      </span>
                    </span>
                  ) : null}
                </span>
              </span>
              <Icon
                name="chevron_right"
                size={20}
                className="-ms-1 opacity-75"
              />
            </Spoken>
          );
          return (
            <li key={row.id}>
              {"href" in action ? (
                <Link
                  className={rowClass}
                  href={action.href(row.id)}
                  aria-current={row.id === action.current ? "page" : undefined}
                >
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  className={rowClass}
                  aria-haspopup="dialog"
                  onClick={() => action.onOpen(row.id)}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
