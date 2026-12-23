"use client";

import { type ReactNode, useId, useRef } from "react";
import {
  LeavingModal,
  useKeyboardInset,
  useModalContent,
  useModalDialog,
} from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";

/**
 * The sheet an object opens, named after what was pressed (pocket-objects
 * § Sheet rows): the native `<dialog>`, at the bottom under 600, 430 wide
 * and centred above. Escape, the scrim and _Fermer_ close it, and the focus
 * goes back to what opened it. A screen left with it open takes it along:
 * Next keeps that screen mounted and hidden, where a modal dialog would hold
 * the next page inert. It keeps what it shows until it has slid away.
 */
export function ObjectSheet({
  open: asked,
  onClose,
  onLeave,
  ...content
}: {
  open: boolean;
  onClose: () => void;
  /** Runs instead of closing on _Fermer_, Escape and the scrim (`GuardedSheet`). */
  onLeave?: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { shown, open, leaving } = useModalContent(ref, asked, content);
  const { title, children } = shown;
  useKeyboardInset(ref, open);
  // Its `close` tells the owner, hidden or not; the scrim and Escape (even
  // with focus gone from it) close it (RC18, WS-16). The scrim is its own:
  // the second click of a double click opened it, and doesn't close it.
  useModalDialog(ref, open, {
    onClose,
    dismissible: !onLeave,
    // The field a sheet asks for (`data-sheet-focus`), else _Fermer_.
    onOpen: (dialog) =>
      dialog
        .querySelector<HTMLElement>("[data-sheet-focus]")
        ?.focus({ preventScroll: true }),
  });
  const leave = onLeave ?? (() => ref.current?.close());
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the scrim; Escape is its key
    <dialog
      ref={ref}
      onClick={(event) => {
        if (event.target === ref.current && event.detail < 2) leave();
      }}
      onCancel={(event) => {
        if (event.target === ref.current) onLeave?.();
      }}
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
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain max-medium:[@media(min-height:480px)]:has-[[data-sheet-keypad]]:scroll-pb-[clamp(0px,100dvh-11rem,15rem)] px-4 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))] medium:px-6 medium:pb-6">
        <LeavingModal value={leaving}>{children}</LeavingModal>
      </div>
    </dialog>
  );
}
