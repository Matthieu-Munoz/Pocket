"use client";

import {
  addMonths,
  type Cents,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
  rangeSyncText,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useConfirmLeave } from "@/ui/pocket/leave-guard";
import { MonthList } from "@/ui/pocket/month-list";
import { monthListRows } from "@/ui/pocket/month-list-logic";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { sharedAxis } from "@/ui/system/shared-axis";
import { monthMark, rangeSyncIcon, swipeStep } from "./bars-logic";
import { MonthName } from "./month-name";
import { SyncSegment } from "./sync-segment";
import { useRangeSyncState } from "./use-range-sync";

/** Which month a page shows and where the others are (bars spec § Header). */
export type MonthNav = {
  /**
   * The month already has operations, though it is still to come for the
   * budget (an account ahead of it): no _Mois à venir : seulement le plan._
   */
  started?: boolean;
  /** Only Plan shows the saved margin alongside each month. */
  spending?: () => ReadonlyMap<MonthKey, Cents>;
  marginFor?: (month: MonthKey) => Cents;
  month: MonthKey;
  /** The budget month today falls in. */
  current: MonthKey;
  /** Today (Europe/Paris) and the rules: the words and the dates. */
  today: IsoDate;
  rules: MonthStartRule[];
  /** First month after setup. */
  min: MonthKey;
  /** 12 months ahead. */
  max: MonthKey;
  /** The shown month is closed. */
  closed?: boolean;
  /** Closed months, for the month list's _Clôturé_. */
  closedMonths?: readonly MonthKey[];
  /** Net change to the shown closed month since its close (the note line). */
  lateChange?: Cents | null;
  /** Links: the URL of another month. */
  hrefFor?: (month: MonthKey) => string;
  /** Buttons (the kit). */
  onChange?: (month: MonthKey) => void;
};

/** The months either side of the shown one, null past either end. */
export function monthSteps(nav: MonthNav): {
  prev: MonthKey | null;
  next: MonthKey | null;
} {
  return {
    prev: nav.month > nav.min ? addMonths(nav.month, -1) : null,
    next: nav.month < nav.max ? addMonths(nav.month, 1) : null,
  };
}

/** The shown month's words, and the range line's sync segment (`useRangeSync`). */
export function useMonthWords(nav: MonthNav) {
  const sync = useRangeSyncState();
  const status = sync ? rangeSyncText(sync) : null;
  const text = monthSwitcherText(nav.month, nav.today, nav.rules, {
    closed: nav.closed ?? false,
    lateChange: nav.lateChange ?? null,
    status,
  });
  return { text, status, syncIcon: sync ? rangeSyncIcon(sync) : null };
}

const VARIANT = {
  /** Accueil's heading: headlineSmall, 21/26 once scrolled, headlineLarge from medium. */
  home: {
    name: "month-name text-headline-small max-medium:group-data-compact/mh:text-headline-small-compact medium:text-headline-large [--name-axes:var(--text-headline-small--font-variation-settings)]",
    range: "month-range text-body-small medium:text-body-medium",
  },
  /** The month strip: titleMedium, titleLarge from medium. */
  strip: {
    name: "text-title-medium medium:text-title-large",
    range: "text-body-small medium:text-body-medium",
  },
} as const;

/**
 * The month heading (bars spec § Header): the name with its state and the
 * range line under it, a button that opens the month list (_Choisir un
 * mois_), the dates too. A horizontal swipe of 40px or more, anywhere on it,
 * steps the month: right is the previous one, left the next.
 */
