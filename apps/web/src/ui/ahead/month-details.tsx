"use client";
// An open month of _Mois après mois_ (ahead.md): its four figures, each
// opening on the lines it is made of, what it says of a pot, and the
// end-of-month sentence, opening on the pots and loans it adds up. A line
// leads to its editor on that month, a pot or a loan to its page.
import {
  endOfMonthParts,
  type MonthPlace,
  monthDetails,
  monthPlaces,
  type Outlook,
  projectionText,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { loanHref, potHref } from "@/ui/accounts/account-href";
import { lineEditHref } from "@/ui/activity/action-links";
import { MoneyInText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Chevron } from "@/ui/system/disclosure";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";

type Month = Outlook["months"][number];

/** A pot's or a loan's page in Comptes. */
export const placeHref = ({ kind, id }: Pick<MonthPlace, "kind" | "id">) =>
  kind === "pot" ? potHref(id) : loanHref(id);

/** What a figure or the sentence opens on: a name, its amount, its page. */
function Rows({
  rows,
}: {
  rows: { id: string; name: string; value: string; href: string }[];
}) {
  return (
    <ul className="border-b border-rule">
      {rows.map((r) => (
        <li key={r.id}>
          <Link
            href={r.href}
            prefetch={false}
            className="state-layer focus-inset flex min-h-12 items-center justify-between gap-x-2 rounded-small ps-3 text-object-detail"
          >
            <span className="min-w-0 wrap-anywhere">{r.name}</span>
            <span className="num-pencil shrink-0">
              <MoneyInText text={r.value} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A sentence about a pot or a loan, which it opens. */
function Said({
  href,
  className,
  children,
}: {
  href: string | null;
  className?: string;
  children: ReactNode;
}) {
  if (!href) return <p className={className}>{children}</p>;
  return (
    <p className={className}>
      <Link
        href={href}
        prefetch={false}
        className="touch-target rounded-small hover:underline"
      >
        {children}
        <Icon
          name="chevron_right"
          size={18}
          className="ms-0.5 inline-block align-text-bottom text-pencil"
        />
      </Link>
    </p>
  );
}

export function MonthDetails({
  month: m,
  projections,
  projection,
}: {
  month: Month;
  projections: Outlook["projections"];
  /** The pot or the loan followed through the months (`#pot-…`). */
  projection?: Outlook["projections"][number];
}) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const toggle = (key: string) =>
    setOpen((now) =>
      now.includes(key) ? now.filter((k) => k !== key) : [...now, key],
    );
  const projected = projection && projectionText(m, projection);
  const end = endOfMonthParts(m);
  const places = monthPlaces(m, projections);
  const sentence = end?.map((part, i) =>
    part.strong ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed sentence
      <b key={i}>
        <MoneyInText text={part.text} />
      </b>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: a fixed sentence
      <MoneyInText key={i} text={part.text} />
    ),
  );
  return (
    <>
      {monthDetails(m).map((r) => {
        const row =
          "flex w-full flex-wrap justify-between gap-x-2 border-b border-rule py-2 text-start";
        const value = <span className="num-pencil">{r.value}</span>;
        if (!r.lines.length)
          return (
            <p className={row} key={r.kind}>
              {r.label}
              {value}
            </p>
          );
        const shown = open.includes(r.kind);
        return (
          <div key={r.kind}>
            <button
              type="button"
              aria-expanded={shown}
              onClick={() => toggle(r.kind)}
              className={cx(row, "touch-target focus-inset")}
            >
              <span className="flex items-center gap-1">
                {r.label}
                <Chevron open={shown} size={18} className="text-pencil" />
              </span>
              {value}
            </button>
            <Reveal show={shown}>
              <Rows
                rows={r.lines.map((l) => ({
                  ...l,
                  href: lineEditHref(l.id, m.month),
                }))}
              />
            </Reveal>
          </div>
        );
      })}
      {projected && projection ? (
        <Said href={placeHref(projection)} className="my-2 font-semibold">
          <MoneyInText text={projected} />
        </Said>
      ) : null}
      {m.notes.map((n) => (
        <Said
          key={n.text}
          href={n.potId && placeHref({ kind: "pot", id: n.potId })}
        >
          <MoneyInText text={n.text} />
        </Said>
      ))}
      {sentence ? (
        <div className="my-3 text-body-medium">
          {places.length ? (
            <>
              <button
                type="button"
                aria-expanded={open.includes("end")}
                onClick={() => toggle("end")}
                className="touch-target rounded-small text-start"
              >
                {sentence}
                <Chevron
                  open={open.includes("end")}
                  size={18}
                  className="ms-0.5 inline-block align-text-bottom text-pencil"
                />
              </button>
              <Reveal show={open.includes("end")}>
                <Rows
                  rows={places.map((p) => ({ ...p, href: placeHref(p) }))}
                />
              </Reveal>
            </>
          ) : (
            <p>{sentence}</p>
          )}
        </div>
      ) : null}
    </>
  );
}
