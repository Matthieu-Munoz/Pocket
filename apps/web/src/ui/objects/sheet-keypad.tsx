"use client";

import { pressLook } from "@pocket/shared";
import { useState, useSyncExternalStore } from "react";
import { type Key, pressKey } from "@/ui/add/amount";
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

/**
 * The amount a sheet asks for, as typed: `onKey` for the keypad, `onRaw` for
 * the field. An amount filled in gives way to the first key.
 */
export function useSheetAmount(start: string) {
  const [raw, setRaw] = useState(start);
  const [fresh, setFresh] = useState(start !== "");
  const onRaw = (next: string) => {
    setFresh(false);
    setRaw(next);
  };
  const onKey = (key: Key) => {
    const step = pressKey(fresh ? "" : raw, key);
    if ("raw" in step) onRaw(step.raw);
    else if (fresh && key === "back") onRaw("");
  };
  return { raw, onRaw, onKey };
}

/**
 * Pocket's keys at the foot of a sheet that asks for an amount
 * (pocket-objects § Sheet rows): three columns, no validating key, the sheet
 * has its own button. They stay in view while what is above scrolls.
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
    <div className="sticky -bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-1 -mx-4 mt-3.5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] hidden grid-cols-3 gap-x-1.75 gap-y-1.5 bg-surface-container-low px-3.5 pt-3 pb-[calc(1.1875rem+env(safe-area-inset-bottom))] max-medium:[@media(min-height:480px)]:grid">
      {KEYS.map((key) => (
        <KeyButton key={key} className={look} onPress={() => onKey(key)}>
          <span
            aria-hidden={LABELS[key] ? true : undefined}
            className="text-[1.375rem]/[1.75rem] font-medium"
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
