"use client";

import { HOME_COPY } from "@pocket/shared";
import { type CSSProperties, useId, useRef } from "react";
import {
  displayAmount,
  editedAmount,
  preventJoinedAmounts,
  readAddAmount,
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
  refused,
  ink = false,
  readOnly = false,
  error,
}: {
  raw: string;
  onRaw: (raw: string, rejection?: string) => void;
  refused: string | null;
  ink?: boolean;
  readOnly?: boolean;
  /** The id of what says it is wrong. */
  error?: string;
}) {
  const id = useId();
  const keys = useSheetKeys();
  // A typed dot is displayed as a comma. Remember it until the group
  // is complete so 1.234,56 and 1.234.56 stay distinguishable.
  const typedDot = useRef(false);
  const shown = refused ?? displayAmount(raw);
  const reason = refused !== null ? readAddAmount(refused) : null;
  const refusal =
    reason && ("error" in reason ? reason.error : "Indique un montant");
  const refuse = (input: string) => onRaw("", input);
  const chars = Math.max(1, shown.length);
  return (
    <>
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
          {...preventJoinedAmounts(() => refuse(""))}
          inputMode={keys ? "none" : "decimal"}
          autoComplete="off"
          placeholder="0"
          size={chars}
          value={shown}
          readOnly={readOnly}
          aria-invalid={error || refusal ? true : undefined}
          aria-describedby={refusal ? `${id}-refusal` : error}
          className="obj-entry max-w-full min-w-[1ch] bg-transparent text-end caret-primary outline-none [field-sizing:content] placeholder:text-pencil-line placeholder:opacity-100"
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const input = event.nativeEvent as InputEvent;
            // Rejected text is verbatim. It contains no generated groups.
            const text = refusal
              ? event.currentTarget.value
              : editedAmount(event.currentTarget, input, raw);
            if (
              !raw.includes(",") ||
              !text.includes(",") ||
              input.inputType === "insertFromPaste"
            ) {
              typedDot.current =
                input.inputType === "insertText" &&
                input.data === "." &&
                text.endsWith(".");
            }
            const step = typeAmount(text);
            if ("raw" in step) {
              onRaw(step.raw);
            } else
              refuse(
                typedDot.current && !refusal ? text.replace(",", ".") : text,
              );
          }}
        />
        {/* _0 €_: the money format's no-break space, no box (D16.9). */}
        <span aria-hidden className="obj-entry">
          {"\u00a0€"}
        </span>
      </label>
      {refusal ? (
        <p
          role="alert"
          id={`${id}-refusal`}
          className="text-center text-body-small text-error"
        >
          {refusal}
        </p>
      ) : null}
    </>
  );
}
