"use client";

import { pressLook } from "@pocket/shared";
import { type CSSProperties, type ReactNode, useRef } from "react";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { pressClasses } from "@/ui/system/press";
import type { Key } from "./amount";

/** Spoken key labels (09-content § Add). */
const LABELS: Partial<Record<Key, string>> = {
  ",": "Virgule",
  "00": "Double zéro",
  back: "Effacer",
};

const DIGIT_ROWS: Key[][] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [",", "0", "00"],
];

/** The system long-press timeout, near enough (pocket-components § Keypad). */
const LONG_PRESS_MS = 500;

/**
 * Add's keypad on compact and touch web (pocket-components § Keypad): four
 * columns, digits in phone order, backspace top right, the tall key
 * (_Suivant_ or _Enregistrer_) spanning rows 2 to 4. Keys sit on their base and press down onto it (`press`
 * classes); input is committed on release, a press that slides off does
 * nothing. Long-press backspace clears the amount.
 */
export function Keypad({
  onKey,
  onSave,
  saveLabel,
  saveIcon = "check",
  saveDisabled = false,
  saving = false,
}: {
  onKey: (key: Key) => void;
  onSave: () => void;
  /** _Suivant_ (on to _C’était quoi ?_), _Enregistrer_, or _Enregistrer les modifications_. */
  saveLabel: string;
  /** `arrow_forward` for _Suivant_ (quick add § Screen 1), else `check`. */
  saveIcon?: "check" | "arrow_forward";
  /** Offline (web): writes are disabled (patterns § Web: online only). */
  saveDisabled?: boolean;
  saving?: boolean;
}) {
  const keyLook = pressClasses(
    pressLook({
      variant: "key",
      pressed: false,
      disabled: false,
      reducedMotion: false,
    }),
  );
  const saveLook = pressClasses(
    pressLook({
      variant: "keySave",
      pressed: saving,
      disabled: saveDisabled,
      reducedMotion: false,
    }),
  );
  return (
    <div className="rounded-t-extra-large bg-surface-container-low p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="grid grid-cols-4 gap-2 [grid-template-rows:repeat(4,minmax(var(--spacing-keypad-key-min-height),1fr))]">
        {DIGIT_ROWS.map((row, r) =>
          row.map((key, c) => (
            <KeyButton
              key={key}
              className={cx(keyLook, "col-start-auto")}
              style={{ gridRow: r + 1, gridColumn: c + 1 }}
              onPress={() => onKey(key)}
            >
              {/* _Virgule_, _Double zéro_ as the name from content, not an
                  aria-label the visible "00" isn't part of (WCAG 2.5.3). */}
              <span
                aria-hidden={LABELS[key] ? true : undefined}
                className="text-amount-key num-ink [font-variation-settings:var(--text-amount-key--font-variation-settings)]"
              >
                {key}
              </span>
              {LABELS[key] ? (
                <span className="sr-only">{LABELS[key]}</span>
              ) : null}
            </KeyButton>
          )),
        )}
        <KeyButton
          label={LABELS.back}
          className={keyLook}
          style={{ gridRow: 1, gridColumn: 4 }}
          onPress={() => onKey("back")}
          onLongPress={() => onKey("clear")}
        >
          <Icon name="backspace" className="text-on-surface-variant" />
        </KeyButton>
        <button
          type="button"
          aria-label={saveLabel}
          disabled={saveDisabled}
          aria-busy={saving || undefined}
          onClick={saving ? undefined : onSave}
          style={{ gridRow: "2 / span 3", gridColumn: 4 }}
          className={cx(
            "state-layer flex items-center justify-center rounded-large",
            saveDisabled
              ? "bg-on-surface/12 text-on-surface/38"
              : "bg-primary text-on-primary",
            saveLook,
          )}
        >
          <Icon name={saveIcon} filled={saving} />
        </button>
      </div>
    </div>
  );
}

function KeyButton({
  label,
  className,
  style,
  onPress,
  onLongPress,
  children,
}: {
  label?: string;
  className?: string;
  style?: CSSProperties;
  onPress: () => void;
  onLongPress?: () => void;
  children: ReactNode;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <button
      type="button"
      aria-label={label}
      style={style}
      // Keeps focus (and the caret) in the amount: a key never takes it.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={() => {
        longPressed.current = false;
        if (onLongPress) {
          timer.current = setTimeout(() => {
            longPressed.current = true;
            onLongPress();
          }, LONG_PRESS_MS);
        }
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // Committed on release (click), unless the long press already acted.
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        onPress();
      }}
      className={cx(
        "state-layer flex items-center justify-center rounded-large bg-field text-on-surface",
        className,
      )}
    >
      {children}
    </button>
  );
}
