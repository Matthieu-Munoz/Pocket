"use client";

import type { HTMLAttributes, SyntheticEvent } from "react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";

// React dispatches `onClose` on any element; only its dialog types declare it.
const stopClose = {
  onClose: (event: SyntheticEvent) => event.stopPropagation(),
} as HTMLAttributes<HTMLDivElement>;

/**
 * _Abandonner les modifications ?_ (patterns § Leaving unsaved changes):
 * no body; _Continuer l’édition_ is the default and what dismissing does.
 *
 * Editors render it inside their own dialog, and React bubbles the synthetic
 * `close` event up the component tree (only scroll events stay on their
 * target), so closing this dialog would also run the editor dialog's
 * `onClose` and drop the changes. The wrapper stops it here.
 */
export function DiscardDialog({
  open,
  onContinue,
  onDiscard,
}: {
  open: boolean;
  onContinue: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="contents" {...stopClose}>
      <Dialog
        open={open}
        alert
        onClose={onContinue}
        title={"Abandonner les modifications\u202f?"}
        actions={
          <>
            <Button variant="text" onClick={onDiscard}>
              Abandonner
            </Button>
            <Button variant="text" autoFocus onClick={onContinue}>
              Continuer l’édition
            </Button>
          </>
        }
      />
    </div>
  );
}
