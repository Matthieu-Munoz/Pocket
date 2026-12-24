"use client";

import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { LiveAmounts } from "./cross-fade";
import { cx } from "./cx";
import { useKept } from "./use-kept";

export type DialogProps = {
  open: boolean;
  /** Called when the dialog closes: Escape, a close request, or `close()`. */
  onClose: () => void;
  /** While a confirmed operation cannot be cancelled, keep the page inert. */
  dismissible?: boolean;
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

/** The modals shown, the last on top, and whether Back is their page's own. */
const openModals: {
  dialog: ModalElement;
  backLeaves: boolean;
  latest: { readonly current: DialogCallbacks };
}[] = [];
const topModal = () => openModals.findLast(({ dialog }) => dialog.open);

/**
 * Whether the browser's Back closes a dialog first, not the page (WB-30). One
 * that waits for an answer from the network can't close: Back leaves its page,
 * as nothing else would.
 */
export function backClosesModal(): boolean {
  const top = topModal();
  if (!top || top.backLeaves) return false;
  const { dismissible, asks } = top.latest.current;
  return dismissible !== false || asks === true;
}

/**
 * Asks the top modal to close, as its own Escape does: a `cancel` it may
 * answer by asking about what was typed.
 */
export function closeTopModal(): void {
  const dialog = topModal()?.dialog;
  if (dialog?.dispatchEvent(new Event("cancel", { cancelable: true })))
    dialog.close();
}

type DialogCallbacks = {
  dismissible?: boolean;
  /** Not dismissible because it asks about what was typed (the object sheet). */
  asks?: boolean;
  onClose: () => void;
  onOpen?: (dialog: HTMLDialogElement) => void;
};

/** The `<dialog>` parts `useModalDialog` touches (a fake stands in for it in tests). */
type ModalElement = EventTarget &
  Pick<
    HTMLDialogElement,
    | "open"
    | "showModal"
    | "close"
    | "contains"
    | "isConnected"
    | "getBoundingClientRect"
    | "querySelectorAll"
    | "addEventListener"
    | "removeEventListener"
  > & {
    readonly ownerDocument: Pick<
      Document,
      | "activeElement"
      | "querySelectorAll"
      | "addEventListener"
      | "removeEventListener"
    >;
  };

/**
 * Tells `latest.current.onClose` when `dialog` closes, for the dialog's whole
 * life (the returned cleanup leaves the listener on). Next keeps a left
 * screen mounted in a hidden Activity, and hiding runs every effect cleanup:
 * `showWhileOpen`'s closes the dialog and the `close` event arrives a task
 * later. A listener removed in the same pass would leave the owner's `open`
 * true, and showing the screen again would open the dialog by itself. Wired
 * once per element, so showing it again adds no second listener. A dialog
 * taken out of the page (its owner unmounted) tells no one.
 */
export function listenForClose(
  dialog: ModalElement,
  latest: { readonly current: DialogCallbacks },
): () => void {
  const wired = closeOwners.has(dialog);
  closeOwners.set(dialog, latest);
  if (!wired) {
    const tell = closedBy(() => closeOwners.get(dialog)?.current.onClose());
    dialog.addEventListener("close", (event: Event) => {
      if (event.target === dialog && dialog.isConnected)
        tell({ currentTarget: dialog });
    });
  }
  return () => {};
}

const closeOwners = new WeakMap<
  ModalElement,
  { readonly current: DialogCallbacks }
>();

/** What a dialog may give its first focus to. */
const CONTROLS =
  ":is(a[href], button, input, select, textarea, [tabindex]):not([tabindex='-1'])";

/**
 * `showModal()` gives the focus to the first control. Safari, while something
 * moves on the page (a row that comes in as its sheet has just closed), may
 * leave it on the dialog itself: that control takes it then. Measured first:
 * until its styles are up to date, Safari still takes it for hidden.
 */
function focusFirst(dialog: ModalElement): void {
  const page = dialog.ownerDocument;
  const left = () => (page.activeElement as unknown) === dialog;
  if (!left()) return;
  dialog.getBoundingClientRect();
  for (const control of [
    // The one it opens on (a question's safe answer), else the first.
    ...dialog.querySelectorAll<HTMLElement>("[autofocus]"),
    ...dialog.querySelectorAll<HTMLElement>(CONTROLS),
  ]) {
    control.focus();
    if (!left()) return;
  }
}

/**
 * Shows `dialog` as a modal while its owner's `open` is true (the hook's
 * second effect); the returned cleanup closes it.
 */
export function showWhileOpen(
  dialog: ModalElement,
  {
    latest,
    scrimCloses,
    backLeaves = false,
  }: {
    latest: { readonly current: DialogCallbacks };
    scrimCloses: boolean;
    backLeaves?: boolean;
  },
): () => void {
  const page = dialog.ownerDocument;
  if (!dialog.open) {
    dialog.showModal();
    focusFirst(dialog);
    latest.current.onOpen?.(dialog as HTMLDialogElement);
  }
  const cancel = (event: Event) => {
    if (latest.current.dismissible === false) event.preventDefault();
  };
  // The second click of a double click that opened it lands on the scrim: it
  // doesn't close it.
  const scrim = (event: MouseEvent) => {
    if (
      scrimCloses &&
      event.target === dialog &&
      event.detail < 2 &&
      latest.current.dismissible !== false
    )
      dialog.close();
  };
  const onEscape = (event: Event) => {
    if (
      (event as KeyboardEvent).key !== "Escape" ||
      event.defaultPrevented ||
      !dialog.open
    )
      return;
    const focused = page.activeElement;
    if (focused && dialog.contains(focused)) return;
    const modals = page.querySelectorAll("dialog:modal");
    if ((modals[modals.length - 1] as unknown) !== dialog) return;
    event.preventDefault();
    if (latest.current.dismissible !== false) dialog.close();
  };
  const modal = { dialog, backLeaves, latest };
  openModals.push(modal);
  dialog.addEventListener("cancel", cancel);
  dialog.addEventListener("click", scrim);
  page.addEventListener("keydown", onEscape);
  return () => {
    dialog.removeEventListener("cancel", cancel);
    dialog.removeEventListener("click", scrim);
    page.removeEventListener("keydown", onEscape);
    if (dialog.open) dialog.close();
    openModals.splice(openModals.indexOf(modal), 1);
  };
}

/**
 * The one lifecycle of a modal `<dialog>` (RC18): every Pocket modal (the
 * shared Dialog, the month list, the object sheet, Add, the emoji picker)
 * keeps its own layout and uses this for the rest.
 *
 * - `open` opens it with `showModal()` (`onOpen` then runs: focus, scroll)
 *   and closes it when it turns false or the owner unmounts, as when Next
 *   keeps a screen mounted and hidden, where it would hold the next page
 *   inert.
 * - Every close, by its owner, Escape, the scrim or hiding the screen, tells
 *   `onClose`, once the dialog is really closed (a late or bubbled `close`
 *   from a dialog inside it is ignored: `closedBy`), so a screen shown again
 *   doesn't open it by itself (`listenForClose`).
 * - `scrimCloses`: a click on the backdrop closes it.
 * - The browser's Back closes it and leaves the page (`leave-guard.tsx`),
 *   except a dialog that is a page of its own (`backLeaves`: Add).
 * - Escape closes it even when focus has left it (Tab past its last
 *   control lands on the page's body, where the dialog's own cancel never
 *   fires), when it is the top modal.
 */
export function useModalDialog(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
  {
    onClose,
    onOpen,
    dismissible,
    asks,
    scrimCloses = false,
    backLeaves = false,
  }: DialogCallbacks & { scrimCloses?: boolean; backLeaves?: boolean },
): void {
  const latest = useRef<DialogCallbacks>({
    onClose,
    onOpen,
    dismissible,
    asks,
  });
  latest.current = { onClose, onOpen, dismissible, asks };

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    return listenForClose(dialog, latest);
  }, [ref]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    return showWhileOpen(dialog, { latest, scrimCloses, backLeaves });
  }, [open, ref, scrimCloses, backLeaves]);
}