export function MonthHeading({
  nav,
  variant,
  className,
}: {
  nav: MonthNav;
  variant: keyof typeof VARIANT;
  className?: string;
}) {
  const { month, current, today, rules, min, max } = nav;
  const { text, status, syncIcon } = useMonthWords(nav);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const confirmLeave = useConfirmLeave();
  const anchor = `--month${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const styles = VARIANT[variant];
  // Another month's name and dates come in from its side, as the page's
  // content does (navigation.month.*); at rest as the page shows, or again.
  const name = useRef<HTMLSpanElement>(null);
  const range = useRef<HTMLSpanElement>(null);
  const last = useRef(month);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows, or shows again
  useLayoutEffect(() => {
    last.current = month;
  }, []);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = month;
    if (before === month) return;
    for (const { current: el } of [name, range])
      if (el) sharedAxis(el, month > before ? 1 : -1);
  }, [month]);

  // Unsaved changes on the page ask first (patterns § Leaving unsaved changes).
  const go = (target: MonthKey) =>
    confirmLeave(() => {
      if (nav.hrefFor) router.push(nav.hrefFor(target));
      else nav.onChange?.(target);
    });

  const closed = nav.closed ?? false;
  const rows = monthListRows({
    from: min,
    spending: open ? nav.spending?.() : undefined,
    marginFor: open ? nav.marginFor : undefined,
    to: max,
    selected: month,
    current,
    today,
    rules,
    closedMonths: closed
      ? [...(nav.closedMonths ?? []), month]
      : (nav.closedMonths ?? []),
  });

  return (
    <>
      {/* The whole cell takes the swipe, the name and what is beside it (TD-50). */}
      <span
        className="flex min-w-0 flex-1 touch-pan-y select-none"
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(e) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const step = swipeStep(e.clientX - from.x, e.clientY - from.y);
          if (step === 0) return;
          swiped.current = true;
          const target = addMonths(month, step);
          if (target >= min && target <= max) go(target);
        }}
      >
        {/* The negative start margin lives here, not on the button: on a column
            item it would take 6px off the max-content width and cut the name.
            The dates open the months as the name does (TD-50): the button's
            own click, a key's included, comes up here. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the button in it is the control */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the button in it takes the keys */}
        <span
          className="-ms-1.5 flex max-w-full min-w-0 cursor-pointer flex-col items-start"
          onClick={(e) => {
            // A swipe ends on a click: it stepped the month, it doesn't open
            // the list. A key's click (`detail` 0) follows no swipe.
            const afterSwipe = swiped.current && e.detail > 0;
            swiped.current = false;
            if (!afterSwipe) setOpen(true);
          }}
        >
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={text.spoken}
            className={cx(
              "state-layer flex max-w-full min-w-0 flex-col items-start rounded-medium px-1.5 py-0.5 text-start text-on-surface",
              className,
            )}
            style={{ anchorName: anchor } as CSSProperties}
          >
            <span
              ref={name}
              className={cx("flex max-w-full min-w-0", styles.name)}
            >
              <MonthName
                title={text.title}
                mark={monthMark(month, current, closed)}
                swipe={variant !== "home"}
                // The strip's range never hides: its words are enough.
                syncIcon={variant === "home" ? syncIcon : null}
              />
            </span>
          </button>
          {/* Under the button, not in it: the label says the dates in words
              (_du 5 décembre au 4 janvier_), so the short form is for the eye
              only and the button's visible text stays the start of its name
              (WCAG 2.5.3; axe counts aria-hidden text inside a control). The
              sync's words are a button of their own when they open something. */}
          {text.range !== null || status !== null ? (
            <span
              ref={range}
              className={cx(
                "flex max-w-full ps-1.5 whitespace-nowrap text-on-surface-variant",
                styles.range,
              )}
            >
              {text.range === null ? null : (
                <span aria-hidden className="truncate">
                  {text.range}
                </span>
              )}
              <Reveal
                as="span"
                fade
                show={status !== null}
                swap={status ?? ""}
                className="shrink-0 whitespace-pre"
              >
                {text.range === null ? null : <span aria-hidden>{" · "}</span>}
                <SyncSegment said>{status}</SyncSegment>
              </Reveal>
            </span>
          ) : null}
        </span>
      </span>
      <MonthList
        open={open}
        onClose={() => setOpen(false)}
        title="Choisir un mois"
        rows={rows}
        onSelect={go}
        onBack={text.isCurrent ? undefined : () => go(current)}
        anchor={anchor}
      />
    </>
  );
}
