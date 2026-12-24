"use client";

import { HOME_COPY } from "@pocket/shared";
import {
  type ChangeEventHandler,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import {
  displayAmount,
  enterSettles,
  preventJoinedAmounts,
  rawCents,
  refusalMessage,
  type TypingStep,
  typeAmount,
  typeInField,
  wasLeft,
} from "@/ui/add/amount";
import { cx } from "@/ui/system/cx";
import { SumLine, SumUnder, useSumTotal } from "@/ui/system/money-field-total";
import { type RefusedAmount, useSheetKeys } from "./sheet-keypad";

/**
 * The one amount a sheet asks for, big and in the middle: in pencil while it
 * is only tried (_Tester un achat_), in ink once it is real (a bill). The
 * sheet focuses it as it opens; an amount filled in is selected, so typing
 * replaces it. On a phone Pocket's keys write in it (`SheetKeypad`), not the
 * system's keyboard. A sum shows as typed, its total under it, until the
 * field is left.
 */
export function AmountEntry({
  raw,
  dot,
  refused,
  onTyping,
  onSettled,
  ink = false,
  readOnly = false,
  error,
  note,
}: {
  /** What is on screen, refused or not. */
  raw: string;
  /** Its comma was typed as a dot (`Typing`). */
  dot: boolean;
  refused: RefusedAmount | null;
  onTyping: (step: TypingStep) => void;
  /** The field is left: a sum becomes its total. */
  onSettled: () => void;
  ink?: boolean;
  readOnly?: boolean;
  /** The id of what says it is wrong. */
  error?: string;
  /** The sheet's own line under the amount. */
  note?: ReactNode;
}) {
  const shown = displayAmount(raw);
  return (
    <SheetAmountField
      shown={shown}
      readOnly={readOnly}
      ink={ink}
      error={error}
      note={note}
      refusal={refused?.message ?? null}
      unfinished={
        raw !== "" && rawCents(raw) === null ? refusalMessage(raw) : null
      }
      onSettled={onSettled}
      onJoined={() => onTyping({ reject: "format", text: "", whole: true })}
      onInput={(event) => {
        // Replacing a displayed comma with a comma keeps the DOM value
        // unchanged. React skips onChange, but the explicit edit counts.
        const input = event.nativeEvent as InputEvent;
        if (event.currentTarget.value !== shown) return;
        if (refused) {
          // The amount still there, put back over itself after a paste
          // refused: it counts again.
          const kept = typeAmount(raw);
          if ("raw" in kept) onTyping({ raw: kept.raw, dot, whole: false });
        } else if (
          dot &&
          (input.data === "," ||
            input.inputType === "insertFromPaste" ||
            input.inputType === "insertFromDrop")
        )
          onTyping({ raw, dot: false, whole: false });
      }}
      onChange={(event) =>
        onTyping(
          typeInField(event.currentTarget, event.nativeEvent as InputEvent, {
            raw,
            dot,
          }),
        )
      }
    />
  );
}

/** Shared appearance and native editing for purchases and signed bank balances. */
export function SheetAmountField({
  shown,
  ink,
  readOnly = false,
  error,
  note,
  ownLine = false,
  refusal,
  unfinished = null,
  onSettled,
  onJoined,
  onInput,
  onChange,
}: {
  shown: string;
  ink: boolean;
  readOnly?: boolean;
  error?: string;
  /**
   * What the sheet says under the amount, in a line whose room is kept: a
   * sum's total takes it, and a refusal before both. Without one the total
   * uses the room left under the figure, and moves nothing.
   */
  note?: ReactNode;
  /** The sheet draws that line itself (`SumLine`), wider than the field. */
  ownLine?: boolean;
  refusal: string | null;
  /** Why it is worth nothing yet: said once the field is left. */
  unfinished?: string | null;
  onSettled: () => void;
  onJoined: () => void;
  onInput?: ComponentProps<"input">["onInput"];
  onChange: ChangeEventHandler<HTMLInputElement>;
}) {
  const id = useId();
  const keys = useSheetKeys();
  const chars = Math.max(1, shown.length);
  const sum = useSumTotal(shown);
  const [left, setLeft] = useState(false);
  // The window lost the focus, not the field: it comes back as it was.
  const away = useRef(false);
  const message = refusal ?? (left ? unfinished : null);
  const total = message === null ? sum : null;
  const refused = message ? (
    <span role="alert" id={`${id}-refusal`} className="text-error">
      {message}
    </span>
  ) : null;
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
          {...preventJoinedAmounts(onJoined)}
          inputMode={keys ? "none" : "decimal"}
          autoComplete="off"
          placeholder="0"
          size={chars}
          value={shown}
          readOnly={readOnly}
          aria-invalid={error || message ? true : undefined}
          aria-describedby={message ? `${id}-refusal` : error}
          className="obj-entry max-w-full min-w-[1ch] bg-transparent text-end caret-primary outline-none [field-sizing:content] placeholder:text-pencil-line placeholder:opacity-100"
          onFocus={(event) => {
            setLeft(false);
            if (!away.current) event.currentTarget.select();
            away.current = false;
          }}
          onBlur={(event) => {
            const field = event.currentTarget;
            away.current = document.activeElement === field;
            if (!wasLeft(field)) return;
            setLeft(true);
            onSettled();
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              enterSettles(event.currentTarget)
            )
              onSettled();
          }}
          onInput={onInput}
          onChange={onChange}
        />
        {/* _0 €_: the money format's no-break space, no box (D16.9). */}
        <span aria-hidden className="obj-entry">
          {"\u00a0€"}
        </span>
      </label>
      {ownLine ? (
        refused && <p className="text-center text-body-small">{refused}</p>
      ) : note === undefined ? (
        <SumUnder cents={total} refused={refused} />
      ) : (
        <SumLine total={total} refused={refused} note={note} />
      )}
    </>
  );
}
