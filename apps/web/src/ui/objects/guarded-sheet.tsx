"use client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { ObjectSheet } from "./sheet";

/**
 * An object's sheet with a form in it (patterns § Leaving unsaved changes):
 * once `dirty`, _Fermer_, Escape, the scrim, browser Back and a link ask
 * _Abandonner les modifications ?_ before what was typed is lost. What the
 * form does itself (`onClose` after a save, _Plus tard_) doesn't ask.
 */
export function GuardedSheet({
  open,
  onClose,
  title,
  dirty,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  dirty: boolean;
  children: ReactNode;
}) {
  const [asking, ask] = useState(false);
  const inside = useRef<HTMLSpanElement>(null);
  const guarded = open && dirty;
  useLeaveGuard(guarded);
  // Escape with the focus gone from the sheet: its own `cancel` isn't sent.
  useEffect(() => {
    if (!guarded) return;
    const onKey = (event: KeyboardEvent) => {
      const dialog = inside.current?.closest("dialog");
      if (event.key !== "Escape" || !dialog?.open) return;
      if (dialog.contains(document.activeElement)) return;
      if ([...document.querySelectorAll("dialog:modal")].at(-1) !== dialog)
        return;
      event.preventDefault();
      ask(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [guarded]);
  return (
    <ObjectSheet
      open={open}
      onClose={onClose}
      onLeave={guarded ? () => ask(true) : undefined}
      title={title}
    >
      <span ref={inside} hidden />
      {children}
      <DiscardDialog
        open={asking}
        onContinue={() => ask(false)}
        onDiscard={() => {
          ask(false);
          onClose();
        }}
      />
    </ObjectSheet>
  );
}
