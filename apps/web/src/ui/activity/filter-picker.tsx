"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from "react";
import { closedBy } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";

export type FilterPickerProps = {
  open: boolean;
  /** Escape, a scrim click or _Fermer_. */
  onClose: () => void;
  /** The chip's name: _Ligne_, _Étiquette_… */
  title: string;
  /** The chip's CSS anchor name: from medium the picker sits under it. */
  anchor: string;
  children: ReactNode;
};

/**
 * A filter chip's picker (patterns § Pickers): the system's picker container
 * (`.pocket-picker`, as the month list): a bottom sheet at compact, a popover
 * under the chip from medium. Multi-select pickers apply live on the web, so
 * there is no _Appliquer_.
 */
export function FilterPicker({
  open,
  onClose,
  title,
  anchor,
  children,
}: FilterPickerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // The current value is focused first (patterns § Pickers, Rules).
      const first =
        dialog.querySelector<HTMLElement>("input:checked") ??
        dialog.querySelector<HTMLElement>("input");
      first?.focus();
      first?.scrollIntoView({ block: "nearest" });
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is the scrim's; Escape closes from the keyboard
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={closedBy(onClose)}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="pocket-picker"
      style={{ positionAnchor: anchor } as CSSProperties}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex h-12 shrink-0 items-center justify-center medium:hidden">
          <span
            aria-hidden
            className="h-drag-handle-height w-drag-handle-width rounded-full bg-on-surface-variant"
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 ps-6 pe-3 pb-2 medium:sr-only">
          <h2
            id={titleId}
            className="flex-1 text-headline-small text-on-surface"
          >
            {title}
          </h2>
          <IconButton
            icon="close"
            label="Fermer"
            onClick={() => ref.current?.close()}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2 medium:p-1">
          {children}
        </div>
      </div>
    </dialog>
  );
}
