"use client";

import {
  type BreakdownView,
  type HeroView,
  HOME_COPY,
  type MonthKey,
  OVER_HERO_HATCH,
  RECAP_DEPTH,
} from "@pocket/shared";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useId, useRef } from "react";
import { afterCloseHref } from "@/ui/activity/query";
import { heroBreakdownHref } from "@/ui/close/close-view";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { PocketShape } from "@/ui/system/pocket-shape";
import { RollingDigits, useHeroMotion } from "./hero-motion";
import { lastToRest, rollColumns } from "./hero-motion-logic";

/** `785` and `,65 €`: the cents take the half-size hero style. */
export function heroParts(text: string): { euros: string; cents: string } {
  const comma = text.lastIndexOf(",");
  return comma < 0
    ? { euros: text, cents: "" }
    : { euros: text.slice(0, comma), cents: text.slice(comma) };
}

/**
 * Steps down with the card's width to the hero style's floor (shrink-to-fit),
 * and under it in a card too narrow for that (a phone at 200 %). Past six
 * characters of euros (_−11 009_) a phone steps down further, so the swipe
 * stays on the card; a wide card keeps the full size.
 */
function heroSizes(euros: string): {
  euros: CSSProperties;
  cents: CSSProperties;
} {
  const fit = euros.length > 6 ? Math.round(550 / euros.length) / 100 : 1;
  const size = (floor: string, cqi: number, top: string): CSSProperties => ({
    fontSize: `clamp(min(${floor}, ${cqi + cqi / 9}cqi) * ${fit}, ${cqi}cqi * ${fit}, ${top})`,
    lineHeight: 1.05,
  });
  return {
    euros: size(
      "var(--text-amount-hero--min-font-size)",
      18,
      "var(--text-amount-hero)",
    ),
    cents: size(
      "var(--text-amount-hero--min-font-size) / 2",
      9,
      "var(--text-amount-hero-cents)",
    ),
  };
}

/** The swipe's shape: tilted −2°, hand-drawn corners, around the whole number. */
const SWIPE_SHAPE =
  "absolute -inset-x-3 -inset-y-2 -z-10 -rotate-2 [border-radius:0.5rem_0.9rem_0.6rem_1rem/0.8rem_0.5rem_0.9rem_0.6rem]";

/** `pocket.onBrand` at `alpha` (0 to 1). */
const onBrand = (alpha: number) =>
  `color-mix(in srgb, var(--color-on-brand) ${Math.round(alpha * 100)}%, transparent)`;

/**
 * The negative swipe (round 2, item 7): the yellow swipe's shape and tilt,
 * hatched with `pocket.onBrand` stripes at 38 % (2.5px every 7px) on the
 * blue, with a 2px `pocket.onBrand` outline at 55 % (`OVER_HERO_HATCH`).
 */
const OVER_SWIPE: CSSProperties = {
  backgroundImage: `repeating-linear-gradient(${OVER_HERO_HATCH.angle}deg, ${onBrand(OVER_HERO_HATCH.alpha)} 0 ${OVER_HERO_HATCH.line}px, transparent ${OVER_HERO_HATCH.line}px ${OVER_HERO_HATCH.period}px)`,
  border: `${OVER_HERO_HATCH.outline}px solid ${onBrand(OVER_HERO_HATCH.outlineAlpha)}`,
};

/** The figure's digits: euros in the hero style, cents at half its size. */
function Digits({
  text,
  pencil,
  from = null,
}: {
  text: string;
  pencil: boolean;
  /** Rolling from this figure (06-motion § The signature moment). */
  from?: string | null;
}) {
  const { euros, cents } = heroParts(text);
  const sizes = heroSizes(euros);
  const columns = from === null ? null : rollColumns(from, text);
  const last = columns ? lastToRest(columns) : -1;
  return (
    <>
      <span
        className={cx(
          "text-amount-hero",
          pencil &&
            "font-(--pencil-amount-hero-font-weight) [font-variation-settings:var(--pencil-amount-hero-font-variation-settings)]",
        )}
        style={sizes.euros}
      >
        {columns ? (
          <RollingDigits columns={columns.slice(0, euros.length)} last={last} />
        ) : (
          euros
        )}
      </span>
      {cents ? (
        <span
          className={cx(
            "text-amount-hero-cents",
            pencil &&
              "font-(--pencil-amount-hero-cents-font-weight) [font-variation-settings:var(--pencil-amount-hero-cents-font-variation-settings)]",
          )}
          style={sizes.cents}
        >
          {columns ? (
            <RollingDigits columns={columns.slice(euros.length)} last={last} />
          ) : (
            cents
          )}
        </span>
      ) : null}
    </>
  );
}

