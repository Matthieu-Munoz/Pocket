"use client";

import { useEffect, useId, useState } from "react";
import type { WordsAsk } from "@/keys/use-phrase";
import { useOptionalStoreSelect } from "@/local";
import { useToday } from "@/local/react";
import { WordsNotNoted } from "@/ui/settings/words-not-noted";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { downloadPlainExport } from "./export-plain";
import {
  SYNC_MODE_COPY as C,
  deleteConfirmed,
  unsentDeleteTitle,
} from "./logic";

type Props = {
  open: boolean;
  unsent: number;
  /** Offers this browser's whole copy first (_Exporter mes données_). */
  exportable?: boolean;
  /** What to say of the words first. */
  words?: WordsAsk | false;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

/** _Exporter mes données_: all this browser's copy holds, before it goes. */
function ExportCopy({ disabled }: { disabled: boolean }) {
  const snackbar = useSnackbar();
  const today = useToday();
  const state = useOptionalStoreSelect((s) =>
    s?.phase === "ready" ? s.state : null,
  );
  return state ? (
    <div className="mt-3">
      <Button
        variant="secondary"
        icon="download"
        disabled={disabled}
        onClick={() => {
          try {
            downloadPlainExport(state, today);
            snackbar.show(C.exportReady);
          } catch {
            snackbar.show(C.exportFailed);
          }
        }}
      >
        {C.exportData}
      </Button>
    </div>
  ) : null;
}

/** _Ajouter ce navigateur ?_: the old copy goes first. */
export function AddBrowserDialog({ open, busy, onClose, onConfirm }: Props) {
  return (
    <Dialog
      open={open}
      alert
      onClose={() => {
        if (!busy) onClose();
      }}
      title={C.addTitle}
      actions={
        <>
          <Button variant="text" autoFocus disabled={busy} onClick={onClose}>
            {C.cancel}
          </Button>
          <Button variant="text" loading={busy} onClick={onConfirm}>
            {C.add}
          </Button>
        </>
      }
    >
      <p>{C.addBody}</p>
      <ExportCopy disabled={busy} />
    </Dialog>
  );
}

/** _Supprimer ces 3 modifications ?_ with SUPPRIMER typed: they exist nowhere else. None: _Ajouter ce navigateur ?_, for words not noted. */
export function DeleteUnsentDialog({
  open,
  unsent,
  exportable = false,
  words = false,
  busy,
  onClose,
  onConfirm,
}: Props) {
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
      title={unsent > 0 ? unsentDeleteTitle(unsent) : C.addTitle}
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
      <p>{unsent > 0 ? C.deleteChangesBody : C.addBody}</p>
      {words ? <WordsNotNoted why={words} /> : null}
      {exportable ? <ExportCopy disabled={busy} /> : null}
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
