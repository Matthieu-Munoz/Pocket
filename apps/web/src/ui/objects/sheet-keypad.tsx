"use client";

import { pressLook } from "@pocket/shared";
import { useState, useSyncExternalStore } from "react";
import {
  type Key,
  pressKey,
  refusalMessage,
  settledAmount,
  type TypingStep,
  typeAmount,
} from "@/ui/add/amount";
import { KeyButton, LABELS } from "@/ui/add/keypad";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { pressClasses } from "@/ui/system/press";

const KEYS: Key[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0"];

/**
 * Where a sheet has Pocket's keypad: a phone, upright. Wider, the keyboard
 * types; shorter (turned, or zoomed in), the keys would cover the button.
 */
const PHONE = "(max-width: 599.98px) and (min-height: 480px)";

const watch = (listener: () => void) => {
  const list = window.matchMedia(PHONE);
  list.addEventListener("change", listener);
  return () => list.removeEventListener("change", listener);
};

/** Whether the system's keyboard stays away: Pocket's keys are there. */
export function useSheetKeys(): boolean {
  return useSyncExternalStore(
    watch,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/** One point in the digits: shown as the comma, it was typed as a point. */
const DOTTED = /^\d*\.\d*$/;

/** What the field shows and refuses. `text`: as it stands on screen. */
export type RefusedAmount = { text: string; message: string };

/**
 * The amount a sheet asks for, as typed: `onKey` for the keypad, `onRaw` for
 * the field. An amount filled in gives way to the first key.
 */
export function useSheetAmount(start: string) {
  const [raw, setRaw] = useState(start);
  const [fresh, setFresh] = useState(start !== "");
  // Keep the text rejected by the field visible to the keypad too. Only
  // a corrected value may reach the sheet's preview or submit action.
  const [refused, setRefused] = useState<RefusedAmount | null>(null);
  // The field displays both decimal keys as a comma. Keep the actual key
  // until that separator is removed, including during refused-input repair.
  const [dot, setDot] = useState(false);
  const set = (next: string, typedDot: boolean, no: RefusedAmount | null) => {
    setDot(typedDot);
    setRefused(no);
    setFresh(false);
    setRaw(next);
  };
  const onRaw = (next: string) => set(next, false, null);
  const text = refused?.text ?? raw;
  /** An edit in the field: a paste refused leaves what was there. */
  const onTyping = (step: TypingStep) => {
    if ("raw" in step) set(step.raw, step.dot, null);
    else
      set("", step.whole && dot, {
        text: step.whole ? text : step.text,
        message: refusalMessage(step.text),
      });
  };
  const onKey = (key: Key) => {
    if (refused !== null) {
      // Under a paste refused, the amount is still good: the key goes on.
      const kept = typeAmount(refused.text);
      if ("raw" in kept) {
        const step = pressKey(kept.raw, key);
        onRaw("raw" in step ? step.raw : kept.raw);
      } else if (key === "clear") onRaw("");
      else if (key === "back") {
        const left = refused.text.slice(0, -1);
        const step = typeAmount(left);
        if ("raw" in step) set(step.raw, DOTTED.test(left), null);
        else set("", false, { text: left, message: refusalMessage(left) });
      }
      return;
    }
    const step = pressKey(fresh ? "" : raw, key);
    // Back from `1.234`, the comma is still the point that was typed.
    const point = dot || (key === "back" && DOTTED.test(raw.slice(0, -1)));
    if ("raw" in step) set(step.raw, point && step.raw.includes(","), null);
    else if (fresh && key === "back") onRaw("");
  };
  /** An amount put there by a button: the next key replaces it, as at the start. */
  const fill = (next: string) => {
    onRaw(next);
    setFresh(next !== "");
  };
  return {
    raw,
    onRaw,
    onKey,
    fill,
    entry: {
      raw: text,
      dot,
      refused,
      onTyping,
      onSettled: () => {
        const total = settledAmount(raw);
        if (total !== raw) onRaw(total);
      },
    },
  };
}

/**
 * Pocket's keys at the foot of a sheet that asks for an amount
 * (pocket-objects § Sheet rows): three columns, no validating key, the sheet
 * has its own button. Leave 12rem above the roughly 16rem keypad for
 * the sheet title and action. Where enlarged text needs more room,
 * the keys scroll into view instead of covering the confirmation.
 */
export function SheetKeypad({ onKey }: { onKey: (key: Key) => void }) {
  const look = cx(
    pressClasses(
      pressLook({
        variant: "key",
        pressed: false,
        disabled: false,
        reducedMotion: false,
      }),
    ),
    "h-11.5 rounded-[0.8125rem] bg-slip",
  );
  return (
    <div
      data-sheet-keypad=""
      className="sticky bottom-[min(calc(-1.25rem-env(safe-area-inset-bottom)),calc(100dvh-28rem-env(safe-area-inset-bottom)))] z-1 -mx-4 mt-3.5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] hidden grid-cols-3 gap-x-1.75 gap-y-1.5 bg-surface-container-low px-3.5 pt-3 pb-[calc(1.1875rem+env(safe-area-inset-bottom))] max-medium:[@media(min-height:480px)]:grid"
    >
      {KEYS.map((key) => (
        <KeyButton key={key} className={look} onPress={() => onKey(key)}>
          <span
            aria-hidden={LABELS[key] ? true : undefined}
            className="text-title-large"
          >
            {key}
          </span>
          {LABELS[key] ? <span className="sr-only">{LABELS[key]}</span> : null}
        </KeyButton>
      ))}
      <KeyButton
        label={LABELS.back}
        className={look}
        onPress={() => onKey("back")}
        onLongPress={() => onKey("clear")}
      >
        <Icon name="backspace" />
      </KeyButton>
    </div>
  );
}
