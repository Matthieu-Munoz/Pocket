import { NBSP } from "@pocket/shared";
import type { CSSProperties } from "react";
import { displayAmount } from "./amount";
import styles from "./amount-motion.module.css";

// Only accepted edits at the end of the field have a moving suffix.
// Paste, IME, replacement and arbitrary cursor edits keep the native paint.
export function amountEdit(from: string, to: string, inputType = "keypad") {
  const leaving = from.length > to.length;
  const longer = leaving ? from : to;
  const shorter = leaving ? to : from;
  if (
    from === to ||
    (!longer.startsWith(shorter) && !(from === "0" && to.length === 1))
  )
    return null;
  if (
    inputType !== "keypad" &&
    (inputType !== (leaving ? "deleteContentBackward" : "insertText") ||
      (longer.length - shorter.length !== 1 && longer !== "0,"))
  )
    return null;
  const shown = displayAmount(longer);
  const count = shorter
    ? Math.max(1, longer.length - shorter.length)
    : shown.length;
  return {
    prefix: shown.slice(0, -count),
    glyphs: shown.slice(-count),
    leaving,
  };
}

// A long amount steps down to fit its window, never cut: its digits and
// the unit after its no-break space (2.5 figures' room).
export const figureClass =
  "text-amount-entry text-[length:min(var(--text-amount-entry),calc((100vw-3rem)/((var(--amount-chars)+2.5)*0.62)))]! [font-variation-settings:var(--text-amount-entry--font-variation-settings)]";

// The same centered baseline, grouping, font sizing and euro gap as the
// native field. A departure keeps its original size even on a narrow phone.
export function AmountLayer({
  edit,
  finish,
}: {
  edit: NonNullable<ReturnType<typeof amountEdit>>;
  finish: () => void;
}) {
  const { prefix, glyphs, leaving } = edit;
  return (
    <span
      aria-hidden
      inert
      style={
        { "--amount-chars": prefix.length + glyphs.length } as CSSProperties
      }
      className={`absolute top-0 pointer-events-none select-none flex items-baseline whitespace-nowrap tabular text-on-surface ${figureClass}`}
    >
      <span>
        <span className={leaving ? "invisible" : undefined}>{prefix}</span>
        <span
          className={leaving ? styles.leave : styles.enter}
          data-comma={glyphs === "," || undefined}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) finish();
          }}
        >
          <span>{glyphs}</span>
        </span>
      </span>
      <span className="invisible">{NBSP}€</span>
    </span>
  );
}
