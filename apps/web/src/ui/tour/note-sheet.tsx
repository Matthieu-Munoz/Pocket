"use client";

import {
  TOUR_COPY as C,
  type Cents,
  pressLook,
  TOUR_LINES,
  TOUR_SPENDING,
  type TourLineKey,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { type Key, rawCents } from "@/ui/add/amount";
import { KeyButton, LABELS } from "@/ui/add/keypad";
import { groupVars, iconOf } from "@/ui/objects/look";
import { ObjectSheet } from "@/ui/objects/sheet";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { pressClasses } from "@/ui/system/press";
import { noteKey } from "./tour-logic";

const KEYS: Key[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ",",
  "0",
  "back",
];

/** What the keyboard types; the rest is left to the page. */
const typed = (key: string): Key | null => {
  if (/^\d$/.test(key)) return key as Key;
  if (key === "," || key === ".") return ",";
  return key === "Backspace" ? "back" : null;
};

const KEY_LOOK = cx(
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

/** Gesture 3's own small sheet: an amount, then its line. Nothing is saved. */
export function NoteSheet({
  open,
  onClose,
  onNote,
}: {
  open: boolean;
  onClose: () => void;
  onNote: (line: TourLineKey, amount: Cents) => void;
}) {
  return (
    <ObjectSheet open={open} onClose={onClose} title={C.noteTitle}>
      {/* Each opening is a new expense; it stays drawn while it leaves. */}
      {open ? <NoteForm onNote={onNote} /> : null}
    </ObjectSheet>
  );
}

function NoteForm({
  onNote,
}: {
  onNote: (line: TourLineKey, amount: Cents) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [raw, setRaw] = useState("");
  const [missing, setMissing] = useState(false);
  const onKey = (key: Key) => {
    setMissing(false);
    setRaw((now) => (key === "clear" ? "" : noteKey(now, key)));
  };
  const latest = useRef(onKey);
  latest.current = onKey;
  // The keyboard types wherever the focus is in the sheet.
  useEffect(() => {
    const dialog = ref.current?.closest("dialog");
    if (!dialog) return;
    const onDown = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const key = typed(event.key);
      if (!key) return;
      event.preventDefault();
      latest.current(key);
    };
    dialog.addEventListener("keydown", onDown);
    return () => dialog.removeEventListener("keydown", onDown);
  }, []);
  const amount = rawCents(raw) ?? 0;
  return (
    <div ref={ref}>
      <p
        data-sheet-focus=""
        tabIndex={-1}
        aria-live="polite"
        className="tour-note-amount"
      >
        <span data-empty={raw === "" || undefined}>{raw || "0"}</span>
        <span>€</span>
      </p>
      <p aria-live="polite" className="tour-hint">
        {missing ? C.noteMissing : C.noteHint}
      </p>
      <div className="tour-tiles">
        {TOUR_LINES.filter((l) => TOUR_SPENDING.includes(l.key)).map((line) => (
          <button
            key={line.key}
            type="button"
            className="tour-tile state-layer"
            style={groupVars(line.color)}
            onClick={() => {
              if (amount > 0) onNote(line.key, amount);
              else setMissing(true);
            }}
          >
            <Icon
              name={iconOf(line.icon)}
              className="[--icon-size:1.375rem]!"
            />
            {line.name}
          </button>
        ))}
      </div>
      <div className="tour-keys">
        {KEYS.map((key) => (
          <KeyButton
            key={key}
            label={key === "back" ? LABELS.back : undefined}
            className={KEY_LOOK}
            onPress={() => onKey(key)}
            onLongPress={key === "back" ? () => onKey("clear") : undefined}
          >
            {key === "back" ? (
              <Icon name="backspace" />
            ) : (
              <>
                <span
                  aria-hidden={LABELS[key] ? true : undefined}
                  className="text-title-large"
                >
                  {key}
                </span>
                {LABELS[key] ? (
                  <span className="sr-only">{LABELS[key]}</span>
                ) : null}
              </>
            )}
          </KeyButton>
        ))}
      </div>
    </div>
  );
}
