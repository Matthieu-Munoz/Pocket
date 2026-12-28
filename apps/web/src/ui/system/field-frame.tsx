"use client";

import { type FieldLook, fieldLook } from "@pocket/shared";
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import { Reveal } from "./reveal";
import { TOOLTIPS_END } from "./tooltip";

const BORDER: Record<FieldLook["border"], string> = {
  fieldBorder: "border-field-border",
  onSurfaceVariant: "border-on-surface-variant",
  primary: "border-primary",
  error: "border-error",
  none: "border-transparent",
};

const WIDTH: Record<FieldLook["borderWidth"], string> = {
  0: "border-0",
  1.5: "border-(length:--spacing-field-border)",
  2: "border-2",
};

const HALO: Record<NonNullable<FieldLook["halo"]>, string> = {
  focusHalo: "ring-(length:--spacing-focus-halo) ring-focus-halo",
  errorContainer: "ring-(length:--spacing-focus-halo) ring-error-container",
};

const LABEL: Record<FieldLook["label"], string> = {
  onSurface: "text-on-surface",
  primary: "text-primary",
  disabled: "text-on-surface/38",
};

/**
 * Token classes for a field's look (rebrand § Text fields): the box (fill,
 * border, halo) and the label above it.
 */
export function fieldClasses(look: FieldLook): { box: string; label: string } {
  const disabled = look.label === "disabled";
  return {
    box: cx(
      BORDER[look.border],
      WIDTH[look.borderWidth],
      look.halo && HALO[look.halo],
      disabled ? "bg-surface-container" : "bg-field",
    ),
    label: LABEL[look.label],
  };
}

/** _Description (facultatif)_ → the label and its pencil suffix (09-content). */
export function splitOptional(label: string): [string, string | null] {
  const match = /^(.*\S)\s+(\(facultatif\))$/.exec(label);
  return match ? [match[1] ?? label, match[2] ?? null] : [label, null];
}

/** Focus within the box and mouse hover, which fieldLook turns into a look. */
function useFieldInteraction(forced?: FieldDemoState) {
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  // A field focused before hydration (autoFocus) is focused already.
  useEffect(() => {
    if (ref.current?.contains(document.activeElement)) setFocused(true);
  }, []);

  return {
    ref,
    focused: forced?.focused ?? focused,
    hovered: forced?.hovered ?? hovered,
    handlers: {
      onFocus: () => setFocused(true),
      onBlur: (event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocused(false);
      },
      onPointerEnter: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse") setHovered(true);
      },
      onPointerLeave: () => setHovered(false),
    },
  };
}

/** Holds a field in a state, for the /kit gallery only. */
export type FieldDemoState = { focused?: boolean; hovered?: boolean };

