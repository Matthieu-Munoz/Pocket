"use client";

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
import { LiveAmounts } from "./cross-fade";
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
  /**
   * Form dialogs: what stays in view at the bottom while the title and the
   * form scroll under it, above `actions` (a Result strip; pocket-components
   * § Result strip, patterns § Computed results). With a footer the buttons
   * are pinned too; a submit button outside the `<form>` names it with
   * `form={formId}`. The dialog stays above the on-screen keyboard.
   */
  footer?: ReactNode;
  /** Confirmations: `role="alertdialog"`. */
  alert?: boolean;
  /** Web form dialogs use `pocket.object` instead of `surfaceContainerHigh`. */
  form?: boolean;
  className?: string;
};

/**
 * The height the on-screen keyboard covers at the bottom of a window
 * `layoutHeight` tall (mobile browsers shrink only the visual viewport).
 */
export function keyboardInset(
  layoutHeight: number,
  visual: { height: number; offsetTop: number },
): number {
  return Math.max(
    0,
    Math.round(layoutHeight - visual.height - visual.offsetTop),
  );
}

/**
 * While `active`, keeps `--keyboard-inset` on `ref`'s element at the height
 * the on-screen keyboard covers, so a pinned footer can stay above it
 * (`bottom-[var(--keyboard-inset,0px)]`).
 */
export function useKeyboardInset(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
) {
  useEffect(() => {
    const element = ref.current;
    const visual = window.visualViewport;
    if (!active || !element || !visual) return;
    const update = () =>
      element.style.setProperty(
        "--keyboard-inset",
        `${keyboardInset(window.innerHeight, visual)}px`,
      );
    update();
    visual.addEventListener("resize", update);
    visual.addEventListener("scroll", update);
    return () => {
      visual.removeEventListener("resize", update);
      visual.removeEventListener("scroll", update);
      element.style.removeProperty("--keyboard-inset");
    };
  }, [ref, active]);
}

/**
 * A `<dialog>`'s `close` handler: the event arrives a task after `close()`,
 * so one from an earlier close leaves a dialog opened again since open
 * (_Annuler_ then the same button at once, G-29).
 */
export function closedBy(
  onClose: () => void,
): (event: { readonly currentTarget: { readonly open: boolean } }) => void {
  return (event) => {
    if (!event.currentTarget.open) onClose();
  };
}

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
  footer,
  alert = false,
  form = false,
  className,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const pinned = footer !== undefined && footer !== null;
  useKeyboardInset(ref, open && pinned);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The title stays pinned and only what is under it scrolls
  // (system-components § Dialogs; Phase 7, audit question 5). The scroller
  // keeps 4px inside its edges so a field's focus halo isn't cut.
  const heading = (
    <h1 id={titleId} className="shrink-0 px-6 pt-6 pb-3 text-headline-small">
      {title}
    </h1>
  );
  const body = children ? (
    <div id={bodyId} className="text-body-medium text-on-surface-variant">
      <LiveAmounts>{children}</LiveAmounts>
    </div>
  ) : null;

  return (
    <dialog
      ref={ref}
      role={alert ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={children ? bodyId : undefined}
      onClose={closedBy(onClose)}
      className={cx(
        "pocket-dialog m-auto w-[calc(100%-2rem)] max-w-dialog-max-width min-w-dialog-min-width flex-col overflow-hidden rounded-extra-large p-0 text-on-surface shadow-level3 open:flex",
        pinned
          ? "bottom-[var(--keyboard-inset,0px)] max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)]"
          : "max-h-[calc(100dvh-2rem)]",
        form ? "bg-object" : "bg-surface-container-high",
        className,
      )}
    >
      {heading}
      {pinned ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-1">
            {body}
          </div>
          <div data-footer="" className="shrink-0 px-6 pb-6">
            {footer}
            {actions ? (
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                {actions}
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div
            className={cx(
              "min-h-0 flex-1 overflow-y-auto px-6 pt-1",
              actions ? "pb-1" : "pb-6",
            )}
          >
            {body}
          </div>
          {actions ? (
            <div className="mt-5 flex shrink-0 flex-wrap justify-end gap-2 px-6 pb-6">
              {actions}
            </div>
          ) : null}
        </>
      )}
    </dialog>
  );
}