/**
 * The hero's figure: on its swipe (current month, positive), on the hatched
 * swipe (negative), on the card, or in pencil. After the person's own change
 * its digits roll to the new number and the swipe follows its width; a sync
 * (or reduced motion) cross-fades it (06-motion § The signature moment).
 */
function Figure({
  view,
  month,
  answer,
  card,
  live,
}: {
  view: HeroView;
  month: MonthKey;
  answer: unknown;
  card: string;
  live: boolean;
}) {
  const pencil = view.look === "pencil";
  const box = useRef<HTMLSpanElement>(null);
  const { motion, waits, end } = useHeroMotion(box, {
    month,
    text: view.text,
    rolls: !pencil,
    answer,
    card,
    live,
  });
  const swipe = motion?.kind === "roll" ? motion.swipe : null;
  return (
    <span
      ref={box}
      aria-hidden
      data-motion={motion?.kind}
      style={
        // Saved from a dialog over Home: the roll starts once it has left.
        motion && waits
          ? ({ "--roll-delay": "var(--duration-exit)" } as CSSProperties)
          : undefined
      }
      className={cx(
        "relative isolate inline-block whitespace-nowrap",
        (view.look === "swipe" || view.look === "over") && "mx-3 my-2",
      )}
      onAnimationEnd={(event) => {
        const { dataset } = event.target as HTMLElement;
        if (dataset.last !== undefined) end();
      }}
    >
      {view.look === "swipe" ? (
        // The highlighter, drawn in from its start edge on arrival (a clip,
        // never a scale); reduced motion: there.
        <span
          className={cx(
            SWIPE_SHAPE,
            "bg-hero-swipe [clip-path:inset(0)] motion-safe:transition-[clip-path] motion-safe:duration-(--duration-spatial-slow) motion-safe:ease-spatial-slow motion-safe:starting:[clip-path:inset(0_100%_0_0)]",
            swipe && "m-swipe-follow",
          )}
          style={
            swipe
              ? ({
                  "--swipe-start": `${swipe.start}px`,
                  "--swipe-end": `${swipe.end}px`,
                } as CSSProperties)
              : undefined
          }
        />
      ) : null}
      {view.look === "over" ? (
        // Fades in where the yellow one was; reduced motion: there.
        <span
          className={cx(
            SWIPE_SHAPE,
            "motion-safe:transition-opacity motion-safe:duration-(--duration-effects-slow) motion-safe:ease-effects-slow motion-safe:starting:opacity-0",
          )}
          style={OVER_SWIPE}
        />
      ) : null}
      <span
        className={cx(
          view.look === "swipe" && "text-on-hero-swipe",
          (view.look === "ink" || view.look === "over") && "text-on-brand",
          // Planned: slanted, brandPencil, the hero's pencil weight.
          pencil && "text-brand-pencil",
        )}
      >
        {motion?.kind === "fade" ? (
          <>
            <span
              data-last=""
              className="m-crossfade-out absolute inset-y-0 start-0"
            >
              <Digits text={motion.from} pencil={pencil} />
            </span>
            <span className="m-crossfade">
              <Digits text={view.text} pencil={pencil} />
            </span>
          </>
        ) : (
          <Digits
            key={motion?.from}
            text={view.text}
            pencil={pencil}
            from={motion?.from}
          />
        )}
      </span>
    </span>
  );
}

/** _30,21 €_ over _par jour_ at compact, side by side from 600px (§ Summary figures). */
function SummaryFigure({
  figure,
  label,
  month,
}: {
  figure: string;
  label: string;
  month: MonthKey;
}) {
  return (
    <span className="flex min-w-0 flex-col items-center medium:flex-row medium:items-baseline medium:gap-1">
      <span className="text-amount-title num-ink text-on-brand">
        <CrossFade text={figure} scope={month} align="center" quiet />
      </span>
      <span className="text-body-medium text-brand-pencil">{label}</span>
    </span>
  );
}

/** Home on a future month (09-content § Buttons and actions). */
const AHEAD_LINK = "Voir les mois à venir";

/** A breakdown row's destination (rows tap through to Plan or Activity). */
function rowHref(
  target: "plan" | "activity" | "close" | null,
  month: MonthKey,
): string | null {
  if (target === "plan") return `/plan?month=${month}`;
  if (target === "activity") return `/activity?month=${month}`;
  if (target === "close") return heroBreakdownHref(month);
  return null;
}