/** Whether the modal around this one is on its way out. */
const Leaving = createContext(false);
export const LeavingModal = Leaving.Provider;

/**
 * What a modal shows until its exit has ended (useKept): its owner may drop
 * the title, the form or the question in the render that closes it. A modal
 * inside it leaves with it.
 */
export function useModalContent<T>(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
  now: T,
) {
  const around = useContext(Leaving);
  return useKept(ref, open && !around, now, true);
}

/** The least the title and the buttons may leave the content: a 56px field and its focus halo. */
const ROOM_MIN = 64;

/** The button rows that stay at the bottom of what scrolls: a form's own, the line editor's tray. */
export const BUTTON_ROWS =
  "form > div:has(> button[type=submit]), .sticky, .obj-tray";

/**
 * The height `el`'s siblings take in the column around it, up to `dialog`;
 * not what is leaving it (`data-out`), whose room is about to be free.
 */
function frameHeight(el: HTMLElement, dialog: HTMLElement): number {
  const px = (length: string) => Number.parseFloat(length) || 0;
  let height = 0;
  let inner = el;
  while (inner !== dialog && inner.parentElement) {
    const parent = inner.parentElement;
    const { paddingTop, paddingBottom } = getComputedStyle(parent);
    height += px(paddingTop) + px(paddingBottom);
    for (const child of parent.children) {
      if (child === inner || !(child instanceof HTMLElement)) continue;
      if (child.hasAttribute("data-out")) continue;
      const { position, marginTop, marginBottom } = getComputedStyle(child);
      // Out of the column: a dialog over this one, words for a screen reader.
      if (position === "absolute" || position === "fixed") continue;
      if (child.offsetHeight === 0) continue;
      height += child.offsetHeight + px(marginTop) + px(marginBottom);
    }
    inner = parent;
  }
  return height;
}