export type FieldFrameProps = {
  demoState?: FieldDemoState;
  /** The control's id, which the label points at. */
  id: string;
  label: string;
  error: boolean;
  disabled?: boolean;
  /** The error message, or the supporting text. */
  below?: ReactNode;
  /** The message leaves at once: an error that quotes a recovery word. */
  belowAtOnce?: boolean;
  /** How the message below is announced: `polite` by default; `assertive` only where an error must interrupt. */
  live?: "polite" | "assertive";
  /** Short fields (amount, day) stop at 360px. */
  short?: boolean;
  /**
   * The dense field (pocket-controls § Text field family): with a fine
   * pointer, 40px tall with its label inline before the value (`bodyMedium`,
   * `onSurfaceVariant`); on touch, or under 300px (a phone at 200 %), the
   * standard field.
   */
  dense?: boolean;
  /**
   * The field at the end of a list row that shows its name (setup's
   * balances): 46px tall and 130px wide, its label out of sight, and the
   * line under it takes room only when it has something to say.
   */
  inRow?: boolean;
  /**
   * Visually hidden label (search, whose placeholder names it); shown on a
   * phone at 200 % (under 300px), where no placeholder fits whole.
   */
  hideLabel?: boolean;
  /** Box shape: `medium` corners, or a pill (search). */
  shape?: "medium" | "pill";
  /** `header`: the 48px box of a search beside a header's keys (the Activité lock's `.find`). */
  height?: "standard" | "header";
  /** No supporting row under the box (a search in a header has none). */
  hideSupporting?: boolean;
  /** Multi-line: the box grows with its content. */
  multiline?: boolean;
  /** Content at the end of the line below (a length counter). */
  belowEnd?: ReactNode;
  /** A control at the end of the box (_Effacer_, _Choisir une date_); the error icon goes before it. */
  trailing?: ReactNode;
  /** Draws the `error` icon in error (default); a select draws its own beside its chevron. */
  errorIcon?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * The anatomy every Pocket field shares (text, amount, select, date, search,
 * notes): the label above in `labelLarge` 500 (`space.2` above the box), a
 * white 52dp box with a 1.5dp border and `medium` corners, a 2dp Encre
 * border and 4dp halo on focus, the `error` icon at its end in error, the
 * error or supporting text `space.1` below in a live region. Labels wrap
 * and the box grows with the text size. The border, the halo and the label
 * fade with effects-fast, under reduced motion too: nothing moves.
 */
export function FieldFrame({
  id,
  label,
  error,
  disabled = false,
  below,
  belowAtOnce,
  live = "polite",
  short = false,
  dense = false,
  inRow = false,
  hideLabel = false,
  shape = "medium",
  height = "standard",
  hideSupporting = false,
  multiline = false,
  belowEnd,
  trailing,
  errorIcon = true,
  className,
  children,
  demoState,
}: FieldFrameProps) {
  const { ref, focused, hovered, handlers } = useFieldInteraction(demoState);
  const look = fieldClasses(fieldLook({ focused, hovered, error, disabled }));
  const [name, optional] = splitOptional(label);
  return (
    <div
      className={cx(
        "flex flex-col",
        inRow ? "w-32.5 shrink-0" : "w-full",
        short ? "max-w-90" : "max-w-[68ch]",
        className,
      )}
    >
      <label
        htmlFor={id}
        className={
          inRow
            ? "sr-only"
            : cx(
                "mb-2 text-label-large font-medium transition-colors duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                look.label,
                "max-narrow:wrap-break-word",
                hideLabel && "sr-only max-narrow:not-sr-only max-narrow:mb-2",
                dense && "narrow:pointer-fine:sr-only",
              )
        }
      >
        {name}
        {optional ? (
          <>
            {" "}
            <span
              className={cx(
                "font-normal",
                disabled ? "text-on-surface/38" : "text-pencil",
              )}
            >
              {optional}
            </span>
          </>
        ) : null}
      </label>
      <div
        ref={ref}
        {...handlers}
        className={cx(
          "relative flex",
          inRow
            ? "min-h-11.5"
            : height === "header"
              ? "min-h-touch-target"
              : "min-h-text-field",
          dense && "pointer-fine:min-h-text-field-dense",
          multiline ? "items-stretch" : "items-center",
          shape === "pill" ? "rounded-full" : "rounded-medium",
          disabled ? "text-on-surface/38" : "text-on-surface",
          // Colour, border width and the halo's opacity only, so it fades
          // under reduced motion too (06-motion § Reduced motion).
          "transition-[border-color,border-width,box-shadow] duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
          look.box,
        )}
      >
        {dense ? (
          // The label above, drawn inline: the one above stays the field's name.
          <span
            aria-hidden="true"
            className="hidden cursor-text py-2 ps-4 narrow:pointer-fine:inline text-body-medium text-on-surface-variant"
            onClick={() => document.getElementById(id)?.focus()}
          >
            {name}
          </span>
        ) : null}
        {children}
        <Reveal
          as="span"
          fade
          show={error && errorIcon && !disabled}
          className={cx("flex shrink-0", trailing ? "me-1" : "me-3")}
        >
          <Icon name="error" className="text-error" />
        </Reveal>
        {/* The trailing button's tooltip opens end-aligned, inside the field's width. */}
        <Reveal
          as="span"
          fade
          show={Boolean(trailing)}
          className={cx("me-1 flex shrink-0", TOOLTIPS_END)}
        >
          {trailing}
        </Reveal>
      </div>
      {hideSupporting ? null : (
        <div
          className={cx("flex gap-4 text-body-small", !inRow && "mt-1 min-h-4")}
        >
          <p
            id={`${id}-support`}
            aria-live={live}
            className={cx(
              "min-w-0 flex-1",
              error ? "text-error" : "text-on-surface-variant",
            )}
          >
            <Reveal
              as="span"
              show={Boolean(below)}
              atOnce={belowAtOnce}
              swap={error ? "error" : "help"}
            >
              {below}
            </Reveal>
          </p>
          {belowEnd}
        </div>
      )}
    </div>
  );
}
