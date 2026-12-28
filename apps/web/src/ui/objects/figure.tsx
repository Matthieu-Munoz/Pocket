"use client";

import { type FigureView, formatMoney, type MonthKey } from "@pocket/shared";
import Link from "next/link";
import { type CSSProperties, type Ref, useRef } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { RollingDigits, useDigitHandoff, useHeroMotion } from "./figure-motion";
import { lastToRest, rollColumns } from "./figure-motion-logic";
import { Spoken } from "./spoken";

/**
 * `507` and `,85 €`: the cents and `€` are smaller, on the same baseline.
 */
export function figureParts(text: string): { euros: string; cents: string } {
  const comma = text.lastIndexOf(",");
  return comma < 0
    ? { euros: text, cents: "" }
    : { euros: text.slice(0, comma), cents: text.slice(comma) };
}

// The widths of `amount.figure`'s glyphs and spacing, in em, each digit its
// own: what the size is fitted with before the first paint.
const DIGITS = [0.73, 0.45, 0.62, 0.63, 0.68, 0.65, 0.66, 0.58, 0.66, 0.66];
const OTHERS: Record<string, number> = {
  ",": 0.28,
  "€": 0.7,
  "\u202f": 0.12,
  "−": 0.63,
};
const widthOf = (text: string) =>
  [...text].reduce(
    (sum, c) => sum + (OTHERS[c] ?? DIGITS[Number(c)] ?? 0.72),
    0,
  );

/** What a figure's size is computed from (`.obj-sized`): from 1 000 € up, one size down. */
function sizedBy(text: string) {
  const { euros, cents } = figureParts(close(text));
  return {
    "data-long": euros.replace(/\D/g, "").length > 3 || undefined,
    style: {
      "--euros": widthOf(euros).toFixed(2),
      "--cents": widthOf(cents).toFixed(2),
    } as CSSProperties,
  };
}

/** At the figure's size, the space before `€` is the narrow one. */
const close = (text: string) => text.replace("\u00a0", "\u202f");

function Digits({
  text: said,
  from: before = null,
  handoff,
}: {
  text: string;
  /** Rolling from this figure. */
  from?: string | null;
  handoff?: ReturnType<typeof useDigitHandoff>;
}) {
  const text = close(said);
  const from = before === null ? null : close(before);
  const { euros, cents } = figureParts(text);
  const columns = from === null ? null : rollColumns(from, text);
  const last = columns ? lastToRest(columns) : -1;
  const part = (start: number, end: number, plain: string) =>
    columns ? (
      <RollingDigits
        handoff={handoff}
        columns={columns.slice(start, end)}
        last={last}
      />
    ) : (
      plain
    );
  return (
    <span className="obj-figure-text flex flex-wrap items-baseline whitespace-nowrap">
      <span>{part(0, euros.length, euros)}</span>
      {cents ? (
        <span className="obj-figure-cents">
          {part(euros.length, text.length, cents)}
        </span>
      ) : null}
    </span>
  );
}

/** Nothing in the pocket yet, before setup: no stroke, a pale 0 to read, its `€` small as the tour's. */
export function DryFigure({ label }: { label: string }) {
  const text = formatMoney(0);
  const [euros = "", unit = ""] = text.split("\u00a0");
  const cents = `\u202f${unit}`;
  return (
    <div>
      <h2 className="px-pocket-inset pt-3.25 text-object-name">{label}</h2>
      <p className="mt-2" data-figure="dry">
        <span
          aria-hidden
          className="obj-swipe obj-sized"
          style={
            {
              "--euros": widthOf(euros).toFixed(2),
              "--cents": widthOf(cents).toFixed(2),
            } as CSSProperties
          }
        >
          <span className="obj-figure-text flex items-baseline whitespace-nowrap">
            <span>{euros}</span>
            <span className="obj-figure-cents">{cents}</span>
          </span>
        </span>
        <span className="sr-only">{text}</span>
      </p>
    </div>
  );
}

/**
 * The one number the screen exists to answer (pocket-objects § Figure
 * button), on a highlighter stroke you can press: the label above it, which
 * is text, and what is under it when the pace isn't. After the person's own
 * change its digits roll (`home.balance.local`); a sync cross-fades it
 * (`sync.remote.edit`); the same figure stays still.
 */
