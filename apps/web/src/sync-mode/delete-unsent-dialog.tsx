"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { TextField } from "@/ui/system/text-field";
import {
  SYNC_MODE_COPY as C,
  deleteConfirmed,
  unsentDeleteTitle,
} from "./logic";

/** _Supprimer ces 3 modifications ?_ with SUPPRIMER typed: they exist nowhere else. */
export function DeleteUnsentDialog({
  open,
  unsent,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  unsent: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: a fresh field each time it opens
  useEffect(() => {
    setTyped("");
  }, [open]);
  return (
    <Dialog
      open={open}
      alert
      onClose={() => {
        if (!busy) onClose();
      }}
      title={unsentDeleteTitle(unsent)}
      actions={
        <>
          <Button variant="text" autoFocus disabled={busy} onClick={onClose}>
            {C.cancel}
          </Button>
          <Button
            variant="text"
            destructive
            type="submit"
            form={fieldId}
            disabled={!deleteConfirmed(typed)}
            loading={busy}
          >
            {C.remove}
          </Button>
        </>
      }
    >
      <p>{C.deleteChangesBody}</p>
      <form
        id={fieldId}
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (deleteConfirmed(typed)) onConfirm();
        }}
      >
        <TextField
          label={C.typeToConfirm}
          name="confirm"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          value={typed}
          readOnly={busy}
          onChange={(event) => setTyped(event.target.value)}
        />
      </form>
    </Dialog>
  );
}
