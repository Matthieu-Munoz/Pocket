"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { closedBy, useKeyboardInset } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";

/**
 * The sheet an object opens, named after what was pressed (pocket-objects
 * § Sheet rows): the native `<dialog>`, at the bottom under 600, 430 wide
 * and centred above. Escape, the scrim and _Fermer_ close it, and the focus
 * goes back to what opened it. A screen left with it open takes it along:
 * Next keeps that screen mounted and hidden, where a modal dialog would hold
 * the next page inert.
 */
export function ObjectSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useKeyboardInset(ref, open);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    dialog.showModal();
    // The field a sheet asks for (`data-sheet-focus`), else _Fermer_.
    dialog
      .querySelector<HTMLElement>("[data-sheet-focus]")
      ?.focus({ preventScroll: true });
    // Its `close` event tells the owner, hidden or not.
    return () => dialog.close();
  }, [open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is the scrim's; Escape closes from the keyboard
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={closedBy(onClose)}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
      className="pocket-dialog obj-sheet flex-col p-0 wrap-anywhere text-on-surface open:flex"
    >
      <div className="flex min-h-12 shrink-0 items-center gap-2 ps-4 pe-3 pt-2 medium:ps-6 medium:pe-5 medium:pt-3.5">
        <h2
          id={titleId}
          className="flex-1 text-headline-small-compact [font-variation-settings:var(--text-headline-small-compact--font-variation-settings)]"
        >
          {title}
        </h2>
        <IconButton
          icon="close"
          label="Fermer"
          onClick={() => ref.current?.close()}
        />
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))] medium:px-6 medium:pb-6">
        {children}
      </div>
    </dialog>
  );
}
