"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { cx } from "./cx";

export type DialogProps = {
  open: boolean;
  /** Called when the dialog closes: Escape, a close request, or `close()`. */
  onClose: () => void;
  /** The question (confirmations) or the form's title. */
  title: string;
  /** The consequence, or the form. */
  children?: ReactNode;
  /** Buttons, end-aligned; put `autoFocus` on the least destructive one. */
  actions?: ReactNode;
  /** Confirmations: `role="alertdialog"`. */
  alert?: boolean;
  /** Web form dialogs use `pocket.object` instead of `surfaceContainerHigh`. */
  form?: boolean;
  className?: string;
};

/**
 * Native `<dialog>` opened with `showModal()`: focus containment, Escape,
 * top layer, backdrop, focus return (system-components § Dialogs).
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  alert = false,
  form = false,
  className,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      role={alert ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={children ? bodyId : undefined}
      onClose={onClose}
      className={cx(
        "pocket-dialog m-auto w-[calc(100%-2rem)] max-w-dialog-max-width min-w-dialog-min-width rounded-extra-large p-6 text-on-surface shadow-level3",
        form ? "bg-object" : "bg-surface-container-high",
        className,
      )}
    >
      <h1 id={titleId} className="mb-4 text-headline-small">
        {title}
      </h1>
      {children ? (
        <div id={bodyId} className="text-body-medium text-on-surface-variant">
          {children}
        </div>
      ) : null}
      {actions ? (
        <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>
      ) : null}
    </dialog>
  );
}
