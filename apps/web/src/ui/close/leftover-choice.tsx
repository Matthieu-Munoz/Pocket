"use client";

import {
  type Cents,
  CLOSE_COPY,
  CLOTURE_COPY,
  type CloseShareView,
  formatMoney,
  type ObjectPot,
} from "@pocket/shared";
import { type Ref, useId, useLayoutEffect, useRef } from "react";
import { PocketDrawing } from "@/ui/objects/filled-pocket";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { usePressKey } from "@/ui/system/press-key";
import { Reveal } from "@/ui/system/reveal";
import { useValueFade } from "@/ui/system/use-value-motion";
import { potTileView } from "./close-lock";
import { SlipTitle } from "./close-parts";
import { useCountTo } from "./slip-pocket";

const C = CLOTURE_COPY;

/**
 * _Où vont les 126,40 € ?_ (over: _Où prendre les 150 € ?_), as locked
 * (`close.radio.choose-what-happens-to-the-leftover`): Comptes' filled pots
 * in a radiogroup, each at its later level and balance once chosen (both
 * move over 450 ms; reduced, at once), or _En décembre_ with what it
 * adds per day. Nothing is chosen in advance. With a pot, − and + move its
 * share by 10 €, the rest goes to the next month. _Clôturer novembre_
 * without a choice says so and puts focus on the first pot. Nothing left:
 * one sentence and _Clôturer novembre_.
 */
