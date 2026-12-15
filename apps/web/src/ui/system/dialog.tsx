"use client";

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
} from "react";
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
 * A form's own button row (its submit button's): it stays at the bottom of
 * the dialog, on the dialog's surface and edge to edge, while the fields
 * scroll under it (system-components § Dialogs). It holds the dialog's
 * bottom padding, so nothing shows below it.
 */
const FORM_BUTTONS = [
  "has-[form>div>button[type=submit]]:pb-0",
  "[&_form>div:has(>button[type=submit])]:-mx-(--dialog-inline)",
  "[&_form>div:has(>button[type=submit])]:px-(--dialog-inline)",
  "[&_form>div:has(>button[type=submit])]:pt-3",
  "[&_form>div:has(>button[type=submit])]:pb-6",
  "[@media(min-height:30rem)]:[&_form>div:has(>button[type=submit])]:sticky",
  "[@media(min-height:30rem)]:[&_form>div:has(>button[type=submit])]:bottom-0",
  "[@media(min-height:30rem)]:[&_form>div:has(>button[type=submit])]:z-1",
  // The line editor pins its own (setup's step 5): not in a short window.
  "[@media(max-height:30rem)]:[&_.sticky]:static",
].join(" ");

/** What scrolls between the title and the buttons; in a short window the dialog does. */
const SCROLLER =
  "min-h-0 flex-1 scroll-pb-24 overflow-y-auto px-(--dialog-inline) pt-1 [@media(max-height:30rem)]:flex-none [@media(max-height:30rem)]:overflow-visible";

/**
 * Native `<dialog>` opened with `showModal()`: focus containment, Escape,
 * top layer, backdrop, focus return (system-components § Dialogs).
 *
 * No dialog cuts its text (§ Bottom sheets, owner round 3): it is never
 * wider than the window, its text wraps, inside a word when a name has no
 * space, and what is too tall scrolls between the title and the buttons. In
 * a window under 480px tall (a phone at 200 % zoom, or on its side) they
 * would leave it a line or two: there the whole dialog scrolls.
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
    <h1
      id={titleId}
      className="shrink-0 px-(--dialog-inline) pt-6 pb-3 text-headline-small max-[18rem]:text-title-large"
    >
      {title}
    </h1>
  );
  const body = children ? (
    <div
      id={bodyId}
      className={cx(
        "text-body-medium text-on-surface-variant",
        pinned || actions ? "pb-1" : "pb-6",
        FORM_BUTTONS,
        form
          ? "[&_form>div:has(>button[type=submit])]:bg-object"
          : "[&_form>div:has(>button[type=submit])]:bg-surface-container-high",
      )}
    >
      {children}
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
        "pocket-dialog m-auto w-[calc(100%-2rem)] max-w-dialog-max-width flex-col overflow-hidden rounded-extra-large p-0 wrap-anywhere text-on-surface shadow-level3 open:flex [@media(max-height:30rem)]:overflow-y-auto",
        // The inset of the title, the content and the buttons; a phone at
        // 200 % zoom (195px) keeps half the margins for the words.
        "[--dialog-inline:--spacing(6)] max-[18rem]:w-[calc(100%-1rem)] max-[18rem]:[--dialog-inline:--spacing(4)]",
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
          <div className={SCROLLER}>{body}</div>
          <div data-footer="" className="shrink-0 px-(--dialog-inline) pb-6">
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
          <div className={SCROLLER}>{body}</div>
          {actions ? (
            <div className="mt-5 flex shrink-0 flex-wrap justify-end gap-2 px-(--dialog-inline) pb-6">
              {actions}
            </div>
          ) : null}
        </>
      )}
    </dialog>
  );
}