/**
 * Whether the dialog `ref` is too short to keep its title and buttons in view
 * (system-components § Dialogs): what they leave of its height to the part
 * that scrolls (`data-scroller`) is less than a field, and its content needs
 * more. The whole dialog scrolls then. Measured, not a window's height: at
 * 195px a title on one line leaves room, one on five lines doesn't. The room
 * is the same in both layouts, and going back takes 8px more, so that one
 * can't keep calling the other. It also keeps `--dialog-buttons`, the height
 * of the form's own button row, for the scroller's padding: a field that
 * takes focus isn't left under that row.
 */
export function useShortDialog(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
): boolean {
  const [short, setShort] = useState(false);
  const measure = useRef(() => {
    const dialog = ref.current;
    if (!dialog?.open) return;
    const own = (selector: string) =>
      [...dialog.querySelectorAll<HTMLElement>(selector)].filter(
        // Not a step on its way out: Add's two are both there while they swap.
        (el) => el.closest("dialog") === dialog && !el.closest("[data-out]"),
      );
    const scroller = own("[data-scroller]")[0];
    if (!scroller) return;
    const buttons = own(BUTTON_ROWS)
      .filter((el) => scroller.contains(el))
      .reduce((sum, el) => sum + el.offsetHeight, 0);
    const room = dialog.clientHeight - frameHeight(scroller, dialog) - buttons;
    const content = scroller.scrollHeight - buttons;
    dialog.style.setProperty("--dialog-buttons", `${buttons}px`);
    setShort((was) =>
      was ? room < ROOM_MIN + 8 : room < ROOM_MIN && content > room + 1,
    );
  });
  // After each render: a longer title, another step, buttons that wrap.
  useLayoutEffect(() => measure.current());
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const observer = new ResizeObserver(() => measure.current());
    observer.observe(dialog);
    return () => observer.disconnect();
  }, [ref, open]);
  return short;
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
].join(" ");

const FORM_BUTTONS_PINNED = [
  "[&_form>div:has(>button[type=submit])]:sticky",
  "[&_form>div:has(>button[type=submit])]:bottom-0",
  "[&_form>div:has(>button[type=submit])]:z-1",
  // The line editor's tray (setup's step 5) sticks at every height here:
  // its own rule lets it go under 28rem, where Plan's page scrolls.
  "[&_.obj-tray]:sticky",
  "[&_.obj-tray]:bottom-0",
].join(" ");

/** The line editor pins its own row (setup's step 5): not in a short dialog. */
const FORM_BUTTONS_SHORT = "[&_.sticky]:static [&_.obj-tray]:static";

/**
 * A dialog too tall for its window gives the focus to what scrolls in it: it
 * goes to the first control there that takes it instead (a form's first
 * field). One with nothing to press keeps it, so its keys scroll.
 */