export function FigureButton({
  view,
  month,
  answer = null,
  onOpen,
  lateHref,
  announcement = "",
  buttonRef,
}: {
  view: FigureView;
  month: MonthKey;
  /** The month's reading the view comes from: a new one ends the wait for an own change. */
  answer?: unknown;
  /** Its calculation, or the month's close; without it the figure is text. */
  onOpen?: () => void;
  /** What _Modifié après clôture_ opens: the changes made since. */
  lateHref?: string;
  /** What the live region says: the new figure after the person's change. */
  announcement?: string;
  /** Where focus goes once no slip is left. */
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const { look, text, label, under } = view;
  const late = lateHref ? view.late : null;
  // Pressed apart, it says itself: not a second time with the figure.
  const spoken = late
    ? view.spoken.replace(` ${late.spoken}.`, "")
    : view.spoken;
  const pressable = view.opens !== null && onOpen !== undefined;
  const box = useRef<HTMLSpanElement>(null);
  const { motion, waits, end } = useHeroMotion(box, {
    month,
    text,
    rolls: look !== "pencil",
    answer,
    card: "figure",
    live: true,
  });
  const handoff = useDigitHandoff();
  const swipe = motion?.kind === "roll" ? motion.swipe : null;
  const sized = sizedBy(text);
  // Past: where it went is part of the spoken name.
  const said = look === "past";

  const figure = (
    <span
      ref={box}
      aria-hidden
      data-motion={motion?.kind}
      data-long={sized["data-long"]}
      className={cx(
        "obj-swipe obj-sized",
        look === "swipe" && "text-on-hero-swipe",
        look === "pencil" && "text-pencil",
      )}
      style={
        {
          ...sized.style,
          // Saved from a sheet over the page: the roll starts once it has left.
          ...(motion && waits && { "--roll-delay": "var(--duration-exit)" }),
        } as CSSProperties
      }
      onAnimationEnd={(event) => {
        const { dataset } = event.target as HTMLElement;
        if (event.animationName === "pocket-digit-roll") {
          // A handed-off place can finish before a newly staggered one.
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
      {look === "swipe" || look === "short" ? (
        <span
          className={cx("obj-stroke", swipe && "m-swipe-follow")}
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
      {motion?.kind === "fade" ? (
        <span className="relative min-w-0">
          {/* Where it was and at its own size, whatever the new one's width:
              always one line, so it never reaches what is under the stroke. */}
          <span
            {...sizedBy(motion.from)}
            data-last=""
            className="obj-sized m-crossfade-out absolute start-0 top-0 w-max *:flex-nowrap"
          >
            <Digits text={motion.from} />
          </span>
          <span className="m-crossfade block">
            <Digits text={text} />
          </span>
        </span>
      ) : (
        <Digits
          key={motion?.from}
          text={text}
          from={motion?.from}
          handoff={handoff}
        />
      )}
      {pressable ? (
        <Icon name="chevron_right" className="-me-1.5 opacity-70" />
      ) : null}
    </span>
  );

  return (
    <div>
      <h2 className="px-pocket-inset pt-3.25 text-object-name">{label}</h2>
      <div className="mt-2" data-figure={look}>
        {pressable ? (
          <button
            ref={buttonRef}
            type="button"
            className="obj-figure relative block max-w-full text-start"
            aria-haspopup={view.opens === "rest" ? "dialog" : undefined}
            onClick={onOpen}
          >
            <span className="sr-only">{spoken}</span>
            {figure}
          </button>
        ) : (
          <>
            {figure}
            <span className="sr-only">{spoken}</span>
          </>
        )}
      </div>
      {under.map((sentence) => {
        const link = lateHref && sentence === late?.text;
        return (
          <p
            key={sentence}
            aria-hidden={(said && !link) || undefined}
            className="obj-note px-pocket-inset pt-2.5 text-object-label-loose/5.25 wrap-anywhere"
          >
            {link ? (
              <Link
                href={lateHref}
                className="state-layer -mx-2 -my-1 inline-block rounded-small px-2 py-1"
              >
                <Spoken name={late.spoken}>{sentence}</Spoken>
              </Link>
            ) : (
              sentence
            )}
          </p>
        );
      })}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
