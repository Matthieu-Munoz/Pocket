"use client";

import { type Cents, NBSP, spokenMoney } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cx } from "@/ui/system/cx";
import { MoneyInText, MoneyText } from "./money-text";

// Only the new value is present. A burst of edits shares one opacity
// envelope so the strip never repeatedly blanks out as the person types.
function useResultFade<T extends HTMLElement>(
  value: string | number | undefined,
) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  const running = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    const node = ref.current;
    if (!node) {
      running.current?.cancel();
      running.current = null;
      return;
    }
    if (!changed || running.current?.playState === "running") return;
    const { duration, easing } = motion.web.effectsDefault;
    running.current = node.animate([{ opacity: 0.75 }, { opacity: 1 }], {
      duration,
      easing,
    });
  }, [value]);
  useLayoutEffect(
    () => () => {
      running.current?.cancel();
    },
    [],
  );
  return ref;
}

export type ResultStripProps = {
  /** _À mettre de côté_, _Marge prévue en décembre_, _Reste à dépenser aujourd’hui_. */
  label?: string;
  /** The figure; absent while it can't be computed (the label shows alone). */
  amount?: Cents;
  /** Words after the figure, upright: _par mois_. */
  suffix?: string;
  /** A schedule or a comparison, from the shared view functions. */
  sentence?: string;
  /** What the live region says, when the shared function gives a spoken form. */
  spoken?: string;
  /** Pencil for a plan figure, ink for a real one. */
  kind: "planned" | "real";
  /** `display`: setup step 6's strip, the label above an `amount.display` figure. */
  size?: "title" | "display";
  className?: string;
};

/** How long the strip waits after the last change before it speaks. */
export const RESULT_STRIP_SETTLE_MS = 700;

/**
 * Calls `emit` with the last value pushed once `RESULT_STRIP_SETTLE_MS` pass
 * without a new one, unless it's what was last emitted: a result is spoken
 * once typing pauses, not on every keystroke.
 */
export function createSettler(
  initial: string,
  emit: (text: string) => void,
  delay = RESULT_STRIP_SETTLE_MS,
) {
  let said = initial;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    push(text: string) {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        if (text === said) return;
        said = text;
        emit(text);
      }, delay);
    },
    cancel,
  };
}

/** The strip's spoken text: _À mettre de côté : 29 euros 17 par mois prévus._ */
export function resultStripSpoken({
  label,
  amount,
  suffix,
  sentence,
  spoken,
  kind,
}: Omit<ResultStripProps, "size" | "className">): string {
  if (spoken) return spoken;
  const lead = label ? `${label}${NBSP}: ` : "";
  if (amount !== undefined) {
    const money = spokenMoney(amount);
    const planned = spokenMoney(amount, { planned: true }).slice(money.length);
    return `${lead}${money}${suffix ? ` ${suffix}` : ""}${kind === "planned" ? planned : ""}.`;
  }
  if (sentence)
    return `${lead}${sentence}${/[.!?…]$/.test(sentence) ? "" : "."}`;
  // Not computable: nothing to say (the bare label would read as a result).
  return "";
}

/** The live region's text: the result as it stands once input pauses. */
function useSettled(text: string): string {
  const [said, setSaid] = useState(text);
  const [settler] = useState(() => createSettler(text, setSaid));
  useEffect(() => {
    settler.push(text);
  }, [settler, text]);
  useEffect(() => settler.cancel, [settler]);
  return said;
}

/**
 * What a form will create, pinned just above its primary button
 * (pocket-components § Result strip, patterns § Computed results): the label
 * at the start and the figure at the end, or a sentence. The figure is drawn
 * as what it previews: pencil `amount.title` for a plan figure, ink for a real
 * one; `size="display"` is setup step 6's strip, its label above an
 * `amount.display` figure. A new value fades in (never rolls). A polite live
 * region speaks the result once typing pauses. Never an action, never an
 * error: put it in `Dialog`'s `footer` or `StepButtons`' `before`.
 */
export function ResultStrip(props: ResultStripProps) {
  const {
    label,
    amount,
    suffix,
    sentence,
    kind,
    size = "title",
    className,
  } = props;
  const figureRef = useResultFade<HTMLSpanElement>(amount);
  const sentenceRef = useResultFade<HTMLParagraphElement>(sentence);
  const planned = kind === "planned";
  const said = useSettled(resultStripSpoken(props));
  const figure =
    amount === undefined ? null : (
      <span ref={figureRef} className="pocket-strip-value whitespace-nowrap">
        <MoneyText
          cents={amount}
          style={planned ? "pencil" : "plain"}
          size={size}
          inRow
        />
        {suffix ? (
          <>
            {" "}
            <span className="text-body-medium text-on-surface-variant">
              {suffix}
            </span>
          </>
        ) : null}
      </span>
    );
  return (
    <div className={cx("pt-3 pb-2", className)}>
      <div
        aria-hidden
        className={
          size === "display" || sentence
            ? "flex flex-col gap-1"
            : "flex flex-wrap items-baseline justify-between gap-x-4"
        }
      >
        {label ? (
          <span className="text-body-medium text-on-surface-variant">
            {label}
          </span>
        ) : null}
        {figure}
        {sentence ? (
          <p
            ref={sentenceRef}
            className={cx(
              "pocket-strip-value text-body-medium",
              planned ? "text-pencil" : "text-ink",
            )}
          >
            <MoneyInText text={sentence} pencil={planned} />
          </p>
        ) : null}
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}