export function LeftoverChoice({
  titleId,
  view,
  scope,
  pots,
  month,
  nextMonth,
  error,
  firstRef,
  disabled,
  closing,
  note,
  onChoose,
  onStep,
  onType,
  onCreate,
  onClose,
}: {
  titleId: string;
  view: CloseShareView;
  /** What the person chose and stepped to: figures and levels move for it alone. */
  scope: string;
  /** Each pot's look, in the share's order. */
  pots: readonly ObjectPot[];
  /** _novembre_. */
  month: string;
  /** _décembre_. */
  nextMonth: string;
  error: boolean;
  firstRef: Ref<HTMLInputElement>;
  /** Offline with Cloud Sync on: _Disponible en ligne_. */
  disabled: boolean;
  closing: boolean;
  /** Under the button: the sync's word. */
  note: React.ReactNode;
  onChoose: (to: string) => void;
  onStep: (direction: "less" | "more") => void;
  /** The share pressed: it is typed (HZ-57). */
  onType: (put: Cents, max: Cents) => void;
  /** No pot at all: _Créer une poche_ (HZ-59). */
  onCreate?: () => void;
  onClose: () => void;
}) {
  const name = useId();
  const errorId = useId();
  const { lessRef, moreRef, step } = useStepFocus(onStep, view.step?.put);
  const over = view.kind === "short";
  const chosen = view.pots.find((p) => p.selected);
  const inNext =
    chosen && view.nextMonth.rest !== 0
      ? C.restChange(formatMoney(Math.abs(view.nextMonth.rest)), over)
      : C.perDay(formatMoney(Math.abs(view.nextMonth.perDay)), over);
  const nextRef = useValueFade<HTMLElement>(inNext);
  const closeButton = (
    <Button
      variant="primary"
      fullWidth
      className="mt-4"
      loading={closing}
      disabled={disabled}
      onClick={onClose}
    >
      {C.closeMonth(month)}
    </Button>
  );
  if (view.kind === "none")
    return (
      <>
        <SlipTitle id={titleId}>{C.nothingLeft}</SlipTitle>
        {closeButton}
        {note}
      </>
    );
  const amount = formatMoney(view.amount);
  const chosenPot = pots.find((p) => p.id === chosen?.id);
  const tiles = view.pots.flatMap((p) => {
    const pot = pots.find((x) => x.id === p.id);
    return pot ? [{ share: p, tile: potTileView(pot, p.after as Cents) }] : [];
  });
  return (
    <>
      <SlipTitle id={titleId}>
        {over ? C.whereFrom(amount) : C.whereTo(amount)}
      </SlipTitle>
      <div
        role="radiogroup"
        aria-label={over ? C.whereFromGroup : C.whereToGroup}
        aria-invalid={error || undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {tiles.length > 0 ? (
          <div className="cl-pots @container/pots mt-4 grid grid-cols-2 gap-x-2.5 @min-object-sm/pots:grid-cols-3">
            {tiles.map(({ share, tile }, i) => (
              <label
                key={tile.id}
                className="cl-pot state-layer flex min-w-0 cursor-pointer flex-col items-center text-center text-body-medium text-on-surface"
              >
                <input
                  ref={i === 0 ? firstRef : undefined}
                  type="radio"
                  name={name}
                  className="sr-only"
                  checked={share.selected}
                  aria-label={tile.spoken}
                  onChange={() => onChoose(tile.id)}
                />
                <span className="mb-2 w-full">
                  <PocketDrawing pot={tile} size="tile" choice={scope} />
                </span>
                <span
                  aria-hidden
                  className="max-w-full text-balance wrap-anywhere"
                >
                  {tile.name}
                </span>
                <b
                  aria-hidden
                  className="text-title-medium font-semibold whitespace-nowrap num-ink"
                >
                  <Counted cents={share.after as Cents} scope={scope} />
                </b>
                {tile.goal ? (
                  <span
                    aria-hidden
                    className="text-body-small text-on-surface-variant"
                  >
                    {tile.goal}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        ) : null}
        <label className="cl-choice state-layer mt-3 flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3.5 text-body-large font-[550] text-on-surface">
          <input
            ref={tiles.length === 0 ? firstRef : undefined}
            type="radio"
            name={name}
            className="sr-only"
            checked={view.nextMonth.selected}
            onChange={() => onChoose("nextMonth")}
          />
          <span>{C.inMonth(nextMonth)}</span>
          <small
            ref={nextRef}
            className="text-body-medium font-normal whitespace-nowrap text-on-surface-variant"
          >
            <MoneyInText text={inNext} />
          </small>
        </label>
      </div>
      {onCreate ? (
        <div className="mt-2 flex justify-center">
          <Button variant="text" aria-haspopup="dialog" onClick={onCreate}>
            {CLOSE_COPY.createPot}
          </Button>
        </div>
      ) : null}
      <Reveal show={Boolean(view.step && chosenPot)}>
        {view.step && chosenPot ? (
          <div className="mt-3 flex min-h-12 items-center gap-1.5">
            <span className="min-w-0 flex-1 text-body-large font-medium">
              {chosenPot.name}
            </span>
            <StepButton
              ref={lessRef}
              label={C.less}
              glyph="−"
              disabled={!view.step.canLess}
              onClick={() => step("less")}
            />
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={C.changeAmount(
                chosenPot.name,
                formatMoney(view.step.put),
              )}
              className="state-layer touch-target min-h-9.5 min-w-19 rounded-small text-center text-title-medium font-semibold whitespace-nowrap num-ink"
              onClick={() =>
                onType(view.step?.put as Cents, (chosen?.max ?? 0) as Cents)
              }
            >
              {formatMoney(view.step.put)}
            </button>
            <span className="sr-only" aria-live="polite">
              {formatMoney(view.step.put)}
            </span>
            <StepButton
              ref={moreRef}
              label={C.more}
              glyph="+"
              disabled={!view.step.canMore}
              onClick={() => step("more")}
            />
          </div>
        ) : null}
      </Reveal>
      <Reveal show={error}>
        <p
          id={errorId}
          role="alert"
          className="mt-3 text-body-large font-semibold text-on-surface"
        >
          {C.noChoice}
        </p>
      </Reveal>
      {closeButton}
      {note}
    </>
  );
}

/** A pot's balance counts with its level (450 ms), from what is painted. */
function Counted({ cents, scope }: { cents: Cents; scope: string }) {
  return formatMoney(useCountTo(cents, scope));
}

/**
 * − and + under the chosen pot: Pocket's key (the press base Plan's
 * amount steps use), 10 € a press. The one pressed to its end hands the
 * focus to the other one (`useStepFocus`).
 */
function StepButton({
  ref,
  label,
  glyph,
  disabled,
  onClick,
}: {
  ref: Ref<HTMLButtonElement>;
  label: string;
  glyph: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const { pressed, ...keys } = usePressKey();
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      disabled={disabled}
      className={cx(
        "press press-base-key press-animate touch-target relative grid h-9.5 w-11 place-items-center rounded-medium bg-slip text-title-large text-on-surface disabled:opacity-40",
        pressed && "press-down",
      )}
      {...keys}
      onClick={onClick}
    >
      {glyph}
    </button>
  );
}

/**
 * As locked: a step that reaches its end disables its own key while it
 * has the focus, which would drop the focus on the page; it goes to the
 * other key instead.
 */
function useStepFocus(
  onStep: (direction: "less" | "more") => void,
  put: number | undefined,
) {
  const lessRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef<"less" | "more" | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: after each step
  useLayoutEffect(() => {
    const was = pressed.current;
    pressed.current = null;
    if (!was) return;
    const key = (was === "less" ? lessRef : moreRef).current;
    const other = (was === "less" ? moreRef : lessRef).current;
    if (key?.disabled) other?.focus({ preventScroll: true });
  }, [put]);
  const step = (direction: "less" | "more") => {
    pressed.current = direction;
    onStep(direction);
  };
  return { lessRef, moreRef, step };
}
