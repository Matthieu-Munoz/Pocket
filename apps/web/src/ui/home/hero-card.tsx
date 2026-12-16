"use client";

import {
  type BreakdownView,
  type HeroView,
  HOME_COPY,
  type HomeForecast,
  type MonthKey,
  OVER_HERO_HATCH,
} from "@pocket/shared";
import { type CSSProperties, type ReactNode, useId, useRef } from "react";
import { afterCloseHref } from "@/ui/activity/query";
import {
  RollingDigits,
  useDigitHandoff,
  useHeroMotion,
} from "@/ui/objects/figure-motion";
import { lastToRest, rollColumns } from "@/ui/objects/figure-motion-logic";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PocketShape } from "@/ui/system/pocket-shape";
import { BreakdownRows } from "./breakdown";

/** `785` and `,65 €`: the cents take the half-size hero style. */
export function heroParts(text: string): { euros: string; cents: string } {
  const comma = text.lastIndexOf(",");
  return comma < 0
    ? { euros: text, cents: "" }
    : { euros: text.slice(0, comma), cents: text.slice(comma) };
}

/** Fit the amount to the forecast column, including on phones at 200%.
 * Reserve the swipe's two 12px insets and tilt. Google Sans Flex's wide
 * tabular digits take about 0.68em each, the half-size cents and € 1.6em. */
function heroSizes(euros: string): {
  euros: CSSProperties;
  cents: CSSProperties;
} {
  const width = euros.length * 0.68 + 1.6;
  const amount = `min((100cqi - 1.75rem) / ${width}, clamp(min(var(--text-amount-hero--min-font-size), 20cqi), 18cqi, var(--text-amount-hero)))`;
  return {
    euros: { fontSize: amount, lineHeight: 1.05 },
    cents: { fontSize: `calc(${amount} / 2)`, lineHeight: 1.05 },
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
  handoff,
}: {
  text: string;
  pencil: boolean;
  /** Rolling from this figure (06-motion § The signature moment). */
  from?: string | null;
  handoff?: ReturnType<typeof useDigitHandoff>;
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
          <RollingDigits
            handoff={handoff}
            columns={columns.slice(0, euros.length)}
            last={last}
          />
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
            <RollingDigits
              handoff={handoff}
              columns={columns.slice(euros.length)}
              last={last}
            />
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
  const handoff = useDigitHandoff();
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
        if (event.animationName === "pocket-digit-roll") {
          // A handed-off place can finish before a newly staggered place.
          const moving = event.currentTarget
            .getAnimations({ subtree: true })
            .some(
              (a) =>
                a instanceof CSSAnimation &&
                a.animationName === event.animationName &&
                a.playState === "running",
            );
          if (!moving) end();
        } else if (dataset.last !== undefined) end();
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
            handoff={handoff}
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

/** One daily or weekly pace, centered over its label. */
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
    <span className="flex min-w-0 flex-col items-center">
      <span className="text-amount-title num-ink text-on-brand wrap-anywhere whitespace-normal">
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
  return moneyInTextParts(text).map((part, i) =>
    part.money ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: each operand keeps its position
      <span key={i} className="num-ink whitespace-normal wrap-anywhere">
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
  accounts,
  link = null,
  aheadLink = false,
  forecast,
  onDetail,
  answer = null,
}: {
  forecast?: HomeForecast | null;
  onDetail?: (detail: ForecastDetail) => void;
  /** The month's reading the view comes from: a new one ends the wait for an own change. */
  answer?: unknown;
  view: HeroView;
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
  accounts?: ReactNode;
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
        aria-description={
          forecast && detail === "figure" ? undefined : HOME_COPY.details
        }
        aria-haspopup="dialog"
        className={cx(
          "state-layer -mx-2 min-h-touch-target rounded-medium px-2 focus-visible:outline-on-brand",
          className,
        )}
      >
        <span className="sr-only">{label}</span>
        {content}
      </button>
    ) : (
      <div className={cx("-mx-2 px-2", className)}>
        <span className="sr-only">{label}</span>
        {content}
      </div>
    );

  return (
    <PocketShape
      tone="brand"
      topRadius={16}
      depth={forecast ? 44 : undefined}
      className={cx(
        "flex flex-col items-center px-4 text-center @container/pocket medium:px-6",
        forecast
          ? "pt-5 pb-12"
          : "pt-6 pb-14 medium:items-start medium:text-start",
      )}
    >
      <div
        data-testid="home-hero"
        className={cx(
          "w-full",
          forecast &&
            "grid items-center gap-y-2 @min-[30rem]/pocket:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] @min-[30rem]/pocket:gap-x-4",
        )}
      >
        <div className="min-w-0 [container-type:inline-size]">
          <h2 className="text-label-large text-on-brand">{view.label}</h2>
          <div className="mt-2" style={{ anchorName: anchor } as CSSProperties}>
            {trigger(
              "figure",
              <>
                {figure}
                {forecast ? (
                  <span className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                    <span
                      aria-hidden
                      data-testid="home-calculation"
                      className="text-body-medium text-brand-pencil text-balance"
                    >
                      <SettlingPhrase text={forecast.calculation} />
                    </span>
                    <span className="inline-flex items-center text-label-large text-on-brand">
                      {HOME_COPY.details}
                      <Icon name="chevron_right" size={18} />
                    </span>
                  </span>
                ) : null}
              </>,
              view.spoken,
              forecast ? "w-[calc(100%+1rem)]" : undefined,
            )}
          </div>
          {view.sentence ? (
            <p
              className={cx(
                forecast ? "mt-2" : "mt-5",
                "text-body-large",
                view.look === "over"
                  ? "font-semibold text-on-brand"
                  : "text-brand-pencil",
              )}
            >
              <MoneyInText text={view.sentence} />
            </p>
          ) : null}
          {forecast?.adjust ? (
            <Button
              variant="text"
              tone="onBrand"
              icon="edit_calendar"
              aria-haspopup="dialog"
              className="mt-1"
              onClick={() => onDetail?.("adjust")}
            >
              Ajuster le plan
            </Button>
          ) : null}
        </div>
        {forecast || view.summary ? (
          <div className="min-w-0">
            {trigger(
              "pace",
              <span aria-hidden className="flex flex-col gap-1">
                {forecast ? (
                  <span className="text-body-medium text-brand-pencil text-balance">
                    <SettlingPhrase text={forecast.paceLabel} />
                  </span>
                ) : null}
                {view.summary ? (
                  <span
                    className={cx(
                      "grid gap-x-2 gap-y-2",
                      view.summary.week && "@min-[15rem]/pocket:grid-cols-2",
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
                ) : null}
              </span>,
              view.summary?.spoken ?? forecast?.paceLabel ?? "",
              "block w-[calc(100%+1rem)] py-2",
            )}
          </div>
        ) : null}
      </div>
      {accounts}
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
