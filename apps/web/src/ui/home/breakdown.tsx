"use client";

import type { BreakdownRow, BreakdownView, Id, MonthKey } from "@pocket/shared";
import Link from "next/link";
import { useState } from "react";
import { accountHref } from "@/ui/accounts/accounts-view";
import { lineActivityHref } from "@/ui/activity/links";
import { heroBreakdownHref } from "@/ui/close/close-view";
import { MoneyInText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";

type Override = (line: Id, month: MonthKey) => void;

function rowHref({ target, lineId, accountId }: BreakdownRow, month: MonthKey) {
  if (target === "plan") return `/plan?month=${month}`;
  if (target === "activity") return `/activity?month=${month}`;
  if (target === "close") return heroBreakdownHref(month);
  if (target === "line" && lineId) return lineActivityHref(lineId, month);
  if (target === "account" && accountId) return accountHref(accountId);
  return null;
}

function Row({
  row,
  month,
  adjust,
  child,
  onOverride,
}: {
  child?: boolean;
  row: BreakdownRow;
  month: MonthKey;
  adjust?: boolean;
  onOverride?: Override;
}) {
  const [expanded, setExpanded] = useState(
    Boolean(adjust && row.key === "remaining"),
  );
  const of = row.month ?? month;
  const href = rowHref(row, of);
  const total = row.key === "left" || row.subtotal;
  const toggle = Boolean(row.children?.length);
  const edit = row.target === "override" && row.lineId && onOverride;
  const hit = "state-layer absolute inset-0 rounded-small";
  return (
    <>
      <li
        className={cx(
          "relative flex min-h-12 flex-wrap items-center gap-x-3 rounded-small px-2 py-1 text-on-surface",
          total && "mt-1 border-t border-divider",
          (child || row.detail || row.key === "beforePocket") &&
            "ps-5 text-on-surface-variant",
          toggle && "ps-6",
          edit && "ps-9 max-[18.75rem]:ps-6",
        )}
      >
        {toggle || edit ? (
          <button
            type="button"
            className={hit}
            aria-label={row.spoken}
            aria-expanded={toggle ? expanded : undefined}
            aria-haspopup={edit ? "dialog" : undefined}
            onClick={() => {
              if (toggle) setExpanded(!expanded);
              else if (row.lineId) onOverride?.(row.lineId, of);
            }}
          >
            <Icon
              className={cx(
                "absolute top-1/2 -translate-y-1/2 text-primary",
                edit ? "start-3 max-[18.75rem]:start-0" : "start-0",
              )}
              size={18}
              name={edit ? "edit" : expanded ? "expand_less" : "expand_more"}
            />
          </button>
        ) : href ? (
          <Link href={href} aria-label={row.spoken} className={hit} />
        ) : (
          <span className="sr-only">{row.spoken}</span>
        )}
        <span
          aria-hidden
          className={cx(
            "grow basis-[min-content] text-start",
            total ? "text-title-small" : "text-body-medium",
            (edit || toggle) && "text-primary",
          )}
        >
          {row.label}
        </span>
        <span
          aria-hidden
          className={cx(
            "num-ink ms-auto text-ink whitespace-nowrap",
            total ? "text-amount-body" : "text-amount-small",
          )}
        >
          {row.text}
        </span>
      </li>
      {expanded &&
        row.children?.map((child, index) => {
          const key = `${child.key}-${child.lineId ?? child.accountId ?? index}-${child.month ?? of}`;
          return (
            <Row
              child
              key={key}
              row={child}
              month={of}
              onOverride={onOverride}
            />
          );
        })}
    </>
  );
}

export function BreakdownRows({
  view,
  month,
  adjust,
  onOverride,
}: {
  view: BreakdownView;
  month: MonthKey;
  adjust?: boolean;
  onOverride?: Override;
}) {
  return (
    <>
      <ul className="flex flex-col">
        {view.rows.map((row, index) => {
          const key = `${row.key}-${row.lineId ?? row.accountId ?? index}-${row.month ?? month}`;
          return (
            <Row
              key={key}
              row={row}
              month={month}
              adjust={adjust}
              onOverride={onOverride}
            />
          );
        })}
      </ul>
      {view.perDay || view.week || view.note ? (
        <div className="mt-2 flex flex-col gap-1 px-2 text-body-medium text-on-surface-variant">
          {view.perDay ? (
            <p>
              <MoneyInText text={view.perDay} />
            </p>
          ) : null}
          {view.week ? (
            <p>
              <MoneyInText text={view.week} />
            </p>
          ) : null}
          {view.note ? (
            <p>
              <MoneyInText text={view.note} />
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
