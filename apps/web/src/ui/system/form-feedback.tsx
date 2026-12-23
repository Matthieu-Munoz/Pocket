"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "./button";
import { focusField, invalidAnnouncement } from "./form-errors";
import { Reveal } from "./reveal";

/**
 * A server save that failed (patterns § Saving states, R13): the message at
 * the top of the form, above the first field, with _Réessayer_ when the save
 * can safely go again (`onRetry`). The form keeps every value.
 */
export function FormError({
  message,
  onRetry,
  className,
}: {
  message: string | null;
  onRetry?: () => void;
  /** Its column's gap, closed with it: `[--reveal-gap:--spacing(4)]`. */
  className?: string;
}) {
  return (
    <Reveal show={Boolean(message)} className={className}>
      <div
        role="alert"
        className="mb-2 flex flex-wrap items-center gap-2 rounded-medium bg-surface-container-high px-4 py-2 text-body-medium text-on-surface"
      >
        <span className="flex-1">{message}</span>
        {onRetry ? (
          <Button variant="text" onClick={onRetry}>
            Réessayer
          </Button>
        ) : null}
      </div>
    </Reveal>
  );
}

/**
 * An invalid submit (R14): `report(ids)` announces _[n] champs à corriger_
 * when more than one field is wrong, then moves focus to the first one.
 * Render `region` once in the form.
 */
export function useInvalidSubmit() {
  const [message, setMessage] = useState("");
  const report = (ids: readonly string[]) => {
    setMessage(invalidAnnouncement(ids.length));
    // After the errors render, so the field's own message is read with it.
    requestAnimationFrame(() => focusField(ids[0]));
  };
  const region = (
    <p className="sr-only" aria-live="polite">
      {message}
    </p>
  );
  return { report, region };
}

/**
 * Escape on the dialog holding `ref` (patterns § Leaving unsaved changes,
 * Web): with changes, the native close is cancelled and `onAsk` opens
 * _Abandonner les modifications ?_ instead.
 */
export function useDialogGuard(
  ref: RefObject<HTMLElement | null>,
  dirty: boolean,
  onAsk: () => void,
) {
  const state = useRef({ dirty, onAsk });
  state.current = { dirty, onAsk };
  useEffect(() => {
    const dialog = ref.current?.closest("dialog");
    if (!dialog) return;
    const onCancel = (event: Event) => {
      if (!state.current.dirty) return;
      event.preventDefault();
      state.current.onAsk();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [ref]);
}
