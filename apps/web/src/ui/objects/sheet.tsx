"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useConfirmLeave, useLeaveGuard } from "@/ui/pocket/leave-guard";
import {
  LeavingModal,
  useKeyboardInset,
  useModalContent,
  useModalDialog,
} from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";

/** A Select's list while it is open, where the browser can say so. */
const OPEN_LIST =
  typeof CSS !== "undefined" && CSS.supports?.("selector(:open)")
    ? "select:open"
    : null;

const Draft = createContext<((typed: boolean) => void) | null>(null);

/**
 * In a sheet's form: whether something is typed that closing it would lose.
 * While it is, Escape, the scrim, _Fermer_, a link and the browser's Back
 * ask _Abandonner les modifications ?_ first (patterns § Leaving unsaved
 * changes). Its owner closes it at once, as after a save.
 */
export function useSheetDraft(typed: boolean): void {
  const tell = useContext(Draft);
  // Before the next press, which may come right behind the last key.
  useLayoutEffect(() => {
    tell?.(typed);
    return () => tell?.(false);
  }, [tell, typed]);
}

/** The same, where the sheet and its form are drawn by one component. */
export function SheetDraft({ typed }: { typed: boolean }) {
  useSheetDraft(typed);
  return null;
}

/**
 * The sheet an object opens, named after what was pressed (pocket-objects
 * § Sheet rows): the native `<dialog>`, at the bottom under 600, 430 wide
 * and centred above. Escape, the scrim and _Fermer_ close it, and the focus
 * goes back to what opened it; a form in it can hold it for what is typed
 * (`useSheetDraft`). A screen left with it open takes it along:
 * Next keeps that screen mounted and hidden, where a modal dialog would hold
 * the next page inert. It keeps what it shows until it has slid away.
 */
export function ObjectSheet({
  open: asked,
  onClose,
  ...content
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { shown, open, leaving } = useModalContent(ref, asked, content);
  const { title, children } = shown;
  useKeyboardInset(ref, open);
  const [typed, setTyped] = useState(false);
  // Closed, it keeps what it shows: nothing is left to lose.
  useLeaveGuard(open && typed);
  const confirmLeave = useConfirmLeave();
  const leave = () => {
    const close = () => ref.current?.close();
    if (typed) confirmLeave(close);
    else close();
  };
  // Its `close` tells the owner, hidden or not; the scrim and Escape (even
  // with focus gone from it) close it (RC18, WS-16).
  useModalDialog(ref, open, {
    onClose,
    dismissible: !typed,
    asks: typed,
    scrimCloses: true,
    // The field a sheet asks for (`data-sheet-focus`), else _Fermer_.
    onOpen: (dialog) => {
      // The same dialog each time: not where the last one was left.
      if (scroller.current) scroller.current.scrollTop = 0;
      dialog
        .querySelector<HTMLElement>("[data-sheet-focus]")
        ?.focus({ preventScroll: true });
    },
  });
  const asking = useRef(leave);
  asking.current = leave;
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open || !typed) return;
    const ask = () => asking.current();
    // The key itself: a second Escape in a row closes a dialog whose first
    // `cancel` was refused, and one pressed outside it sends none.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || !dialog.open) return;
      const modals = document.querySelectorAll("dialog:modal");
      if (modals[modals.length - 1] !== dialog) return;
      // A list open in it: the key closes the list, as with nothing typed.
      if (OPEN_LIST && dialog.querySelector(OPEN_LIST)) return;
      event.preventDefault();
      ask();
    };
    // Android's Back, or a scrim.
    const onCancel = (event: Event) => {
      if (event.target === dialog) ask();
    };
    const onScrim = (event: MouseEvent) => {
      if (event.target === dialog && event.detail < 2) ask();
    };
    document.addEventListener("keydown", onEscape, true);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("click", onScrim);
    return () => {
      document.removeEventListener("keydown", onEscape, true);
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("click", onScrim);
    };
  }, [open, typed]);
  // Another thing opened from inside it, in its place: what was pressed is
  // gone, so the focus starts over, as when it opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per thing shown
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog?.open || dialog.contains(document.activeElement)) return;
    if (document.activeElement !== document.body) return;
    const first =
      dialog.querySelector<HTMLElement>("[data-sheet-focus]") ??
      dialog.querySelector<HTMLElement>("button");
    first?.focus({ preventScroll: true });
  }, [title]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="pocket-dialog obj-sheet flex-col p-0 wrap-anywhere text-on-surface open:flex"
    >
      <div className="flex min-h-12 shrink-0 items-center gap-2 ps-4 pe-3 pt-2 medium:ps-6 medium:pe-5 medium:pt-3.5">
        <h2
          id={titleId}
          className="flex-1 text-headline-small-compact [font-variation-settings:var(--text-headline-small-compact--font-variation-settings)]"
        >
          {title}
        </h2>
        <IconButton icon="close" label="Fermer" onClick={leave} />
      </div>
      {/* Reserve the pinned portion of SheetKeypad when the browser
          scrolls a field or action into view during Tab navigation. */}
      <div
        ref={scroller}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain max-medium:[@media(min-height:480px)]:has-[[data-sheet-keypad]]:scroll-pb-[clamp(0px,100dvh-11rem,15rem)] px-4 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))] medium:px-6 medium:pb-6"
      >
        <LeavingModal value={leaving}>
          <Draft value={setTyped}>{children}</Draft>
        </LeavingModal>
      </div>
    </dialog>
  );
}
