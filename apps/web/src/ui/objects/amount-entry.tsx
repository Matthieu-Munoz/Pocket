"use client";

import { HOME_COPY } from "@pocket/shared";
import { type CSSProperties, useId } from "react";
import { displayAmount, typeAmount } from "@/ui/add/amount";
import { cx } from "@/ui/system/cx";
import { useSheetKeys } from "./sheet-keypad";

/**
 * The one amount a sheet asks for, big and in the middle: in pencil while it
 * is only tried (_Tester un achat_), in ink once it is real (a bill). The
 * sheet focuses it as it opens; an amount filled in is selected, so typing
 * replaces it. On a phone Pocket's keys write in it (`SheetKeypad`), not the
 * system's keyboard.
 */
export function AmountEntry({
  raw,
  onRaw,
  ink = false,
  readOnly = false,
  error,
}: {
  raw: string;
  onRaw: (raw: string) => void;
  ink?: boolean;
  readOnly?: boolean;
  /** The id of what says it is wrong. */
  error?: string;
}) {
  const id = useId();
  const keys = useSheetKeys();
  const shown = displayAmount(raw);
  const chars = Math.max(1, shown.length);
  return (
    <label
      htmlFor={id}
      data-ink={ink || undefined}
      className={cx(
        "group/entry flex items-baseline justify-center gap-2",
        ink ? "text-ink" : "text-pencil",
      )}
      style={{ "--chars": chars + 2 } as CSSProperties}
    >
      <span className="sr-only">{HOME_COPY.amount}</span>
      <input
        id={id}
        data-sheet-focus=""
        inputMode={keys ? "none" : "decimal"}
        autoComplete="off"
        placeholder="0"
        size={chars}
        value={shown}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={error}
        className="obj-entry max-w-full min-w-[1ch] rounded-small bg-transparent text-end caret-primary outline-none [field-sizing:content] placeholder:text-pencil-line placeholder:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const step = typeAmount(event.target.value);
          if ("raw" in step) onRaw(step.raw);
        }}
      />
      <span aria-hidden className="obj-entry">
        €
      </span>
    </label>
  );
}
