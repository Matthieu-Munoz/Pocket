"use client";

import { CLOTURE_COPY } from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, type Ref, useId, useRef } from "react";
import { percent } from "@/ui/objects/look";
import { TotalFigure } from "@/ui/objects/total-figure";
import { MoneyInText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Chevron, Disclosure } from "@/ui/system/disclosure";
import { ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { Reveal } from "@/ui/system/reveal";
import { useShownMark } from "@/ui/system/use-shown-mark";
import type { CloseDetailView, ClosePocketView } from "./close-lock";
import { pocketSpoken } from "./close-lock";
import "./lock.css";

/** The page's h1: focus goes there once nothing is left, and after a reopen. */
export const LOCK_TITLE = "lock-title";

/**
 * Clôture's and Point de la semaine's page (cloture-point lock): no dock on
 * a phone (the shell's full-screen hook), the header, then on a computer
 * the slips and the pocket on the left and the detail on the right (it
 * follows the pocket's move only where it is under it: SlipGlide).
 */
export function LockPage({
  header,
  pocket,
  detail,
  children,
}: {
  header: ReactNode;
  pocket: ReactNode;
  detail: ReactNode;
  /** Its sheets and dialogs. */
  children?: ReactNode;
}) {
  const page = useRef<HTMLDivElement>(null);
  const mark = useShownMark(page, "data-plan-detail");
  return (
    <div
      ref={page}
      {...mark}
      className="mx-auto flex w-full max-w-310 flex-col px-4 pb-10 medium:px-6 expanded:px-8"
    >
      {header}
      <div className="flex flex-col gap-6 expanded:grid expanded:grid-cols-[minmax(0,26.25rem)_minmax(0,1fr)] expanded:items-start expanded:gap-16">
        <div className="flex min-w-0 flex-col gap-6">{pocket}</div>
        <div
          data-follows-pocket=""
          className="flex min-w-0 flex-col gap-6 expanded:-mt-1.5"
        >
          {detail}
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * × while open (what is done is kept), a back arrow once finished; the
 * title over its dates; a menu at the end (a closed month's _Rouvrir_).
 * From medium the navigation is there: no × nor back arrow.
 */
export function LockHeader({
  title,
  sub,
  done,
  onLeave,
  leaveLabel,
  menu,
}: {
  title: string;
  sub: string;
  done: boolean;
  onLeave: () => void;
  leaveLabel: string;
  menu?: ReactNode;
}) {
  return (
    <header className="flex min-h-16.5 flex-wrap items-center gap-x-1.5 py-2 medium:pt-8.5 medium:pb-5">
      <span className="-ms-2 medium:hidden">
        <IconButton
          icon={done ? "arrow_back" : "close"}
          label={leaveLabel}
          onClick={onLeave}
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <h1
          id={LOCK_TITLE}
          tabIndex={-1}
          className="text-headline-small text-on-surface focus:outline-none medium:text-headline-large"
        >
          {title}
        </h1>
        <p className="text-body-small text-on-surface-variant medium:text-body-medium">
          {sub}
        </p>
      </div>
      {menu ? (
        <span className={cx("ms-auto shrink-0", ICON_END)}>{menu}</span>
      ) : null}
    </header>
  );
}

/** A slip's question: its title (focus lands there after an answer) and what sits at its end. */
export function SlipTitle({
  id,
  children,
  end,
}: {
  id: string;
  children: ReactNode;
  end?: ReactNode;
}) {
  return (
    <div className="cl-slip-title">
      <h2
        id={id}
        tabIndex={-1}
        data-slip-title=""
        className="min-w-min flex-1 focus:outline-none"
      >
        {children}
      </h2>
      {end ? (
        <span className="ms-auto shrink-0 num-ink whitespace-nowrap">
          {end}
        </span>
      ) : null}
    </div>
  );
}

/**
 * What moved between the review and _Clôturer_, over the front slip's
 * question (`controls.dependent.open`): the snackbar said the month wasn't
 * closed, focus lands here on what to look at. Gone with the next answer.
 */
export function CloseChanges({
  ref,
  texts,
}: {
  ref: Ref<HTMLDivElement>;
  texts: readonly string[];
}) {
  const title = useId();
  return (
    <Reveal show={texts.length > 0}>
      {/* biome-ignore lint/a11y/useSemanticElements: not a group of fields */}
      <div
        ref={ref}
        role="group"
        aria-labelledby={title}
        tabIndex={-1}
        className="pb-4 text-body-medium text-on-surface-variant focus:outline-none"
      >
        <p id={title} className="text-label-large text-on-surface">
          {CLOTURE_COPY.changed}
        </p>
        <ul className="mt-1">
          {texts.map((text) => (
            <li key={text}>
              <MoneyInText text={text} />
            </li>
          ))}
        </ul>
      </div>
    </Reveal>
  );
}

/** The pocket's front: its label, the one figure, what is under it, Plan's bar. */
export function ClosePocketFront({ view }: { view: ClosePocketView }) {
  return (
    <div className="px-pocket-inset pt-3.25">
      <p className="text-object-name">{view.label}</p>
      <span className="sr-only">{pocketSpoken(view)}</span>
      <div aria-hidden>
        <TotalFigure
          amount={view.amount}
          animate
          tone={view.pencil ? "pencil" : "ink"}
        />
      </div>
      <p className="obj-note text-object-detail">
        <MoneyInText text={view.under} />
      </p>
      <CloseSplit split={view.split} />
    </div>
  );
}

/**
 * Plan's bar with what really happened (one image, said once): fixed,
 * everyday, unplanned (a dashed outline), savings, then the leftover in
 * yellow; over, the income marker _tes revenus_.
 */
function CloseSplit({
  split,
  incomeWord = "tes revenus",
}: {
  split: ClosePocketView["split"];
  incomeWord?: string;
}) {
  return (
    <div
      role="img"
      aria-label={split.spoken}
      className="cl-split"
      data-over={split.marker !== null || undefined}
    >
      {split.parts.map((part, at) => (
        <span
          key={part.kind}
          className="cl-sg"
          data-kind={part.kind}
          style={{ inlineSize: percent(part.ratio) }}
        >
          <i />
          {part.label ? (
            <span
              aria-hidden
              className={cx(
                // Too narrow for the words: the picture alone (its name says them).
                "obj-note mt-1.75 min-h-9 text-object-caption-loose [text-wrap:balance] max-slim:hidden",
                at === split.parts.length - 1
                  ? "flex justify-end text-end"
                  : "block",
                part.ratio < 0.13 &&
                  part.kind !== "savings" &&
                  at !== split.parts.length - 1 &&
                  "invisible",
              )}
            >
              {part.label}
            </span>
          ) : null}
        </span>
      ))}
      {split.marker === null ? null : (
        <span
          aria-hidden
          className="pointer-events-none absolute -top-2 h-15 border-s-2 border-hero-swipe"
          style={{ left: percent(split.marker) }}
        >
          <b
            className="absolute -end-0.5 -top-4 rounded-extra-small bg-hero-swipe px-1.75 py-px text-object-caption-loose font-[550] whitespace-nowrap text-on-hero-swipe"
            style={{ translate: split.marker < 0.4 ? "90% 0" : undefined }}
          >
            {incomeWord}
          </b>
        </span>
      )}
    </div>
  );
}

/** Led to its operation when it is one: the same look, and a link. */
function DetailLink({
  href,
  className,
  children,
}: {
  href?: string | null;
  className: string;
  children: ReactNode;
}) {
  return href ? (
    <Link
      href={href}
      prefetch={false}
      className={cx("state-layer focus-inset rounded-small", className)}
    >
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** A line of an opened group; a link's face reaches past its words. */
function DetailRow({ href, children }: { href?: string; children: ReactNode }) {
  return (
    <DetailLink
      href={href}
      className={cx(
        "flex flex-wrap justify-between gap-x-3",
        href && "-mx-2 -my-1 px-2 py-1",
      )}
    >
      {children}
    </DetailLink>
  );
}

/**
 * _Novembre en détail_: one sum, a row opens on its lines (a `<details>`),
 * the plan in pencil beside the amount only when they differ; then the
 * leftover on the highlighter, and a late purchase in one line under it.
 */
export function CloseDetail({
  view,
  late,
  open,
}: {
  view: CloseDetailView;
  late: { text: string; href: string | null } | null;
  /** The groups open at first (a computer: _Au fil du mois_). */
  open?: readonly string[];
}) {
  return (
    <section aria-labelledby="close-detail" className="flex flex-col">
      <h2
        id="close-detail"
        className="flex min-h-11 items-end pb-1 text-title-medium text-on-surface"
      >
        {view.title}
      </h2>
      <div className="cl-calc">
        {view.groups.map((group) => {
          const amount = (
            <b
              className={cx(
                "ms-auto whitespace-nowrap font-semibold",
                group.pencil ? "num-pencil text-pencil" : "num-ink",
              )}
            >
              {group.amount}
            </b>
          );
          if (group.rows.length === 0)
            return (
              <div
                key={group.key}
                className="flex min-h-12.5 flex-wrap items-center gap-x-1.5 border-b border-outline-variant ps-6.5 text-body-large text-on-surface"
              >
                <span className="flex-1">{group.label}</span>
                {amount}
              </div>
            );
          return (
            <Disclosure
              key={group.key}
              open={open?.includes(group.key) || undefined}
              summaryClassName="flex-wrap text-body-large text-on-surface"
              summary={
                <>
                  <Chevron />
                  <span className="flex-1">{group.label}</span>
                  {amount}
                </>
              }
            >
              <ul className="flex flex-col gap-2 pb-3.5 ps-6.5 text-body-medium text-on-surface">
                {group.rows.map((row, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: names may repeat
                    key={i}
                  >
                    <DetailRow href={row.href}>
                      <span className="min-w-0 wrap-anywhere">
                        {row.name}
                        <Reveal as="span" show={row.note !== null}>
                          <small className="block text-body-small text-pencil">
                            <MoneyInText text={row.note ?? ""} />
                          </small>
                        </Reveal>
                      </span>
                      <span className="ms-auto shrink-0 text-end whitespace-nowrap num-ink">
                        {row.plan ? (
                          <small className="me-2 text-body-small num-pencil text-pencil italic">
                            {row.plan}
                          </small>
                        ) : null}
                        {row.amount}
                      </span>
                    </DetailRow>
                  </li>
                ))}
              </ul>
            </Disclosure>
          );
        })}
        <p className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 text-body-large font-semibold text-on-surface">
          <span>{view.total.label}</span>
          <b
            className={cx(
              "cl-total px-2.5 py-0.75 text-title-large font-[650]",
              view.total.pencil ? "num-pencil" : "num-ink",
            )}
          >
            {view.total.amount}
          </b>
        </p>
      </div>
      {late ? (
        <div className="mt-2 text-body-medium text-on-surface-variant">
          <DetailLink href={late.href} className="-my-2 inline-block py-2">
            <MoneyInText text={late.text} />
          </DetailLink>
        </div>
      ) : null}
    </section>
  );
}
