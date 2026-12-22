"use client";

import { HOME_COPY } from "@pocket/shared";
import { type CSSProperties, useId } from "react";
import {
  displayAmount,
  editedAmount,
  preventJoinedAmounts,
  typeAmount,
} from "@/ui/add/amount";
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
        "group/entry flex items-baseline justify-center",
        ink ? "text-ink" : "text-pencil",
      )}
      style={{ "--chars": chars + 2 } as CSSProperties}
    >
      <span className="sr-only">{HOME_COPY.amount}</span>
      <input
        id={id}
        data-sheet-focus=""
        onPaste={preventJoinedAmounts}
        inputMode={keys ? "none" : "decimal"}
        autoComplete="off"
        placeholder="0"
        size={chars}
        value={shown}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={error}
        className="obj-entry max-w-full min-w-[1ch] bg-transparent text-end caret-primary outline-none [field-sizing:content] placeholder:text-pencil-line placeholder:opacity-100"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const step = typeAmount(
            editedAmount(
              event.currentTarget,
              event.nativeEvent as InputEvent,
              raw,
            ),
          );
          if ("raw" in step) onRaw(step.raw);
        }}
      />
      {/* _0 €_: the money format's no-break space, no box (D16.9). */}
      <span aria-hidden className="obj-entry">
        {"\u00a0€"}
      </span>
    </label>
  );
}
