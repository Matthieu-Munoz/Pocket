"use client";

import {
  type BreakdownView,
  type HeroView,
  HOME_COPY,
  type HomeForecast,
  type MonthKey,
  OVER_HERO_HATCH,
} from "@pocket/shared";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useId, useRef } from "react";
import { afterCloseHref } from "@/ui/activity/query";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { PocketShape } from "@/ui/system/pocket-shape";
import { BreakdownRows } from "./breakdown";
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
}: {
  view: HeroView;
  month: MonthKey;
  answer: unknown;
}) {
  const pencil = view.look === "pencil";
  const box = useRef<HTMLSpanElement>(null);
  const { motion, waits, end } = useHeroMotion(box, {
    month,
    text: view.text,
    rolls: !pencil,
    answer,
    card: "month",
    live: true,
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

/** Fade the amount alone so the surrounding phrase can still wrap at 200%. */
function SettlingPhrase({ text }: { text: string }) {
  return moneyInTextParts(text).map((part) =>
    part.money ? (
      <span key="amount" className="num-ink whitespace-nowrap">
        <CrossFade text={part.text} quiet align="start" />
      </span>
    ) : (
      part.text
    ),
  );
}

export type ForecastDetail = "figure" | "pace" | "adjust";

/**
 * The hero card (pocket-components § Hero amount, § Summary figures): the
 * screen's one brand surface, its label, the figure (a button that opens
 * _D’où vient ce chiffre_), per day and this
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
  forecast,
  onDetail,
  contributorHref = null,
  answer = null,
}: {
  forecast?: HomeForecast | null;
  onDetail?: (detail: ForecastDetail) => void;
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
}) {
  const id = useId();
  const popoverId = `${id}-detail`;
  const titleId = `${id}-detail-title`;
  const anchor = `--hero${id.replace(/[^a-zA-Z0-9]/g, "")}`;

  const figure = <Figure view={view} month={month} answer={answer} />;
  const trigger = (
    detail: ForecastDetail,
    content: ReactNode,
    label: string,
    className?: string,
  ) =>
    breakdown ? (
      // Named by its spoken text (the drawn figure is hidden from it), so the
      // name says the amount the way it is read, not "785,65 €".
      <button
        type="button"
        popoverTarget={forecast ? undefined : popoverId}
        onClick={forecast ? () => onDetail?.(detail) : undefined}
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
      depth={forecast ? 44 : undefined}
      // Centered on compact, as on Android (audit M6); from 600px it starts at
      // the page's edge, like a page title.
      className={cx(
        "flex flex-col items-center px-4 pt-6 text-center [container-type:inline-size] medium:items-start medium:px-6 medium:text-start",
        forecast ? "pb-12" : "pb-14",
      )}
    >
      <h2 className="text-label-large text-on-brand">{view.label}</h2>
      <div className="mt-2" style={{ anchorName: anchor } as CSSProperties}>
        {trigger("figure", figure, view.spoken)}
      </div>
      {forecast && view.amount > 0 ? (
        <p aria-hidden className="mt-2 text-body-medium text-brand-pencil">
          Si tu suis ton plan
        </p>
      ) : null}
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
            view.sentence || forecast ? "mt-2" : "mt-5",
            "self-stretch medium:self-auto",
          )}
        >
          {trigger(
            "pace",
            <span aria-hidden>
              {forecast ? (
                <span className="mb-2 flex flex-col gap-0.5">
                  <span className="text-body-large font-medium text-on-brand">
                    <SettlingPhrase text={forecast.availableText} />
                  </span>
                  <span className="text-body-medium text-brand-pencil">
                    <SettlingPhrase text={forecast.remainingText} />
                  </span>
                </span>
              ) : null}
              <span
                className={cx(
                  "grid gap-x-4 max-[18.75rem]:grid-cols-1 max-[18.75rem]:gap-y-2 medium:flex medium:flex-wrap medium:items-baseline medium:gap-x-6 medium:gap-y-1",
                  view.summary.week && "grid-cols-2",
                )}
              >
                <SummaryFigure
                  figure={view.summary.perDay}
                  label={forecast?.dayLabel ?? HOME_COPY.perDay}
                  month={month}
                />
                {view.summary.week ? (
                  <SummaryFigure
                    figure={view.summary.week}
                    label={forecast?.weekLabel ?? HOME_COPY.thisWeek}
                    month={month}
                  />
                ) : null}
              </span>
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
      {forecast?.adjust ? (
        <Button
          variant="text"
          tone="onBrand"
          icon="edit_calendar"
          aria-haspopup="dialog"
          className="medium:-ms-3 mt-1"
          onClick={() => onDetail?.("adjust")}
        >
          Ajuster le plan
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
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {breakdown && !forecast ? (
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
          <BreakdownRows view={breakdown} month={month} />
        </div>
      ) : null}
    </PocketShape>
  );
}