function focusInside() {
  for (const el of document.querySelectorAll<HTMLElement>(
    "[data-scroller]:focus :is(input,select,textarea,a,button:not([tabindex='-1']))",
  ))
    if (el.closest("[data-scroller]:focus")) el.focus({ preventScroll: true });
}

/**
 * Native `<dialog>` opened with `showModal()`: focus containment, Escape,
 * top layer, backdrop, focus return (system-components § Dialogs).
 *
 * No dialog cuts its text (§ Bottom sheets, owner round 3): it is never
 * wider than the window, its text wraps, inside a word when a name has no
 * space, and what is too tall scrolls between the title and the buttons.
 * Only where those two leave less than a field, the whole dialog scrolls
 * (`useShortDialog`).
 */
export function Dialog({
  open: asked,
  onClose,
  dismissible,
  ...content
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const { shown, open, leaving } = useModalContent(ref, asked, content);
  const {
    title,
    children,
    actions,
    footer,
    alert = false,
    form = false,
    className,
  } = shown;
  const titleId = useId();
  const bodyId = useId();
  const pinned = footer !== undefined && footer !== null;
  useKeyboardInset(ref, open && pinned);

  useModalDialog(ref, open, {
    onClose,
    dismissible,
    // The field a new object starts on (`data-autofocus`).
    onOpen: (dialog) => {
      const start = dialog.querySelector<HTMLElement>("[data-autofocus]");
      if (start) start.focus({ preventScroll: true });
      else focusInside();
    },
  });
  const short = useShortDialog(ref, open);

  // The title stays pinned and only what is under it scrolls
  // (system-components § Dialogs; Phase 7, audit question 5). The scroller
  // keeps 4px inside its edges so a field's focus halo isn't cut.
  const heading = (
    <h1
      id={titleId}
      className="shrink-0 px-(--dialog-inline) pt-6 pb-3 text-headline-small max-narrow:text-title-large"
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
        short ? FORM_BUTTONS_SHORT : FORM_BUTTONS_PINNED,
        form
          ? "[&_form>div:has(>button[type=submit])]:bg-object"
          : "[&_form>div:has(>button[type=submit])]:bg-surface-container-high",
      )}
    >
      <LiveAmounts>{children}</LiveAmounts>
    </div>
  ) : null;
  const scroller = (
    <div
      data-scroller=""
      className={cx(
        // Positioned: it holds its screen reader words, which would
        // otherwise make the dialog itself taller than its edge.
        "relative px-(--dialog-inline) pt-1",
        short
          ? "flex-none"
          : "min-h-0 flex-1 scroll-pb-[calc(var(--dialog-buttons,0px)+--spacing(2))] overflow-y-auto",
      )}
    >
      {body}
    </div>
  );

  return (
    <dialog
      ref={ref}
      role={alert ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={children ? bodyId : undefined}
      className={cx(
        "pocket-dialog m-auto w-[calc(100%-2rem)] max-w-dialog-max-width flex-col rounded-extra-large p-0 wrap-anywhere text-on-surface shadow-level3 open:flex",
        short ? "overflow-y-auto" : "overflow-hidden",
        // The inset of the title, the content and the buttons; a phone at
        // 200 % zoom (195px) keeps half the margins for the words.
        "[--dialog-inline:--spacing(6)] max-narrow:w-[calc(100%-1rem)] max-narrow:[--dialog-inline:--spacing(4)]",
        pinned
          ? "bottom-[var(--keyboard-inset,0px)] max-h-[calc(100dvh-var(--keyboard-inset,0px)-2rem)]"
          : "max-h-[calc(100dvh-2rem)]",
        form ? "bg-object" : "bg-surface-container-high",
        className,
      )}
    >
      <LeavingModal value={leaving}>
        {heading}
        {pinned ? (
          <>
            {scroller}
            <div data-footer="" className="shrink-0 px-(--dialog-inline) pb-6">
              {footer}
              {actions ? (
                <div
                  data-actions=""
                  className="mt-2 flex flex-wrap justify-end gap-2"
                >
                  {actions}
                </div>
              ) : null}
            </div>
          </>
        ) : (
          <>
            {scroller}
            {actions ? (
              <div
                data-actions=""
                className="mt-5 flex shrink-0 flex-wrap justify-end gap-2 px-(--dialog-inline) pb-6"
              >
                {actions}
              </div>
            ) : null}
          </>
        )}
      </LeavingModal>
    </dialog>
  );
}