/**
 * The hero card (pocket-components § Hero amount, § Summary figures): the
 * screen's one brand surface, its label, the figure (a button that opens
 * _D’où vient ce chiffre_, a popover anchored to it), per day and this
 * week, or the state's sentence, status line and one on-brand text button.
 * A polite live region says `announcement` (Home decides when: `heroVoice`).
 */
export function HeroCard({
  view,
  breakdown,
  month,
  announcement,
  onMove,
  link = null,
  aheadLink = false,
  children,
  contributorHref = null,
  answer = null,
  card = "month",
  live = true,
}: {
  /** Whose figure it is, among Home's pages: the month's or an account's id. */
  card?: string;
  /** The page on screen: only its figure moves. */
  live?: boolean;
  /** The month's reading the view comes from: a new one ends the wait for an own change. */
  answer?: unknown;
  view: HeroView;
  /**
   * A negative current month's biggest contributor (`view.contributor`,
   * audit M1): where its named part leads, Activity on that line or on hors
   * plan for the month. Null: the sentence stays plain.
   */
  contributorHref?: string | null;
  /**
   * The card's text button to another screen (home.md § States): _Clôturer
   * novembre_ on a past month not closed, _Voir la clôture_ on a closed one.
   */
  link?: { label: string; href: string } | null;
  /** Null: the figure isn't a button (a closed or future month). */
  breakdown: BreakdownView | null;
  month: MonthKey;
  /** What the live region says: the new figure after the user's change, else empty. */
  announcement: string;
  onMove: () => void;
  /** A future month: _Voir les mois à venir_ under the figure (home.md § States). */
  aheadLink?: boolean;
  /** Last on the card: the recap's rows. */
  children?: ReactNode;
}) {
  const id = useId();
  const popoverId = `${id}-detail`;
  const titleId = `${id}-detail-title`;
  const anchor = `--hero${id.replace(/[^a-zA-Z0-9]/g, "")}`;

  const figure = (
    <Figure view={view} month={month} answer={answer} card={card} live={live} />
  );
  const trigger = (content: ReactNode, label: string, className?: string) =>
    breakdown ? (
      // Named by its spoken text (the drawn figure is hidden from it), so the
      // name says the amount the way it is read, not "785,65 €".
      <button
        type="button"
        popoverTarget={popoverId}
        aria-description={HOME_COPY.details}
        aria-haspopup="dialog"
        className={cx(
          "state-layer -mx-2 min-h-touch-target rounded-medium px-2 focus-visible:outline-on-brand medium:text-start",
          className,
        )}
      >
        {content}
        <span className="sr-only">{label}</span>
      </button>
    ) : (
      <div className={cx("-mx-2 px-2", className)}>
        {content}
        <span className="sr-only">{label}</span>
      </div>
    );

  return (
    <PocketShape
      tone="brand"
      topRadius={16}
      depth={children ? RECAP_DEPTH : undefined}
      // Centered on compact, as on Android (audit M6); from 600px it starts at
      // the page's edge, like a page title.
      className="flex flex-col items-center px-4 pt-6 pb-14 text-center [container-type:inline-size] medium:items-start medium:px-6 medium:text-start"
    >
      {view.title ? (
        // An account's page: its name, then what the figure is.
        <>
          <h2 className="text-title-medium text-on-brand">{view.title}</h2>
          <p className="text-label-large text-brand-pencil">{view.label}</p>
        </>
      ) : (
        <h2 className="text-label-large text-on-brand">{view.label}</h2>
      )}
      <div className="mt-2" style={{ anchorName: anchor } as CSSProperties}>
        {trigger(figure, view.spoken)}
      </div>
      {/* The state's sentence, then the figures under it (Hero amount, zero). */}
      {view.sentence ? (
        <p
          className={cx(
            "mt-5 text-body-large",
            // Overspent: `pocket.onBrand` weight 600 (round 2, item 7).
            view.look === "over"
              ? "font-semibold text-on-brand"
              : "text-brand-pencil",
          )}
        >
          {view.contributor && contributorHref ? (
            // The cause on the hero (home.md § States, Negative): the named
            // part is its own focus stop, in the same onBrand, underlined.
            <>
              <MoneyInText text={view.contributor.lead} />
              <Link
                href={contributorHref}
                className="rounded-small text-on-brand underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-on-brand"
              >
                <span aria-hidden="true">
                  <MoneyInText text={view.contributor.text} />
                </span>
                <span className="sr-only">{view.contributor.spoken}</span>
              </Link>
              .
            </>
          ) : (
            <MoneyInText text={view.sentence} />
          )}
        </p>
      ) : null}
      {view.summary ? (
        // Compact (< 600px): Android's anatomy, two equal columns with the
        // figure above its label, centered; from 600px, one line.
        <div
          className={cx(
            view.sentence ? "mt-2" : "mt-5",
            "self-stretch medium:self-auto",
          )}
        >
          {trigger(
            <span
              aria-hidden
              className="grid grid-cols-2 gap-x-4 max-[18.75rem]:grid-cols-1 max-[18.75rem]:gap-y-2 medium:flex medium:flex-wrap medium:items-baseline medium:gap-x-6 medium:gap-y-1"
            >
              <SummaryFigure
                figure={view.summary.perDay}
                label={HOME_COPY.perDay}
                month={month}
              />
              {view.summary.week ? (
                <SummaryFigure
                  figure={view.summary.week}
                  label={HOME_COPY.thisWeek}
                  month={month}
                />
              ) : null}
            </span>,
            view.summary.spoken,
            // As wide as the card's content at compact, its two columns too.
            "block w-[calc(100%+1rem)] py-2 medium:inline-block medium:w-auto",
          )}
        </div>
      ) : null}
      {view.status ? (
        <p
          className={cx(
            view.sentence ? "mt-1" : "mt-5",
            "text-body-large text-brand-pencil",
          )}
        >
          <MoneyInText text={view.status} />
        </p>
      ) : null}
      {view.lateChange ? (
        // Opens Activity on what changed (_Ajoutée après clôture_, wave 5d
        // decision 1): an on-brand text button like the card's other actions
        // (pocket-controls § On a brand surface).
        <Button
          variant="text"
          tone="onBrand"
          icon="edit_calendar"
          href={afterCloseHref(month)}
          className="medium:-ms-3 mt-1"
        >
          {view.lateChange}
        </Button>
      ) : null}
      {view.button === "move" ? (
        <Button
          variant="text"
          tone="onBrand"
          icon="swap_vert"
          aria-haspopup="dialog"
          className="medium:-ms-3 mt-2"
          onClick={onMove}
        >
          {HOME_COPY.move}
        </Button>
      ) : null}
      {link ? (
        <Button
          variant="text"
          tone="onBrand"
          href={link.href}
          className="medium:-ms-3 mt-2"
        >
          {link.label}
        </Button>
      ) : null}
      {aheadLink ? (
        <Button
          variant="text"
          tone="onBrand"
          icon="calendar_view_month"
          href="/ahead"
          className="medium:-ms-3 mt-2"
        >
          {AHEAD_LINK}
        </Button>
      ) : null}
      {children}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {breakdown ? (
        <div
          id={popoverId}
          popover="auto"
          role="dialog"
          aria-labelledby={titleId}
          className="pocket-menu w-[min(22.5rem,calc(100vw-2rem))] rounded-large bg-surface-container p-4 text-on-surface shadow-level2"
          style={{ positionAnchor: anchor } as CSSProperties}
        >
          <h2 id={titleId} className="mb-2 text-title-medium">
            {breakdown.title}
          </h2>
          <ul className="flex flex-col">
            {breakdown.rows.map((row) => {
              const href = rowHref(row.target, month);
              const last = row.key === "left";
              return (
                // The label's words wrap beside the figure; where its longest
                // word has no room left (200 %), the figure goes under it.
                <li
                  key={row.key}
                  className={cx(
                    "relative flex min-h-12 flex-wrap items-center gap-x-4 rounded-small px-2 py-1",
                    last && "mt-1 border-t border-divider",
                    row.key === "beforePocket" &&
                      "ps-6 text-on-surface-variant",
                  )}
                >
                  {href ? (
                    <Link
                      href={href}
                      aria-label={row.spoken}
                      className="state-layer absolute inset-0 rounded-small"
                    />
                  ) : (
                    <span className="sr-only">{row.spoken}</span>
                  )}
                  <span
                    aria-hidden
                    className={cx(
                      "grow basis-[min-content] text-start",
                      last ? "text-title-small" : "text-body-medium",
                    )}
                  >
                    {row.label}
                  </span>
                  <span
                    aria-hidden
                    className={cx(
                      "num-ink ms-auto text-ink whitespace-nowrap",
                      last ? "text-amount-body" : "text-amount-small",
                    )}
                  >
                    {row.text}
                  </span>
                </li>
              );
            })}
          </ul>
          {breakdown.perDay || breakdown.week ? (
            <div className="mt-2 flex flex-col gap-1 px-2 text-body-medium text-on-surface-variant">
              {breakdown.perDay ? <p>{breakdown.perDay}</p> : null}
              {breakdown.week ? <p>{breakdown.week}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </PocketShape>
  );
}
