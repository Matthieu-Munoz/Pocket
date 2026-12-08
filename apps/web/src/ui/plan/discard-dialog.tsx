"use client";

import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";

/**
 * _Abandonner les modifications ?_ (patterns § Leaving unsaved changes):
 * no body; _Continuer l’édition_ is the default and what dismissing does.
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
  );
}
